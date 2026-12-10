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

    def trigger(self, note, duration, peak=256):
        self.tune(midi_hz(note))
        self.duration = self.remaining = duration
        self.peak = peak

    def sample(self):
        if not self.remaining:
            return 0
        attack = min(self.attack_length, self.duration - self.remaining) * self.peak // self.attack_length
        decay = self.remaining * 256 // self.duration
        self.remaining -= 1
        value = c_div(super().sample() * attack, 256)
        value = c_div(value * decay, 256)
        return c_div(value * decay, 256)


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


class Motif(NamedTuple):
    lead: list
    bass: list
    drums: tuple


class Section(NamedTuple):
    motif: Motif
    octave: int
    fill_step: int
    fill_degree: int


def phrase_notes(positions, degrees, length):
    notes = [None] * length
    for step, end, degree in zip(positions, positions[1:] + [length], degrees):
        notes[step] = (degree, end - step)
    return notes


def random_motif(rng, start, bpm, scale, meter):
    steps_per_bar = meter.steps_per_bar
    bars = (3 if bpm >= 152 else 2) + (rng.random() < 0.42)
    length = bars * steps_per_bar
    rest_start = length // 2 - 1 + rng.randrange(2)
    rest_length = 3 if length >= 21 else 2
    rest_end = rest_start + rest_length
    last_note = length - 4
    count = min(3 + 2 * bars + rng.randrange(2), last_note + 1 - rest_length)
    slots = [step for step in range(1, last_note) if not rest_start <= step < rest_end]
    slots.sort(key=lambda step: rng.random() * (1.45 if step % steps_per_bar in meter.pulses else 1), reverse=True)
    positions = [0, *sorted(slots[:count - 2]), last_note]

    degrees = [start]
    answer = next(i for i, step in enumerate(positions) if step >= rest_end)
    direction = rng.choice((-1, 1))
    for i in range(1, count - 1):
        if i == answer or (i == answer + 1 and rng.random() < 0.7):
            degrees.append(degrees[i - answer])
        else:
            jump = 1 + (rng.random() < 0.3) + (rng.random() < 0.14)
            pitch = degrees[-1] + jump * (direction if rng.random() < 0.63 else -direction)
            degrees.append(max(0, min(len(scale) - 1, pitch)))
    degrees.append(0 if start == 0 or rng.random() < 0.6 else scale.index(support_tone(scale)))
    lead = phrase_notes(positions, degrees, length)
    for step in positions:
        degree, spacing = lead[step]
        if step < rest_start:
            lead[step] = degree, min(spacing, rest_start - step)
    lead[last_note] = degrees[-1], 2

    bass_positions = []
    for bar in range(bars):
        downbeat = bar * steps_per_bar
        pulse = rng.choice(meter.pulses[1:])
        bass_positions.append(downbeat)
        if pulse > 2 and rng.random() < 0.3:
            bass_positions.append(downbeat + pulse - 1)
        bass_positions.append(downbeat + pulse)
    bass_degrees = []
    melody_index = 0
    for step in bass_positions:
        while melody_index + 1 < count and positions[melody_index + 1] <= step:
            melody_index += 1
        bass_degrees.append(degrees[melody_index])
    bass = phrase_notes(bass_positions, bass_degrees, length)
    return Motif(lead, bass, tuple(random_drum_bar(rng, meter) for _ in range(bars)))


