#!/usr/bin/env python3
"""Render PocketDrone's 32 kHz mono synth signal to a PCM WAV file."""

import argparse
import math
import random
import struct
import wave
from typing import NamedTuple, Tuple

RATE = 32_000
SCALES = (
    ("Major pentatonic", (0, 2, 4, 7, 9)),
    ("Minor pentatonic", (0, 3, 5, 7, 10)),
    ("Major", (0, 2, 4, 5, 7, 9, 11)),
    ("Natural minor", (0, 2, 3, 5, 7, 8, 10)),
    ("Dorian", (0, 2, 3, 5, 7, 9, 10)),
    ("Phrygian", (0, 1, 3, 5, 7, 8, 10)),
    ("Lydian", (0, 2, 4, 6, 7, 9, 11)),
    ("Mixolydian", (0, 2, 4, 5, 7, 9, 10)),
    ("Harmonic minor", (0, 2, 3, 5, 7, 8, 11)),
    ("Melodic minor", (0, 2, 3, 5, 7, 9, 11)),
    ("Minor blues", (0, 3, 5, 6, 7, 10)),
    ("Hirajoshi", (0, 2, 3, 7, 8)),
    ("In Sen", (0, 1, 5, 7, 10)),
    ("Iwato", (0, 1, 5, 6, 10)),
    ("Whole tone", (0, 2, 4, 6, 8, 10)),
    ("Hungarian minor", (0, 2, 3, 6, 7, 8, 11)),
    ("Double harmonic", (0, 1, 4, 5, 7, 8, 11)),
)
NOTE_NAMES = ("C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B")


class TimeSignature(NamedTuple):
    numerator: int
    denominator: int
    pulses: Tuple[int, ...]
    first_snare: int
    second_snare: int = -1
    secondary_kick: int = -1

    @property
    def steps_per_bar(self):
        return self.numerator * 8 // self.denominator


TIME_SIGNATURES = (
    TimeSignature(3, 4, (0, 2, 4), 2),
    TimeSignature(4, 4, (0, 2, 4, 6), 2, 6),
    TimeSignature(5, 4, (0, 2, 4, 6, 8), 2, 8, 6),
    TimeSignature(6, 8, (0, 3), 3),
    TimeSignature(7, 8, (0, 2, 4), 2, secondary_kick=4),
)


def c_div(numerator, denominator):
    """Integer division rounded toward zero, as in C++."""
    quotient = abs(numerator) // denominator
    return -quotient if numerator < 0 else quotient


def support_tone(scale):
    return next((interval for interval in (7, 8, 5, 6) if interval in scale), scale[-1])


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


