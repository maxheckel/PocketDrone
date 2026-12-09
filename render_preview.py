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


class Melody:
    def __init__(self, rng, bpm, tonic, scale):
        self.rng = rng
        self.bpm = bpm
        self.tonic = tonic
        self.scale = scale
        self.motifs = []
        for start in rng.sample(range(5), rng.randrange(5)):
            second = (start + rng.randrange(1, 5)) % 5
            third = (second + rng.choice((1, 4))) % 5
            landing = start if rng.randrange(2) else (2 if start == 0 else 0)
            spacings = (rng.randrange(1, 4), rng.randrange(1, 4), rng.randrange(1, 4), 2)
            self.motifs.append(((start, second, third, landing), spacings))
        self.octave = rng.randrange(1, 4)
        self.phrase_octave = self.octave
        self.next_motif = 0
        self.index = 0
        self.steps_until_note = rng.randrange(2, 6)
        self.steps_until_blip = 2

    def step(self, accented):
        if self.steps_until_note > 0:
            self.steps_until_note -= 1
        if not self.motifs or (self.index == 0 and self.steps_until_note > 2):
            if self.steps_until_blip > 0:
                self.steps_until_blip -= 1
            if accented and self.steps_until_blip == 0:
                note = self.tonic + 12 * self.rng.randrange(1, 4) + self.rng.choice(self.scale)
                delay_half_seconds = self.rng.randrange(3, 7) if self.motifs else 2 * self.rng.randrange(2, 5)
                self.steps_until_blip = 1 + delay_half_seconds * self.bpm // 60
                return note, 2
        if not self.motifs or self.steps_until_note > 0 or (self.index == 0 and not accented):
            return None

        degrees, spacings = self.motifs[self.next_motif]
        note = self.tonic + 12 * self.phrase_octave + self.scale[degrees[self.index]]
        spacing = spacings[self.index]
        self.index += 1
        if self.index < len(degrees):
            self.steps_until_note = spacing
        else:
            self.index = 0
            self.next_motif = (self.next_motif + 1) % len(self.motifs)
            self.steps_until_note = 4 + self.rng.randrange(5, 12) * self.bpm // 30
            self.steps_until_blip = self.rng.randrange(2, 5)
            self.phrase_octave = self.octave
            if self.rng.random() < 0.25:
                self.phrase_octave += -1 if self.octave == 3 else 1
        return note, spacing


