"""Headphone discovery, pairing and output selection for the PIM483."""

from dataclasses import dataclass
import json
import os
from queue import Empty, SimpleQueue
import re
from subprocess import DEVNULL, Popen, run, TimeoutExpired
from threading import Event, Thread
import time

from PIL import ImageDraw, ImageFont

ADDRESS = r"(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}"
SCAN_SECONDS = 35
WIRED = None


@dataclass(frozen=True)
class Device:
    address: str | None
    name: str
    paired: bool = False


def command(*args, timeout=4):
    return run(args, capture_output=True, text=True, errors="replace", timeout=timeout,
               env={**os.environ, "LC_ALL": "C"})


def device_info(address):
    result = command("bluetoothctl", "info", address)
    return result.stdout if result.returncode == 0 else ""


def audio_devices(stop, deadline):
    found = []
    for address, name in re.findall(rf"^Device ({ADDRESS}) (.+)$", command("bluetoothctl", "devices").stdout, re.M):
        if stop.is_set() or time.monotonic() >= deadline:
            break
        info = device_info(address)
        device_class = re.search(r"^\s*Class: (0x[0-9a-f]+)", info, re.I | re.M)
        if not ("0000110b-0000-1000-8000-00805f9b34fb" in info.lower() or
                (device_class and int(device_class[1], 16) & 0x1f00 == 0x0400)):
            continue
        alias = re.search(r"^\s*Alias: (.+)$", info, re.M)
        label = "".join(character for character in (alias[1] if alias else name) if character.isprintable()).strip()
        found.append(Device(address.upper(), label[:64] or address.upper(), "Paired: yes" in info))
    return sorted(found, key=lambda device: (not device.paired, device.name.casefold(), device.address))


def connect(device):
    info = device_info(device.address)
    if "Paired: yes" not in info:
        command("bluetoothctl", "--agent=NoInputNoOutput", "--timeout=15", "pair", device.address, timeout=18)
        info = device_info(device.address)
        if "Paired: yes" not in info:
            raise RuntimeError("Pairing failed. Try again.")
    command("bluetoothctl", "trust", device.address)
    if "Connected: yes" not in info:
        command("bluetoothctl", "--timeout=10", "connect", device.address, timeout=12)
        if "Connected: yes" not in device_info(device.address):
            raise RuntimeError("Could not connect to the headphones.")


def pipewire_objects():
    result = command("pw-dump")
    if result.returncode != 0:
        raise RuntimeError("Audio service unavailable.")
    return {item["id"]: item.get("info", {}).get("props", {}) for item in json.loads(result.stdout)}


def find_sink(objects, address):
    for node, props in objects.items():
        if props.get("media.class") != "Audio/Sink":
            continue
        name = props.get("node.name", "")
        if address is WIRED:
            identity = " ".join(str(props.get(key, "")) for key in ("alsa.card_name", "api.alsa.card.name"))
            if "hifiberry" in identity.lower() or name == "alsa_output.platform-soc_sound.stereo-fallback":
                return node, name
        elif name.startswith("bluez_output."):
            identity = str(props.get("api.bluez5.address", ""))
            if address.upper() == identity.upper() or address.replace(":", "_").lower() in name.lower():
                return node, name
    return None


def select_output(address, player_pid):
    deadline = time.monotonic() + 8
    while True:
        objects = pipewire_objects()
        sink = find_sink(objects, address)
        if sink:
            break
        if time.monotonic() >= deadline:
            raise RuntimeError("Headphone audio unavailable." if address else "Wired output unavailable.")
        time.sleep(0.3)
    node, name = sink
    if command("wpctl", "set-default", str(node)).returncode != 0:
        raise RuntimeError("Could not select the audio output.")
    for stream, props in objects.items():
        client = objects.get(props.get("client.id"), {})
        matches_pid = any(str(owner.get(key, "")) == str(player_pid) for owner in (props, client)
                          for key in ("application.process.id", "pipewire.sec.pid"))
        if matches_pid and props.get("media.class") == "Stream/Output/Audio":
            result = command("pw-metadata", "-n", "default", str(stream), "target.object", name, "Spa:String")
            if result.returncode != 0:
                raise RuntimeError("Could not move Pocket Drone audio.")


