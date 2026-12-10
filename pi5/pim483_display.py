#!/usr/bin/env python3
"""Draw an animated 240 × 240 waterfront on a Pirate Audio PIM483."""

import argparse
from array import array
import math
import random
import struct
import sys
import time

from PIL import Image, ImageDraw


PIXELS = 120
PANEL_SIZE = 240
SHORE = 76
INK = (8, 13, 35)
LAVENDER = (141, 118, 208)
AMBER = (255, 174, 107)
CYAN = (113, 236, 232)


def mix(a, b, amount):
    return tuple(round(lo + (hi - lo) * amount) for lo, hi in zip(a, b))


class Waterfront:
    def __init__(self, seed):
        rng = random.Random(seed)
        self.background = Image.new("RGB", (PIXELS, PIXELS))
        draw = ImageDraw.Draw(self.background)
        for y in range(PIXELS):
            if y < SHORE:
                color = mix(INK, (103, 58, 125), (y / SHORE) ** 1.6)
            else:
                color = mix((39, 43, 88), INK, (y - SHORE) / (PIXELS - SHORE))
            draw.line((0, y, PIXELS - 1, y), fill=color)
        self.stars = [(rng.randrange(PIXELS), rng.randrange(58), rng.random() * math.tau) for _ in range(45)]
        self.ripples = [(rng.randrange(PIXELS), rng.randrange(SHORE + 2, PIXELS), rng.randrange(1, 7),
                         rng.random() * math.tau) for _ in range(130)]
        self.buildings = []
        x = 0
        while x < 148:
            width = rng.randrange(4, 15)
            height = rng.randrange(5, 27)
            windows = [(w, row, rng.choice((AMBER, CYAN, LAVENDER)))
                       for w in range(2, width - 1, 3) for row in range(3, height - 2, 4) if rng.random() < 0.62]
            self.buildings.append((x, width, height, windows))
            x += width + rng.randrange(1, 4)
        self.city_period = x

    def frame(self, elapsed):
        frame = self.background.copy()
        draw = ImageDraw.Draw(frame)
        for x, y, phase in self.stars:
            light = 0.23 + 0.44 * (0.5 + 0.5 * math.sin(elapsed * 1.4 + phase))
            draw.point((x, y), fill=mix((24, 26, 64), (180, 198, 239), light))

        # Break the lower edge of the moon into stripes behind the skyline.
        moon_x, moon_y, radius = 76, 33, 21
        for row in range(-radius, radius + 1):
            if row > 4 and (row + radius) % 5 >= 3:
                continue
            span = math.isqrt(radius * radius - row * row)
            color = mix((255, 226, 170), (238, 94, 143), (row + radius) / (2 * radius))
            draw.line((moon_x - span, moon_y + row, moon_x + span, moon_y + row), fill=color)

        for y, width, speed in ((25, 21, 1.0), (42, 30, 0.6), (52, 18, 1.2)):
            x = int((elapsed * speed + y * 11) % (PIXELS + 50)) - 30
            draw.rectangle((x + 4, y - 1, x + width - 3, y), fill=(60, 53, 104))
            draw.line((x, y + 1, x + width, y + 1), fill=(53, 47, 98))

        for x in range(PIXELS):
            distance = x + elapsed * 0.9
            ridge = round(61 + 5 * math.sin(distance * 0.09) + 3 * math.cos(distance * 0.22))
            draw.line((x, ridge, x, SHORE), fill=(39, 32, 77))

        drift = int(elapsed * 2.5)
        for start, width, height, windows in self.buildings:
            end = SHORE - height
            x = (start - drift + width) % self.city_period - width
            if x >= PIXELS:
                continue
            draw.rectangle((x, end, x + width - 1, SHORE), fill=(13, 17, 39))
            draw.line((x, end, x + width - 1, end), fill=(69, 53, 105))
            draw.line((x, end + 1, x, SHORE), fill=(42, 49, 87))
            if height >= 22:
                antenna = x + width // 2
                draw.line((antenna, end - 4, antenna, end), fill=(65, 56, 103))
                draw.point((antenna, end - 4), fill=mix((111, 49, 111), (255, 111, 139), elapsed % 1.7 < 0.45))
            for w, row, color in windows:
                draw.line((x + w, end + row, x + w + 1, end + row), fill=mix(INK, color, 0.67))
                ripple_y = SHORE + (height - row) // 2 + 2
                ripple_x = x + w + round(math.sin(elapsed * 1.9 + row * 0.6))
                draw.point((ripple_x, ripple_y), fill=mix((27, 32, 69), color, 0.32))

        draw.line((0, SHORE, PIXELS - 1, SHORE), fill=(80, 65, 120))
        for x, y, width, phase in self.ripples:
            wave = math.sin(phase + elapsed * 1.8 + y * 0.09)
            depth = (y - SHORE) / (PIXELS - SHORE)
            moon_glint = abs(x - moon_x) < 9 + 20 * depth and width > 2
            glint = AMBER if moon_glint else CYAN if width > 4 else LAVENDER
            color = mix((17, 24, 55), glint, (0.2 + 0.12 * wave) * (1 - depth * 0.74))
            shift = round(wave * (1 + depth * 2))
            draw.line((x + shift, y, x + shift + width, y), fill=color)

        return frame.resize((PANEL_SIZE, PANEL_SIZE), Image.Resampling.NEAREST)


