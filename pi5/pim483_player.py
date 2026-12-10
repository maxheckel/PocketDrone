#!/usr/bin/env python3
"""Run the native Pocket Drone player and PIM483 controls."""

import argparse
from base64 import b64decode
import json
from pathlib import Path
import re
import signal
from subprocess import PIPE, Popen, TimeoutExpired
from threading import Lock
import time

from PIL import Image, ImageDraw, ImageFont

from pim483_display import CYAN, PANEL_SIZE, PIXELS, PirateDisplay, Waterfront, mix


BUTTONS = {5: "A", 6: "B", 16: "X", 24: "Y"}
FRAME_BYTES = PIXELS * PIXELS * 4
FONT = "DejaVuSansMono.ttf"


class TrackReadout:
    def __init__(self):
        self.font = ImageFont.truetype(FONT, 11)
        self.status_font = ImageFont.truetype(FONT, 10)
        self.panel = Image.new("RGB", (PANEL_SIZE, 22), (8, 13, 28))

    def draw(self, image, details):
        if not details.get("scale"):
            return image
        panel = self.panel.copy()
        draw = ImageDraw.Draw(panel)
        chroma = details["accent"]
        accent = CYAN
        if re.fullmatch(r"#[0-9a-fA-F]{6}", chroma):
            accent = tuple(int(chroma[index:index + 2], 16) for index in (1, 3, 5))
        draw.line((0, 0, PANEL_SIZE, 0), fill=accent)
        values = (details["key"], f"{details['bpm']} BPM", details["meter"], details["scale"])
        widths = [draw.textlength(value, font=self.font) for value in values]
        gap = 12
        x = (PANEL_SIZE - sum(widths) - gap * (len(values) - 1)) / 2
        for index, (value, width) in enumerate(zip(values, widths)):
            draw.text((round(x), 11), value, anchor="lm", font=self.font,
                      fill=accent if index == 0 else (231, 237, 247))
            x += width
            if index < len(values) - 1:
                divider = round(x + gap / 2)
                draw.line((divider, 7, divider, 15), fill=mix((8, 13, 28), accent, 0.44))
                x += gap
        top = PANEL_SIZE - panel.height
        image.paste(panel, (0, top))
        if status := details.get("status"):
            overlay = ImageDraw.Draw(image)
            right = PANEL_SIZE - 5
            width = round(overlay.textlength(status, font=self.status_font))
            overlay.rounded_rectangle((right - width - 10, top - 18, right, top - 4), radius=2, fill=(8, 13, 28))
            overlay.text((right - 5, top - 11), status, anchor="rm", font=self.status_font, fill=accent)
        return image


def artwork_frame(pixels, fallback, elapsed):
    if pixels is None:
        return fallback.frame(elapsed)
    art = Image.frombytes("RGBA", (PIXELS, PIXELS), pixels).convert("RGB")
    return art.resize((PANEL_SIZE, PANEL_SIZE), Image.Resampling.NEAREST)


def watch_buttons(display, player, callbacks):
    gpio = display.gpio
    lock = Lock()
    last_press = {}

    def pressed(_chip, pin, _level, _when):
        now = time.monotonic()
        with lock:
            if now - last_press.get(pin, float("-inf")) < 0.15:
                return
            last_press[pin] = now
            try:
                player.stdin.write(f"{BUTTONS[pin]}\n".encode())
                player.stdin.flush()
            except BrokenPipeError:
                pass

    for pin in BUTTONS:
        gpio.gpio_claim_alert(display.chip, pin, gpio.FALLING_EDGE, gpio.SET_PULL_UP)
        gpio.gpio_set_debounce_micros(display.chip, pin, 20_000)
        callbacks.append(gpio.callback(display.chip, pin, gpio.FALLING_EDGE, pressed))
    print("PIM483 buttons ready (A/B/X/Y).", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public", type=Path, default=Path(__file__).resolve().parent.parent / "public")
    parser.add_argument("--node", default="node", help="Node.js 22+ executable")
    args = parser.parse_args()
    native = Path(__file__).with_name("native_player.cjs")
    readout = TrackReadout()
    fallback = Waterfront(483)
    display = PirateDisplay()
    callbacks = []
    player = None
    stopping = False

    def stop(_signum, _frame):
        nonlocal stopping
        stopping = True
        if player is not None and player.poll() is None:
            player.terminate()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    try:
        display.show(fallback.frame(0))
        display.backlight(True)
        player = Popen([args.node, str(native), str(args.public.resolve())], stdin=PIPE, stdout=PIPE)
        watch_buttons(display, player, callbacks)
        for record in player.stdout:
            if stopping:
                break
            frame = json.loads(record)
            pixels = b64decode(frame["pixels"], validate=True)
            if len(pixels) != FRAME_BYTES:
                raise ValueError("Incorrect native LCD frame size")
            image = artwork_frame(pixels, fallback, 0)
            display.show(readout.draw(image, frame["details"]))
        if not stopping:
            raise RuntimeError(f"The native player exited ({player.wait()}).")
    finally:
        for callback in callbacks:
            callback.cancel()
        if player is not None:
            if player.poll() is None:
                player.terminate()
            try:
                player.wait(timeout=3)
            except TimeoutExpired:
                player.kill()
                player.wait()
            player.stdin.close()
            player.stdout.close()
        display.close()


if __name__ == "__main__":
    main()
