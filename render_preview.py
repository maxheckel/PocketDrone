#!/usr/bin/env python3
"""Render PocketDrone's 32 kHz mono synth signal to a PCM WAV file."""

import argparse
import math
import random
import struct
import wave

RATE = 32_000
SCALES = ((0, 2, 4, 7, 9), (0, 3, 5, 7, 10))
NOTE_NAMES = ("C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B")


def c_div(numerator, denominator):
    """Integer division rounded toward zero, as in C++."""
    quotient = abs(numerator) // denominator
    return -quotient if numerator < 0 else quotient


class Oscillator:
    def __init__(self, table):
        self.table = table
        self.phase = 0
        self.step = 0

    def tune(self, frequency):
        self.step = int(frequency * (4_294_967_296 / RATE)) & 0xFFFFFFFF

    def sample(self):
        self.phase = (self.phase + self.step) & 0xFFFFFFFF
        return self.table[self.phase >> 22]


def midi_hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def render(path, seconds, seed):
    rng = random.Random(seed)
    tables = [[] for _ in range(4)]
    for index in range(1024):
        phase = index / 1024
        values = (
            math.sin(phase * 2 * math.pi),
            1 - 4 * abs(phase - 0.5),
            2 * phase - 1,
            1 if phase < 0.5 else -1,
        )
        for table, value in zip(tables, values):
            table.append(round(32767 * value))
    root, fifth, color, lead, swell = (Oscillator(tables[0]) for _ in range(5))

    tonic = 36 + rng.randrange(12)
    mode = rng.randrange(2)
    bpm = rng.randrange(48, 93)
    beat = RATE * 60 // bpm
    swell_seconds = rng.randrange(24, 76)
    root.tune(midi_hz(tonic))
    fifth.tune(midi_hz(tonic + 7))
    color.tune(midi_hz(tonic + (3 if mode else 4) + 12))
    root.table = tables[rng.randrange(4)]
    fifth.table = tables[rng.randrange(4)]
    color.table = tables[rng.randrange(4)]
    lead_shape = rng.randrange(4)
    swell.tune(1.0 / swell_seconds)
    swell.phase = 0xC0000000

    remaining = 0
    duration = 0
    gain = 0
    sample_count = seconds * RATE
    with wave.open(path, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(RATE)
        chunk = bytearray()

        for _ in range(sample_count):
            if gain < 2048:
                gain += 1
            if not remaining:
                duration = beat * rng.randrange(4, 13) // 2
                note = tonic + 24 + 12 * rng.randrange(2) + rng.choice(SCALES[mode])
                lead.tune(midi_hz(note))
                lead.table = tables[lead_shape]
                remaining = duration

            attack = min(256, duration - remaining)
            decay = remaining * 256 // duration
            melody = c_div(lead.sample() * attack, 256)
            melody = c_div(melody * decay, 256)
            melody = c_div(melody * decay, 256)
            breath = (32768 + swell.sample()) // 256
            drone = (c_div(root.sample(), 3) + c_div(fifth.sample(), 5)
                     + c_div(color.sample(), 6))
            drone = c_div(drone * breath, 256)
            sample = c_div(drone, 12) + c_div(melody, 16)
            sample = c_div(sample * gain, 2048)
            sample = max(-32768, min(32767, sample))
            chunk.extend(struct.pack("<h", sample))
            remaining -= 1

            if len(chunk) >= 16_384:
                output.writeframesraw(chunk)
                chunk.clear()
        if chunk:
            output.writeframesraw(chunk)

    print(f"Saved {path}: {NOTE_NAMES[tonic % 12]} {'minor' if mode else 'major'} pentatonic, "
          f"{bpm} BPM, {swell_seconds}s drone swell, {seconds}s audio")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", default="PocketDrone-preview.wav")
    parser.add_argument("--seconds", type=int, default=30, help="render length (default: 30)")
    parser.add_argument("--seed", type=int, help="repeatable random scene")
    args = parser.parse_args()
    if args.seconds < 1:
        parser.error("--seconds must be at least 1")
    render(args.output, args.seconds, args.seed)


if __name__ == "__main__":
    main()