class PirateDisplay:
    def __init__(self):
        import lgpio
        import spidev

        self.gpio = lgpio
        self.chip = lgpio.gpiochip_open(0)  # RP1 on Raspberry Pi 5.
        self.spi = spidev.SpiDev()
        try:
            self.spi.open(0, 1)
            self.spi.max_speed_hz = 24_000_000
            self.spi.mode = 0
            lgpio.gpio_claim_output(self.chip, 9, 0)  # Data/command.
            lgpio.gpio_claim_output(self.chip, 13, 0)  # Backlight.
            self.command(0x01)  # Software reset.
            time.sleep(0.15)
            self.command(0x11)  # Sleep out.
            time.sleep(0.12)
            self.command(0x3A, b"\x55")  # RGB565.
            self.command(0x36, b"\x70")  # Panel scan direction.
            self.command(0x21)  # Display inversion.
            self.command(0x13)  # Normal display mode.
            self.command(0x29)  # Display on.
            time.sleep(0.10)
        except BaseException:
            self.spi.close()
            lgpio.gpiochip_close(self.chip)
            raise

    def command(self, code, data=b""):
        self.gpio.gpio_write(self.chip, 9, 0)
        self.spi.writebytes([code])
        if data:
            self.gpio.gpio_write(self.chip, 9, 1)
            self.spi.writebytes2(data)

    def show(self, image):
        rgb = image.transpose(Image.Transpose.ROTATE_90).tobytes()
        pixels = array("H", ((r & 0xf8) << 8 | (g & 0xfc) << 3 | b >> 3
                             for r, g, b in zip(rgb[0::3], rgb[1::3], rgb[2::3])))
        if sys.byteorder == "little":
            pixels.byteswap()
        bounds = struct.pack(">HH", 0, PANEL_SIZE - 1)
        self.command(0x2A, bounds)  # Columns.
        self.command(0x2B, bounds)  # Rows.
        self.command(0x2C, pixels.tobytes())  # Frame data.

    def backlight(self, enabled):
        self.gpio.gpio_write(self.chip, 13, int(enabled))

    def close(self):
        self.backlight(False)
        self.spi.close()
        self.gpio.gpiochip_close(self.chip)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=483)
    parser.add_argument("--render", metavar="PNG", help="save a sample frame without using the LCD")
    args = parser.parse_args()
    artwork = Waterfront(args.seed)
    if args.render:
        artwork.frame(3).save(args.render)
        return
    display = PirateDisplay()
    try:
        display.show(artwork.frame(0))
        display.backlight(True)
        start = time.monotonic()
        while True:
            now = time.monotonic()
            display.show(artwork.frame(now - start))
            time.sleep(max(0, 0.12 - (time.monotonic() - now)))
    except KeyboardInterrupt:
        pass
    finally:
        display.close()


if __name__ == "__main__":
    main()