class Pluck(Oscillator):
    def __init__(self, table, attack_length):
        super().__init__(table)
        self.attack_length = attack_length
        self.remaining = 0
        self.duration = 0

    def trigger(self, event, step_length):
        note, spacing = event
        self.tune(midi_hz(note))
        self.duration = min(RATE * 7 // 10, step_length * spacing * 7 // 8)
        self.remaining = self.duration

    def sample(self):
        if not self.remaining:
            return 0
        attack = min(self.attack_length, self.duration - self.remaining) * 256 // self.attack_length
        decay = self.remaining * 256 // self.duration
        self.remaining -= 1
        value = c_div(super().sample() * attack, 256)
        value = c_div(value * decay, 256)
        return c_div(value * decay, 256)


class Melody:
    def __init__(self, rng, bpm, tonic, scale, first_octave=1, highest_octave=3, minimum_motifs=0):
        self.rng = rng
        self.bpm = bpm
        self.tonic = tonic
        self.scale = scale
        self.first_octave = first_octave
        self.highest_octave = highest_octave
        self.motifs = []
        degrees = len(scale)
        support_degree = scale.index(support_tone(scale))
        for start in rng.sample(range(degrees), rng.randrange(minimum_motifs, 5)):
            second = (start + rng.randrange(1, degrees)) % degrees
            third = (second + rng.choice((1, degrees - 1))) % degrees
            landing = start if rng.randrange(2) else (support_degree if start == 0 else 0)
            spacings = (rng.randrange(1, 4), rng.randrange(1, 4), rng.randrange(1, 4), 2)
            self.motifs.append(((start, second, third, landing), spacings))
        self.octave = rng.randint(first_octave, highest_octave)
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
                octave = self.rng.randint(self.first_octave, self.highest_octave)
                note = self.tonic + 12 * octave + self.rng.choice(self.scale)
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
            if self.first_octave < self.highest_octave and self.rng.random() < 0.25:
                self.phrase_octave += -1 if self.octave == self.highest_octave else 1
        return note, spacing


def midi_hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def random_drum_bar(rng, meter):
    kicks, snares, hats = [], [], []
    for step in range(meter.steps_per_bar):
        pulse = step in meter.pulses
        kicks.append(step == 0 or step == meter.secondary_kick or rng.randrange(100) < (42 if pulse else 16))
        snares.append(step == meter.first_snare or (rng.randrange(100) < 82 if step == meter.second_snare
                                                   else not pulse and rng.randrange(100) < 12))
        hats.append(rng.randrange(100) < (78 if pulse else 48))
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
    kick, snare_a, snare_b, hat_a, hat_b, hat_c = (Oscillator(tables[0]) for _ in range(6))

    tonic = 36 + rng.randrange(12)
    scale_name, scale = rng.choice(SCALES)
    bpm = rng.randrange(48, 241)
    meter = rng.choice(TIME_SIGNATURES)
    steps_per_bar = meter.steps_per_bar
    beat = RATE * 60 // bpm
    step_length = beat // 2
    tempo_bias = 1 + (bpm - 48) / 46
    support = support_tone(scale)
    color_tones = tuple(note for note in scale if note not in (0, 6, support))
    intervals = (12 if rng.randrange(3) == 0 else 0, support + (12 if rng.randrange(4) == 0 else 0),
                 12 + rng.choice(color_tones))
    drone = []
    swell_seconds = []
    for interval, minimum, length, level in zip(intervals, (24, 20, 18), (52, 48, 40), (18, 12, 8)):
        shape = tables[rng.randrange(4)]
        tone = Oscillator([c_div(3 * sine + overtone, 4) for sine, overtone in zip(tables[0], shape)])
        tone.tune(midi_hz(tonic + interval))
        swell = Oscillator(tables[0])
        seconds_per_swell = minimum + int(length * (rng.randrange(1000) / 1000) ** tempo_bias)
        swell.tune(1.0 / seconds_per_swell)
        swell.phase = rng.randrange(65_536) << 16
        drone.append((tone, swell, level))
        swell_seconds.append(seconds_per_swell)
    kick.tune(rng.randrange(48, 97))
    snare_a.tune(rng.randrange(120, 221))
    snare_b.tune(rng.randrange(230, 361))
    hat_a.tune(rng.randrange(4600, 6201))
    hat_b.tune(rng.randrange(6500, 8101))
    hat_c.tune(rng.randrange(8400, 10001))
    for hat in (hat_a, hat_b, hat_c):
        hat.table = tables[3]
    lead = Pluck(tables[rng.randrange(4)], 256)
    bass = Pluck(tables[rng.randrange(2)], 512)
    gain = 0
    beat_remaining = 0
    drum_step = 0
    kick_remaining = snare_remaining = hat_remaining = 0
    kick_length = min(RATE // 5, beat // 2)
    snare_length = min(RATE * 16 // 100, beat // 2)
    hat_length = RATE * 35 // 1000
    kick_pattern, snare_pattern, hat_pattern = random_drum_bar(rng, meter)
    melody_pattern = Melody(rng, bpm, tonic, scale, minimum_motifs=1)
    bass_pattern = Melody(rng, bpm, 30 + (tonic - 30) % 12, scale, 0, 0)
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
                step = drum_step
                if kick_pattern[step]:
                    kick_remaining = kick_length
                if snare_pattern[step]:
                    snare_remaining = snare_length
                if hat_pattern[step]:
                    hat_remaining = hat_length
                accented = kick_pattern[step] or snare_pattern[step]
                lead_note = melody_pattern.step(accented)
                if lead_note is not None:
                    lead.trigger(lead_note, step_length)
                bass_note = bass_pattern.step(accented)
                if bass_note is not None:
                    bass.trigger(bass_note, step_length)
                beat_remaining = step_length
                drum_step = (step + 1) % steps_per_bar
                if drum_step == 0:
                    kick_pattern, snare_pattern, hat_pattern = random_drum_bar(rng, meter)

            bed = 0
            for tone, swell, level in drone:
                breath = 48 + (32768 + swell.sample()) * 208 // 65536
                bed += c_div(tone.sample() * breath * level, 256 * 1024)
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
            sample = bed + c_div(lead.sample(), 32) + c_div(bass.sample(), 18) + c_div(drums * 72, 100)
            sample = c_div(sample * gain, 2048)
            sample = max(-32768, min(32767, sample))
            chunk.extend(struct.pack("<h", sample))
            beat_remaining -= 1

            if len(chunk) >= 16_384:
                output.writeframesraw(chunk)
                chunk.clear()
        if chunk:
            output.writeframesraw(chunk)

    print(f"Saved {path}: {NOTE_NAMES[tonic % 12]} {scale_name}, "
          f"{bpm} BPM in {meter.numerator}/{meter.denominator}, drone swells {swell_seconds}s, "
          f"{len(melody_pattern.motifs)} lead motifs, "
          f"{len(bass_pattern.motifs)} bass motifs, {seconds}s audio")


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