class Song:
    def __init__(self, rng, bpm, tonic, scale, meter, step_length):
        self.rng = rng
        self.tonic = tonic
        self.scale = scale
        self.steps_per_bar = meter.steps_per_bar
        self.step_length = step_length
        self.bass_root = 30 + (tonic - 30) % 12
        starts = [0, *rng.sample(range(1, len(scale)), rng.randrange(2, 5))]
        self.motifs = [random_motif(rng, start, bpm, scale, meter) for start in starts]
        self.octave = rng.randrange(1, 4)
        self.sections = self.arrange()
        self.index = self.position = 0

    def arrange(self):
        theme, *middle = self.motifs
        self.rng.shuffle(middle)
        order = [theme]
        for motif in middle:
            order.append(motif)
            if self.rng.random() < 0.35:
                order.append(motif)
        order.insert(self.rng.randrange(2, len(order)), theme)
        order.append(theme)
        sections = []
        for index, motif in enumerate(order):
            octave = self.octave
            if index and self.rng.random() < 0.28:
                octave += 1 if octave == 1 else -1 if octave == 3 else self.rng.choice((-1, 1))
            fill_step = len(motif.lead) - 1 - self.rng.randrange(2) if self.rng.random() < 0.55 else -1
            sections.append(Section(motif, octave, fill_step, self.rng.randrange(len(self.scale))))
        return sections

    def step(self):
        section = self.sections[self.index]
        motif = section.motif
        bar, beat = divmod(self.position, self.steps_per_bar)
        kicks, snares, hats = motif.drums[bar]
        kick, snare, hat = kicks[beat], snares[beat], hats[beat]
        lead_note = motif.lead[self.position]
        bass_note = motif.bass[self.position]
        lead_event = bass_event = None
        if lead_note:
            degree, spacing = lead_note
            duration = min(RATE * 7 // 10, self.step_length * spacing * 7 // 8)
            lead_event = self.tonic + 12 * section.octave + self.scale[degree], duration
        elif self.position == section.fill_step and (kick or snare):
            lead_event = (self.tonic + 12 * section.octave + self.scale[section.fill_degree],
                          self.step_length * 3 // 4, 174)
        if bass_note:
            degree, spacing = bass_note
            duration = min(RATE * 105 // 100, self.step_length * spacing * 7 // 8)
            bass_event = self.bass_root + self.scale[degree], duration

        self.position += 1
        if self.position == len(motif.lead):
            self.position = 0
            self.index += 1
            if self.index == len(self.sections):
                self.index = 0
                self.sections = self.arrange()
        return kick, snare, hat, lead_event, bass_event


def write_song(output, chunk, rng, tables, start, end, previous, fade_interval):
    kick, snare_a, snare_b, hat_a, hat_b, hat_c = (Oscillator(tables[0]) for _ in range(6))

    tonic = 36 + rng.randrange(12)
    previous_scale, previous_meter = previous
    scale_name, scale = rng.choice([entry for entry in SCALES if entry[0] != previous_scale])
    bpm = rng.randrange(48, 241)
    meter = rng.choice([candidate for candidate in TIME_SIGNATURES if candidate != previous_meter])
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
    lead = Pluck(tables[rng.randrange(4)], 256)
    bass = Pluck(tables[rng.randrange(2)], 512)
    gain = 0
    beat_remaining = 0
    kick_remaining = snare_remaining = hat_remaining = 0
    kick_length = min(RATE // 5, beat // 2)
    snare_length = min(RATE * 16 // 100, beat // 2)
    hat_length = RATE * 35 // 1000
    song = Song(rng, bpm, tonic, scale, meter, step_length)
    first_pass_bars = sum(len(section.motif.lead) for section in song.sections) // song.steps_per_bar
    frames_per_bar = song.steps_per_bar * step_length
    first_change_bar = max(first_pass_bars, (300 * RATE + frames_per_bar - 1) // frames_per_bar)
    change_at = start + rng.randint(first_change_bar, (900 * RATE) // frames_per_bar) * frames_per_bar
    changing = False
    fade_divider = 0
    print(f"{start / RATE:.1f}s · {NOTE_NAMES[tonic % 12]} {scale_name}, {bpm} BPM, "
          f"{meter.numerator}/{meter.denominator}, drone swells {swell_seconds}s, {len(song.motifs)} motifs")

    for frame in range(start, end):
        if frame == change_at:
            changing = True
            fade_interval = 56
        fade_divider += 1
        if fade_divider == fade_interval:
            fade_divider = 0
            if changing:
                gain -= 1
                if gain <= 0:
                    return frame, (scale_name, meter), fade_interval
            elif gain < 2048:
                gain += 1
        if not beat_remaining:
            hit_kick, hit_snare, hit_hat, lead_event, bass_event = song.step()
            if hit_kick:
                kick_remaining = kick_length
            if hit_snare:
                snare_remaining = snare_length
            if hit_hat:
                hat_remaining = hat_length
            if lead_event:
                lead.trigger(*lead_event)
            if bass_event:
                bass.trigger(*bass_event)
            beat_remaining = step_length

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
    return end, (scale_name, meter), fade_interval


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
    sample_count = seconds * RATE
    with wave.open(path, "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(RATE)
        chunk = bytearray()

        frame = 0
        previous = (None, None)
        fade_interval = 32
        while frame < sample_count:
            frame, previous, fade_interval = write_song(output, chunk, rng, tables, frame, sample_count,
                                                       previous, fade_interval)
        if chunk:
            output.writeframesraw(chunk)
    print(f"Saved {seconds}s of audio to {path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", default="PocketDrone-preview.wav")
    parser.add_argument("--seconds", type=int, default=30, help="render length (default: 30)")
    parser.add_argument("--seed", type=int, help="repeatable songs")
    args = parser.parse_args()
    if args.seconds < 1:
        parser.error("--seconds must be at least 1")
    render(args.output, args.seconds, args.seed)


if __name__ == "__main__":
    main()