def midi_hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def random_drum_bar(rng):
    kicks = [step == 0 or rng.randrange(100) < (16 if step % 2 else 42) for step in range(8)]
    snares = [rng.randrange(100) < 78 if step in (2, 6) else
              (step % 2 == 1 and rng.randrange(100) < 12) for step in range(8)]
    hats = [rng.randrange(100) < (48 if step % 2 else 78) for step in range(8)]
    snares[2] = True
    snares[6] = rng.randrange(100) < 82
    return kicks, snares, hats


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
    root, fifth, color, lead, swell, color_swell, kick, snare_a, snare_b, hat_a, hat_b, hat_c = (
        Oscillator(tables[0]) for _ in range(12))

    tonic = 36 + rng.randrange(12)
    mode = rng.randrange(2)
    bpm = rng.randrange(48, 241)
    beat = RATE * 60 // bpm
    tempo_bias = 1 + (bpm - 48) / 46
    swell_seconds = 24 + int(52 * rng.random() ** tempo_bias)
    root.tune(midi_hz(tonic))
    fifth.tune(midi_hz(tonic + 7))
    color.tune(midi_hz(tonic + (3 if mode else 4) + 12))
    root.table = tables[rng.randrange(4)]
    fifth.table = tables[rng.randrange(4)]
    color.table = tables[rng.randrange(4)]
    lead.table = tables[rng.randrange(4)]
    kick.tune(rng.randrange(48, 97))
    snare_a.tune(rng.randrange(120, 221))
    snare_b.tune(rng.randrange(230, 361))
    hat_a.tune(rng.randrange(4600, 6201))
    hat_b.tune(rng.randrange(6500, 8101))
    hat_c.tune(rng.randrange(8400, 10001))
    for hat in (hat_a, hat_b, hat_c):
        hat.table = tables[3]
    swell.tune(1.0 / swell_seconds)
    swell.phase = 0xC0000000
    color_swell_seconds = rng.randrange(18, 43)
    color_swell.tune(1.0 / color_swell_seconds)
    color_swell.phase = 0x40000000

    remaining = 0
    duration = 0
    gain = 0
    beat_remaining = 0
    drum_step = 0
    kick_remaining = snare_remaining = hat_remaining = 0
    kick_length = min(RATE // 5, beat // 2)
    snare_length = min(RATE * 16 // 100, beat // 2)
    hat_length = RATE * 35 // 1000
    kick_pattern, snare_pattern, hat_pattern = random_drum_bar(rng)
    melody_pattern = Melody(rng, bpm, tonic, SCALES[mode])
    sample_count = seconds * RATE
    with wave.open(path, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(RATE)
        chunk = bytearray()

        for _ in range(sample_count):
            if gain < 2048:
                gain += 1
            if not beat_remaining:
                step = drum_step % 8
                if kick_pattern[step]:
                    kick_remaining = kick_length
                if snare_pattern[step]:
                    snare_remaining = snare_length
                if hat_pattern[step]:
                    hat_remaining = hat_length
                lead_note = melody_pattern.step(kick_pattern[step] or snare_pattern[step])
                if lead_note is not None:
                    note, spacing = lead_note
                    duration = min(RATE * 7 // 10, (beat // 2) * spacing * 7 // 8)
                    lead.tune(midi_hz(note))
                    remaining = duration
                beat_remaining = beat // 2
                drum_step += 1
                if step == 7:
                    kick_pattern, snare_pattern, hat_pattern = random_drum_bar(rng)

            melody = 0
            if remaining:
                attack = min(256, duration - remaining)
                decay = remaining * 256 // duration
                melody = c_div(lead.sample() * attack, 256)
                melody = c_div(melody * decay, 256)
                melody = c_div(melody * decay, 256)
                remaining -= 1
            breath = (32768 + swell.sample()) // 256
            color_breath = (32768 + color_swell.sample()) // 256
            drone = c_div(c_div(root.sample(), 3) + c_div(fifth.sample(), 5), 1)
            drone = c_div(drone * breath, 256)
            drone += c_div(c_div(color.sample(), 6) * color_breath, 256)
            drums = 0
            if kick_remaining:
                drums += c_div(c_div(kick.sample() * kick_remaining, kick_length), 5)
                kick_remaining -= 1
            if snare_remaining:
                snare_mix = snare_a.sample() + snare_b.sample()
                drums += c_div(c_div(snare_mix * snare_remaining, snare_length), 16)
                snare_remaining -= 1
            if hat_remaining:
                hat_mix = hat_a.sample() + hat_b.sample() + hat_c.sample()
                drums += c_div(c_div(hat_mix * hat_remaining, hat_length), 40)
                hat_remaining -= 1
            sample = c_div(drone, 12) + c_div(melody, 32) + drums
            sample = c_div(sample * gain, 2048)
            sample = max(-32768, min(32767, sample))
            chunk.extend(struct.pack("<h", sample))
            beat_remaining -= 1

            if len(chunk) >= 16_384:
                output.writeframesraw(chunk)
                chunk.clear()
        if chunk:
            output.writeframesraw(chunk)

    print(f"Saved {path}: {NOTE_NAMES[tonic % 12]} {'minor' if mode else 'major'} pentatonic, "
          f"{bpm} BPM, {swell_seconds}s drone swell, {len(melody_pattern.motifs)} motifs, {seconds}s audio")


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