class BluetoothMenu:
    def __init__(self, player_pid):
        self.player_pid = player_pid
        self.state = None
        self.devices = []
        self.selected = 0
        self.events = SimpleQueue()
        self.stop_scan = Event()
        self.font = ImageFont.truetype("DejaVuSansMono.ttf", 12)
        self.title = ImageFont.truetype("DejaVuSansMono.ttf", 16)

    def _scan(self, stop):
        scan = None
        try:
            if command("bluetoothctl", "power", "on").returncode != 0:
                raise RuntimeError("Bluetooth is unavailable.")
            scan = Popen(["bluetoothctl", "--timeout=75", "scan", "bredr"], stdin=DEVNULL,
                         stdout=DEVNULL, stderr=DEVNULL)
            deadline = time.monotonic() + SCAN_SECONDS
            while not stop.is_set() and time.monotonic() < deadline:
                self.events.put((stop, "devices", audio_devices(stop, deadline)))
                stop.wait(1.5)
            if not stop.is_set():
                self.events.put((stop, "timeout", "Pairing timed out."))
                stop.wait(35)  # Keep the scan alive if a connection is already in progress.
        except (OSError, RuntimeError, TimeoutExpired) as error:
            print(f"Bluetooth scan: {error}", flush=True)
            self.events.put((stop, "scan-error", "Bluetooth unavailable."))
        finally:
            if scan is not None and scan.poll() is None:
                scan.terminate()
                try:
                    scan.wait(timeout=2)
                except TimeoutExpired:
                    scan.kill()
                    scan.wait()

    def _select(self, device, stop):
        try:
            if device.address is not WIRED:
                connect(device)
            select_output(device.address, self.player_pid)
            self.events.put((stop, "done", device.name))
        except (OSError, RuntimeError, TimeoutExpired, ValueError) as error:
            print(f"Bluetooth output: {error}", flush=True)
            message = str(error) if isinstance(error, RuntimeError) else "Could not switch audio output."
            self.events.put((stop, "error", message))
        finally:
            stop.set()

    def close(self):
        self.stop_scan.set()
        self.state = None

    def toggle(self):
        if self.state == "connecting":
            return
        if self.state is not None:
            self.close()
            return
        self.stop_scan = Event()
        self.devices = [Device(WIRED, "Wired · PIM483")]
        self.selected = 0
        self.follow_first = True
        self.state = "scan"
        Thread(target=self._scan, args=(self.stop_scan,), daemon=True).start()

    def button(self, button):
        if self.state is None:
            return False
        if self.state == "scan":
            if button in ("X", "Y"):
                self.follow_first = False
                self.selected = (self.selected + (1 if button == "Y" else -1)) % len(self.devices)
            elif button == "A":
                device = self.devices[self.selected]
                self.state = "connecting"
                self.message = device.name
                Thread(target=self._select, args=(device, self.stop_scan), daemon=True).start()
            elif button == "B":
                self.close()
        elif self.state == "result" and button == "B":
            self.close()
        return True

    def update(self, now):
        while True:
            try:
                session, kind, value = self.events.get_nowait()
            except Empty:
                break
            if self.state is None or session is not self.stop_scan:
                continue
            if kind == "devices" and self.state == "scan":
                selected = self.devices[self.selected].address
                self.devices = value + [Device(WIRED, "Wired · PIM483")]
                self.selected = (0 if selected is WIRED and self.follow_first else
                                 next((i for i, device in enumerate(self.devices) if device.address == selected), 0))
            elif kind in ("done", "error") or kind in ("timeout", "scan-error") and self.state == "scan":
                self.close()
                self.state = "result"
                self.heading = "Audio output" if kind == "done" else "Bluetooth"
                self.message = value
                self.hide_at = now + (2.5 if kind == "done" else 4)
        if self.state == "result" and now >= self.hide_at:
            self.close()

    def draw(self, image):
        if self.state is None:
            return
        draw = ImageDraw.Draw(image)
        ink, light, dim = (10, 17, 33), (213, 243, 255), (147, 175, 199)
        draw.rounded_rectangle((10, 20, 229, 205), 8, fill=ink, outline=(70, 123, 155))

        def line(text, y, color=light, font=None):
            font = font or self.font
            if draw.textlength(text, font=font) > 197:
                while draw.textlength(text + "…", font=font) > 197:
                    text = text[:-1]
                text += "…"
            draw.text((21, y), text, font=font, fill=color)

        if self.state == "scan":
            line("Bluetooth audio", 31, font=self.title)
            line("Headphones in pairing mode", 59, dim)
            start = min(max(0, self.selected - 1), max(0, len(self.devices) - 4))
            for index in range(start, min(len(self.devices), start + 4)):
                row = 83 + (index - start) * 23
                if index == self.selected:
                    draw.rounded_rectangle((16, row - 3, 223, row + 17), 3, fill=(30, 62, 85))
                line(self.devices[index].name, row)
            line("X/Y Browse  A Use  B Back", 182, dim)
        else:
            line("Connecting…" if self.state == "connecting" else self.heading, 49, font=self.title)
            line(self.message, 89)
