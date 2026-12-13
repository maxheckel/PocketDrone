#!/usr/bin/env python3
"""Render PocketDrone's 32 kHz stereo instrumental synth to a PCM WAV file."""

import argparse
import math
import random
import struct
import wave
from typing import NamedTuple, Optional, Tuple

RATE = 32_000
# Up to eight harmonics fit under Nyquist at the highest lead note (MIDI 94).
TIMBRES = {
    "sine": (1,),
    "triangle": (1, 0, -0.18, 0, 0.05, 0, -0.02),
    "flute": (1, 0.23, 0.04, 0, -0.05),
    "square": (1, 0, 0.42, 0, 0.22, 0, 0.12),
    "clarinet": (1, 0.035, 0.86, 0, -0.26, 0, 0.12),
    "pipe": (1, 0, -0.56, 0, 0.28, 0, -0.14),
    "sawtooth": (1, 0.54, 0.32, 0.22, 0.16, 0.11, 0.08, 0.05),
    "pulse": (1, 0.72, 0.19, -0.21, -0.24, -0.11, 0.04, 0.1),
    "brass": (1, 0.84, 0.65, 0.55, 0.4, 0.28, 0.18, 0.12),
    "drawbar": (1, 0.82, 0, -0.28, 0, 0.16),
    "organ": (0.66, 1, 0, 0.45, 0, 0, 0, 0.1),
    "choir": (0.74, 1, -0.14, 0, 0, 0.32, 0, -0.21),
    "reed": (0.8, -0.24, 0.73, 0.21, 0, -0.12),
    "string": (1, -0.53, 0.08, 0.33, -0.24, 0.19, 0.22, -0.13),
    "vowel": (0.88, 0.14, -0.21, 0.92, 0.46, 0, -0.14),
    "glass": (1, 0.08, 0, 0, 0.42, 0, 0, 0.19),
    "tine": (1, 0, 0, -0.11, 0, 0.12, 0.58),
    "chime": (0.82, 0, -0.16, 0.53, 0, -0.09, 0, 0.51),
}
# Each family has a distinct balance of harmonics. Keep the drone layers related.
FAMILIES = (
    ("sine", "triangle", "flute"),
    ("square", "clarinet", "pipe"),
    ("sawtooth", "pulse", "brass"),
    ("drawbar", "organ", "choir"),
    ("reed", "string", "vowel"),
    ("glass", "tine", "chime"),
)
FAMILY = {name: family for family in FAMILIES for name in family}
WAVES = tuple(TIMBRES)
BASS_WAVES = ("sine", "triangle", "square", "clarinet", "sawtooth", "pulse", "brass",
              "drawbar", "reed", "string", "glass", "tine")
PAD_WAVES = ("sine", "triangle", "sawtooth", "square", "organ", "glass", "reed", "pulse")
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
    def __init__(self, table, attack_length, edge=None, sweep=0, depth=0):
        super().__init__(table)
        self.attack_length = attack_length
        self.edge, self.sweep, self.depth = edge, sweep, depth
        self.remaining = 0
        self.duration = 0

    def trigger(self, note, duration, peak=256):
        self.tune(midi_hz(note))
        self.duration = self.remaining = duration
        self.peak = peak

    def sample(self):
        if not self.remaining:
            return 0
        age = self.duration - self.remaining
        attack = min(self.attack_length, age) * self.peak // self.attack_length
        decay = self.remaining * 256 // self.duration
        self.remaining -= 1
        value = super().sample()
        # Blend the attack at the same phase and pitch as the body of the note.
        if age < self.sweep:
            mix = self.depth * (self.sweep - age) // self.sweep
            value += c_div((self.edge[self.phase >> 22] - value) * mix, 256)
        value = c_div(value * attack, 256)
        value = c_div(value * decay, 256)
        return c_div(value * (128 + decay // 2), 256)


class Echo:
    """Two stereo taps on one damped delay line, timed to the song."""
    def __init__(self, beat, rng):
        self.mix = rng.randint(2, 6)
        if beat > RATE * 3 // 4:
            beat //= 2
        self.short = beat * rng.randint(2, 4) // 4
        self.buffer = [0] * (beat * 5 // 4)
        self.index = self.filtered = 0

    def process(self, signal):
        left = self.buffer[self.index - self.short]
        right = self.buffer[self.index]
        self.filtered += c_div(signal + c_div(right, 3) - self.filtered, 3)
        self.buffer[self.index] = self.filtered
        self.index = (self.index + 1) % len(self.buffer)
        return c_div((left * 4 + right) * self.mix, 64), c_div((right * 4 + left) * self.mix, 64)


class BarEffects:
    """One effect at a time on the melodic instruments. Echo and room tails keep ringing."""
    def __init__(self, rng, bar_frames, pulses):
        self.rng, self.bar_frames, self.pulses = rng, bar_frames, pulses
        self.next_bar = rng.randint(2, 3)
        self.kind = None
        self.frame = self.length = 0

    def downbeat(self, bar):
        if bar != self.next_bar:
            return
        self.kind = choose_other(self.rng, ("phaser", "wah", "delay", "reverb"), self.kind)
        bars = self.rng.randint(1, 2)
        self.next_bar = bar + bars + self.rng.randint(2, 5)
        self.frame, self.length = 0, self.bar_frames * bars
        self.depth = self.rng.uniform(0.7, 1.0)
        self.cycles = bars * self.rng.choice((1, 2, self.pulses)) if self.kind == "wah" else 1
        self.reverse = self.rng.choice((False, True))
        self.low = self.band = 0.0
        self.memory = [0.0] * 4

    def process(self, signal, echo_mix):
        if self.frame >= self.length:
            return 0, 0, 0
        t = self.frame / self.length
        self.frame += 1
        mix = self.depth * min(1, 8 * t, 8 * (1 - t))
        if self.kind == "delay":
            return 0, round(signal * mix * 5.5 / echo_mix), 0
        if self.kind == "reverb":
            return 0, 0, round(signal * mix * 1.7)

        sweep = 0.5 - 0.5 * math.cos(2 * math.pi * self.cycles * t)
        if self.reverse:
            sweep = 1 - sweep
        if self.kind == "wah":
            # Sweep a resonant bandpass from roughly 330 Hz to 2.3 kHz.
            freq = 0.065 + 0.38 * sweep
            self.low += freq * self.band
            self.band += freq * (signal - self.low - 0.52 * self.band)
            return round(mix * (0.86 * self.band - 0.62 * signal)), 0, 0

        # Four all-pass stages cancel moving bands when mixed with the original.
        filtered = signal
        coefficient = 0.96 - 0.40 * sweep
        for i, state in enumerate(self.memory):
            out = state - coefficient * filtered
            self.memory[i] = filtered + coefficient * out
            filtered = out
        return round((filtered - signal) * mix * 0.5), 0, 0


class Room:
    """Scatter each reflection over four unequal paths, damping the highs."""
    def __init__(self):
        self.lines = [[0] * size for size in (1153, 1451, 1789, 2137)]
        self.positions = [0] * 4
        self.tones = [0] * 4

    def process(self, signal):
        a, b, c, d = self.tones
        half_sum = c_div(a + b + c + d, 2)
        for i, line in enumerate(self.lines):
            index = self.positions[i]
            reflection = half_sum - self.tones[i]
            self.tones[i] += c_div(line[index] - self.tones[i], 2)
            line[index] = signal + c_div(25 * reflection, 32)
            self.positions[i] = (index + 1) % len(line)
        return c_div(a + c, 5), c_div(b + d, 5)


class Drums:
    def __init__(self, sine, rng, beat):
        self.kick = Oscillator(sine)
        self.snare = Oscillator(sine)
        self.kick.tune(rng.randrange(42, 76))
        self.snare.tune(rng.randrange(130, 265))
        self.base_step = self.kick.step
        self.kick_length = min(beat // 2, rng.randrange(3500, 9001))
        self.snare_length = min(beat // 2, rng.randrange(2100, 5401))
        self.hat_length = rng.randrange(620, 2401)
        self.noise = rng.randrange(1, 1 << 32)
        self.snare_tone = rng.randint(2, 10)
        self.kick_left = self.snare_left = self.hat_left = 0
        self.low = self.mid = self.previous = 0

    def trigger(self, kick, snare, hat, pulse, downbeat):
        if kick:
            self.kick_left = self.kick_length
            self.kick.phase = 0
            self.kick_peak = 256 if downbeat else 205 if pulse else 155
        if snare:
            self.snare_left = self.snare_length
            self.snare.phase = 0
            self.snare_peak = 155 if pulse else 85
        if hat:
            self.hat_left = self.hat_length
            self.hat_peak = 180 if pulse else 124

    def sample(self):
        out = 0
        if self.kick_left:
            age = self.kick_length - self.kick_left
            sweep = max(0, 1536 - age) // 6
            self.kick.step = self.base_step + (self.base_step // 32768) * sweep * sweep
            level = self.kick_left * 256 // self.kick_length
            out = c_div(c_div(self.kick.sample() * level, 256) * level * self.kick_peak, 8 * 65536)
            self.kick_left -= 1
        if self.snare_left or self.hat_left:
            self.noise = (1664525 * self.noise + 1013904223) & 0xFFFFFFFF
            noise = (self.noise >> 16) - 32768
            if self.snare_left:
                self.mid += c_div(noise - self.mid, 2)
                self.low += c_div(self.mid - self.low, 5)
                body = c_div(self.snare.sample() * self.snare_tone, 192)
                body += c_div((self.mid - self.low) * (14 - self.snare_tone), 96)
                level = self.snare_left * 256 // self.snare_length
                out += c_div(c_div(body * level, 256) * level * self.snare_peak, 65536)
                self.snare_left -= 1
            if self.hat_left:
                level = self.hat_left * 256 // self.hat_length
                hiss = c_div(noise - self.previous, 54)
                out += c_div(c_div(hiss * level, 256) * level * self.hat_peak, 65536)
                self.hat_left -= 1
            self.previous = noise
        return out


def midi_hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def harmony(scale, degree):
    """Find two upper voices in the mode, then invert them into a compact register."""
    root = scale[degree]
    intervals = [(note - root) % 12 for note in scale]
    third = min(intervals, key=lambda n: abs(2 * n - 7))
    fifth = min((n for n in intervals if abs(n - third) >= 2), key=lambda n: abs(n - 7))
    return (root + third) % 12, (root + fifth) % 12


def random_drum_bar(rng, meter, density):
    kicks, snares, hats = [], [], []
    for step in range(meter.steps_per_bar):
        pulse = step in meter.pulses
        kicks.append(step == 0 or step == meter.secondary_kick or rng.randrange(100) < (density if pulse else density // 3))
        snares.append(step == meter.first_snare or (rng.randrange(100) < 82 if step == meter.second_snare
                                                   else not pulse and rng.randrange(100) < density // 4))
        hats.append(rng.randrange(100) < (density + 32 if pulse else density))
    return kicks, snares, hats


class Groove:
    """One identity per song. The bell and the two guitar parts run on different cycles."""
    def __init__(self, rng, meter, bpm, density):
        self.bar_steps = n = meter.steps_per_bar
        pickup = rng.choice([i for i in range(1, n - 2) if i not in meter.pulses])
        self.tail = tail = rng.choice((n - 2, n - 1))
        self.bass = {0: 0, pickup: rng.choice((0, 2)), tail: rng.choice((1, 2))}
        if bpm < 175 and rng.random() < 0.7:
            self.bass.setdefault(rng.choice(meter.pulses[1:]), 2)
        self.turnaround = rng.choice([i for i in range(3) if i != self.bass[tail]])
        self.drums = [random_drum_bar(rng, meter, density) for _ in range(2)]
        for kicks, snares, hats in self.drums:
            kicks[pickup] = hats[pickup] = True
            snares[pickup] = False
        self.drums[1][0][tail] = not self.drums[0][0][tail]
        # Short offbeats leave holes for a second part halfway through an eighth.
        offbeats = [i for i in range(1, n) if i not in meter.pulses and i != pickup]
        rng.shuffle(offbeats)
        self.chops = {i: (False, rng.randrange(3)) for i in offbeats[:2]}
        gaps = [i for i in range(n) if i not in self.chops and i != tail]
        for i in rng.sample(gaps, 1 if bpm > 170 else 2):
            self.chops[i] = (True, rng.randrange(3))
        self.bell_cycle = rng.choice([k for k in (3, 5) if n % k])
        self.bell_offset = rng.randrange(self.bell_cycle)
        self.turn_bars = rng.choice((2, 3, 4))
        self.direction = rng.choice((-1, 1))
        self.reply = rng.randrange(3)
        self.shaker = meter.pulses
        self.extra_shake = bpm < 140

    def events(self, clock, position, energy, motif, step):
        turn = clock // (self.bar_steps * self.turn_bars) * self.direction % 3
        bell = (clock + self.bell_offset) % self.bell_cycle == 0
        chop = self.chops.get(position)
        if chop:
            late, role = chop
            chop = (late, (role + turn) % 3) if energy >= 1 + late else None
        # Answer the lead in its written rests, then double the ending at the peak.
        answer = None
        if energy >= 2 and step == motif.reply_step:
            answer = (self.reply + turn) % 3
        if energy == 3 and step in (len(motif.lead) - 2, len(motif.lead) - 1):
            answer = (self.reply + turn + step - len(motif.lead) + 3) % 3
        shaker = energy >= 2 and (position in self.shaker or energy == 3 and self.extra_shake)
        return bell, chop, answer, shaker


class Motif(NamedTuple):
    lead: list
    bass: list
    reply_step: int
    shape: str


class Section(NamedTuple):
    motif: Motif
    answer_shift: int
    octave: int
    fill_step: int
    fill_degree: int
    energy: int


def phrase_notes(positions, degrees, length):
    notes = [None] * length
    for step, end, degree in zip(positions, positions[1:] + [length], degrees):
        notes[step] = (degree, end - step)
    return notes


def random_motif(rng, start, bpm, scale, meter, groove, shape):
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
            if pitch < 0 or pitch >= len(scale):
                pitch = 2 * degrees[-1] - pitch
            degrees.append(max(0, min(len(scale) - 1, pitch)))
    degrees.append(0 if start == 0 or rng.random() < 0.6 else scale.index(support_tone(scale)))
    lead = phrase_notes(positions, degrees, length)
    for step in positions:
        degree, spacing = lead[step]
        if step < rest_start:
            lead[step] = degree, min(spacing, rest_start - step)
    lead[last_note] = degrees[-1], 2

    # Stay on the tonic for most of each phrase. Turn the riff through the
    # motif's own chord at the end and land back on the tonic.
    bass_positions, bass_degrees = [], []
    for bar in range(bars):
        root = start if bar == bars - 1 else 0
        chord = (root, *(scale.index(note) for note in harmony(scale, root)))
        for pos, role in sorted(groove.bass.items()):
            if bar == bars - 1 and pos == groove.tail:
                role = groove.turnaround
            bass_positions.append(bar * steps_per_bar + pos)
            bass_degrees.append(chord[role])
    bass = phrase_notes(bass_positions, bass_degrees, length)
    return Motif(lead, bass, rest_start, shape)


class PreviousSong(NamedTuple):
    scale: str = ""
    meter: Optional[TimeSignature] = None
    lead: str = ""
    octave: int = -1
    drone: str = ""
    root: int = -1
    bass: str = ""


def choose_other(rng, values, previous):
    return rng.choice([value for value in values if value != previous])


def choose_tone(rng, pool, *avoid):
    excluded = {FAMILY[name] for name in avoid if name}
    return rng.choice([name for name in pool if FAMILY[name] not in excluded])


def moving_pluck(rng, tables, shape, attack, *avoid):
    edge = choose_tone(rng, WAVES, shape, *avoid)
    return Pluck(tables[shape], attack, tables[edge], rng.randint(1600, 6400), rng.randint(64, 180))


class Song:
    def __init__(self, rng, bpm, tonic, scale, meter, step_length, previous, drone_shape=None):
        self.rng = rng
        self.tonic = tonic
        self.scale = scale
        self.meter = meter
        self.steps_per_bar = meter.steps_per_bar
        self.step_length = step_length
        self.bass_root = 29 + (tonic - 29) % 12 + (12 if rng.random() < 0.12 else 0)
        self.lead_gate = rng.randint(7, 16)
        self.bass_gate = rng.randint(9, 14)
        self.pad_chance = rng.randint(25, 95)
        self.groove = Groove(rng, meter, bpm, rng.randint(24, 54))
        self.clock = 0
        starts = [0, *rng.sample(range(1, len(scale)), rng.randrange(2, 5))]
        theme = choose_tone(rng, WAVES, previous.lead, drone_shape)
        answer = choose_tone(rng, WAVES, theme, drone_shape)
        self.bass_shape = choose_tone(rng, BASS_WAVES, previous.bass, theme, answer, drone_shape)
        self.motifs = [random_motif(rng, start, bpm, scale, meter, self.groove,
                                    answer if i == 1 or (i and rng.random() < 0.4) else theme)
                       for i, start in enumerate(starts)]
        self.octave = choose_other(rng, (1, 2, 3), previous.octave)
        self.returns = [0] * len(self.motifs)
        self.sections = self.arrange()
        self.index = self.position = 0
        self.swing = step_length * rng.randrange(5, 12) // 100

    def arrange(self):
        middle = list(range(1, len(self.motifs)))
        self.rng.shuffle(middle)
        order = [0]
        for motif in middle:
            order.append(motif)
            if self.rng.random() < 0.35:
                order.append(motif)
        reprise = self.rng.randrange(2, len(order))
        order.insert(reprise, 0)
        order.append(0)
        sections = []
        for index, part in enumerate(order):
            motif = self.motifs[part]
            # Move only the answer away and back over four statements of this riff.
            shift = (0, 1, 2, 1)[self.returns[part] % 4] * self.groove.direction
            self.returns[part] += 1
            octave = self.octave
            if index and self.rng.random() < 0.44:
                octave += 1 if octave == 1 else -1 if octave == 3 else self.rng.choice((-1, 1))
            fill_step = len(motif.lead) - 1 - self.rng.randrange(2) if self.rng.random() < 0.55 else -1
            energy = 0 if index == reprise else 1 if index == 0 else 3 if index in (reprise - 1, len(order) - 1) else 2
            sections.append(Section(motif, shift, octave, fill_step, self.rng.randrange(len(self.scale)), energy))
        return sections

    def step(self):
        section = self.sections[self.index]
        motif = section.motif
        bar, beat = divmod(self.position, self.steps_per_bar)
        kicks, snares, hats = self.groove.drums[self.clock // self.steps_per_bar % 2]
        energy = section.energy
        parts = self.groove.events(self.clock, beat, energy, motif, self.position)
        intro = self.clock < self.steps_per_bar
        self.clock += 1
        kick, snare, hat = kicks[beat], snares[beat], hats[beat]
        if energy == 0:
            kick = beat == 0
            snare = False
            hat = hat and bar > 0
        if self.position == len(motif.lead) - 1 and energy != 1:
            snare = True
        pulse = beat in self.meter.pulses
        step_length = self.step_length
        if self.meter.denominator == 4:
            step_length += self.swing if beat % 2 == 0 else -self.swing
        lead_note = motif.lead[self.position]
        bass_note = motif.bass[self.position]
        lead_event = bass_event = chord = None
        lead_root = self.tonic + 12 * section.octave
        if lead_note and not intro:
            degree, spacing = lead_note
            if motif.reply_step < self.position < len(motif.lead) - 4:
                degree = abs(degree + section.answer_shift)
                if degree >= len(self.scale):
                    degree = 2 * (len(self.scale) - 1) - degree
            span = self.step_length * spacing + (step_length - self.step_length if spacing % 2 else 0)
            duration = min(RATE * 6 // 5, span * self.lead_gate // 16)
            note = lead_root + self.scale[degree]
            peak = (256 if pulse else 195) - max(0, note - 68) * 4
            lead_event = note, duration, peak
        elif energy < 3 and self.position == section.fill_step and (kick or snare):
            lead_event = lead_root + self.scale[section.fill_degree], step_length * 3 // 4, 140
        if bass_note:
            degree, spacing = bass_note
            span = self.step_length * spacing + (step_length - self.step_length if spacing % 2 else 0)
            duration = min(RATE * 3 // 2, span * self.bass_gate // 16)
            bass_event = self.bass_root + self.scale[degree], duration, 256 if beat == 0 else 195
            if beat == 0 and energy and not intro and self.rng.randrange(100) < self.pad_chance:
                chord = harmony(self.scale, degree)

        self.position += 1
        if self.position == len(motif.lead):
            self.position = 0
            self.index += 1
            if self.index == len(self.sections):
                self.index = 0
                self.sections = self.arrange()
        return (kick, snare, hat, pulse, beat == 0), lead_event, bass_event, chord, parts, step_length


def drone_voicing(targets, chord):
    """Keep common tones, moving the other voices to the nearest free chord notes."""
    pitches = [octave + pitch for octave in (0, 12, 24) for pitch in chord]
    notes = list(targets)
    for i, target in enumerate(targets):
        if target not in pitches:
            notes[i] = min((n for n in pitches if n not in notes), key=lambda n: abs(n - target))
    return notes


def random_drone(rng, tables, tonic, scale, bpm, root, primary, bar_frames):
    # Give high drones a lower anchor, and spread close seconds across registers.
    support = support_tone(scale)
    color = rng.choice([n for n in scale if 2 <= n <= 10 and n not in (6, support)])
    companion = rng.choice((0, support, 12) if root == 24 else (support, 12 + support, 12 if root == 0 else 0))
    upper = color + rng.choice((12, 24))
    if min(abs(upper - root), abs(upper - companion)) <= 2:
        upper += 12 if upper < 24 else -12
    intervals = [root, companion, upper, 24 if root < 24 else 12 if companion == 0 else 0]
    count = rng.randint(2, 4)
    levels = {2: (33, 24), 3: (28, 20, 15), 4: (25, 18, 14, 11)}[count]
    tempo_bias = 1 + (bpm - 48) / 46
    phase = rng.random()
    drone = []
    secondary = choose_tone(rng, WAVES, primary)
    for i, level in enumerate(levels):
        shape = primary if i == 0 else rng.choice(FAMILY[primary])
        shadow = tables[secondary if i == 0 else rng.choice(FAMILY[secondary])]
        tone = Oscillator(tables[shape])
        seconds = 24 - i * 4 + 54 * rng.random() ** tempo_bias
        bars = 2 * max(2, round(seconds * RATE / (2 * bar_frames)))
        if i == 0:
            fade_bars = 4 * max(1, int(bars * 1.25 / 4 + 0.5))
        offset = int((phase + i / count) * bars) * bar_frames
        level = level * 5 // 8 if tonic + intervals[i] >= 60 else level
        drone.append((tone, shadow, offset, bars * bar_frames, level))
    return drone, intervals[:count], fade_bars * bar_frames


def random_partials(rng, bass=False):
    """Design a new harmonic spectrum without starting from a preset."""
    focus = rng.randint(2, 5 if bass else 8)
    brightness = rng.uniform(0.32, 1.0) * (0.72 if bass else 1)
    rolloff = rng.uniform(0.35, 1.7)
    even = rng.random()
    partials = [1.0 if bass else rng.uniform(0.72, 1.0)]
    for h in range(2, 9):
        weight = 0.65 * rng.random() * (2 / h) ** rolloff
        weight *= even if h % 2 == 0 else 1 - even
        if h == focus:
            weight += 0.8
        partials.append(rng.choice((-1, 1)) * brightness * weight)
    return partials


def wavetable(sine, partials):
    values = [sum(weight * sine[(index * harmonic) % 1024]
                  for harmonic, weight in enumerate(partials, 1)) for index in range(1024)]
    peak = max(map(abs, values))
    return [round(32767 * value / peak) for value in values]


def write_song(output, chunk, rng, tables, start, end, previous, fade_interval, voices):
    tonic = 36 + rng.randrange(12)
    scale_name, scale = rng.choice([entry for entry in SCALES if entry[0] != previous.scale])
    bpm = rng.randrange(48, 241)
    meter = choose_other(rng, TIME_SIGNATURES, previous.meter)
    beat = RATE * 60 // bpm
    step_length = beat // 2
    root = choose_other(rng, (0, 12, 24), previous.root)
    primary = choose_tone(rng, WAVES, previous.drone)
    frames_per_bar = meter.steps_per_bar * step_length
    drone, targets, fade_frames = random_drone(rng, tables, tonic, scale, bpm, root, primary, frames_per_bar)
    sine = tables["sine"]
    room = Room()
    song = Song(rng, bpm, tonic, scale, meter, step_length, previous, primary)
    current = PreviousSong(scale_name, meter, song.motifs[0].shape, song.octave, primary, root, song.bass_shape)
    lead = moving_pluck(rng, tables, current.lead, rng.randint(128, 1344), song.motifs[1].shape)
    bass = moving_pluck(rng, tables, current.bass, rng.randint(160, 960))
    pad_a, pad_b = (Oscillator(tables[shape]) for shape in rng.sample(PAD_WAVES, 2))
    pad_octave = rng.choice((0, 12, 12, 24))
    drums = Drums(tables["sine"], rng, beat)
    guitars = [Pluck(tables["sawtooth"], 64), Pluck(tables["pulse"], 80)]
    horns = [Pluck(tables["reed"], 480), Pluck(tables["sawtooth"], 600)]
    bell = Pluck(tables["reed"], 32)
    delayed = None
    shake_at = -1
    echo = Echo(beat, rng)
    pad_active = False
    gain = 0
    beat_remaining = 0
    first_pass_bars = sum(len(section.motif.lead) for section in song.sections) // song.steps_per_bar
    first_change_bar = max(first_pass_bars, (300 * RATE + frames_per_bar - 1) // frames_per_bar)
    change_at = start + rng.randint(first_change_bar, (900 * RATE) // frames_per_bar) * frames_per_bar
    effects = BarEffects(rng, frames_per_bar, len(meter.pulses))
    # Keep the notes, groove and effects identical when auditioning different voices.
    sound = random.Random(rng.getrandbits(64))

    def generated():
        return voices == "generated" or (voices == "mixed" and sound.random() < 0.5)

    def new_table(low=False):
        return wavetable(sine, random_partials(sound, low))

    lead_name, bass_name, drone_name = f"{current.lead}/{song.motifs[1].shape}", current.bass, primary
    lead_tables = tables
    if generated():
        lead_name = "generated"
        lead_tables = {current.lead: new_table(), song.motifs[1].shape: new_table()}
        lead.edge = new_table()
    if generated():
        bass_name = "generated"
        bass.table, bass.edge = new_table(True), new_table(True)
    if generated():
        drone_name = "generated"
        body, shadow = new_table(), new_table()
        drone = [(Oscillator(body), shadow, offset, period, level) for _, _, offset, period, level in drone]
    changing = False
    fade_divider = 0
    print(f"{start / RATE:.1f}s · {NOTE_NAMES[tonic % 12]} {scale_name}, {bpm} BPM, "
          f"{meter.numerator}/{meter.denominator}, {len(drone)} drone voices, "
          f"{lead_name} lead, {bass_name} bass, {drone_name} drone, {len(song.motifs)} motifs")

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
                    return frame, current, fade_interval
            elif gain < 2048:
                gain += 1
        if not beat_remaining:
            position = song.position % meter.steps_per_bar
            motif = song.sections[song.index].motif
            if song.position == 0:
                lead.table = lead_tables[motif.shape]
            if position in meter.pulses:
                next_pulse = next((p for p in meter.pulses if p > position), meter.steps_per_bar)
                pulse_frames = (next_pulse - position) * step_length
                pulse_start = frame
            if position == 0:
                effects.downbeat(song.clock // meter.steps_per_bar)
                degree = motif.bass[song.position][0]
                triad = (scale[degree], *harmony(scale, degree))
                for layer, pitch in zip(drone, drone_voicing(targets, triad)):
                    layer[0].tune(midi_hz(tonic + pitch))
            percussion, lead_event, bass_event, chord, parts, beat_remaining = song.step()
            strike, chop, answer, shaker = parts
            if shaker:
                shake_at = frame + beat_remaining // 2
            if strike:
                # A short pitch transient sounds like a wood block. Accent the shifting offbeats.
                bell.trigger(tonic + 24, 2240, 164 if position in meter.pulses else 232)
                bell_base = bell.step
            if chop:
                late, role = chop
                if late:
                    delayed = frame + beat_remaining // 2, tonic + 24 + triad[role]
                else:
                    guitars[0].trigger(tonic + 12 + triad[role], min(3200, beat_remaining * 3 // 4))
            if answer is not None:
                for i, horn in enumerate(horns):
                    horn.trigger(tonic + 12 + triad[(answer + i) % 3], min(9200, beat_remaining * 7 // 8))
            drums.trigger(*percussion)
            if position == 0:
                pad_active = chord is not None
            if chord:
                pad_a.tune(midi_hz(tonic + pad_octave + chord[0]))
                pad_b.tune(midi_hz(tonic + pad_octave + chord[1]))
            if lead_event:
                lead.trigger(*lead_event)
            if bass_event:
                bass.trigger(*bass_event)

        if frame == shake_at:
            drums.hat_left = drums.hat_length
            drums.hat_peak = 76
        if bell.remaining:
            bell.step = bell_base + (bell_base // 1024) * max(0, bell.remaining - 1984)
        if delayed and frame == delayed[0]:
            guitars[1].trigger(delayed[1], min(2360, step_length // 2))
            delayed = None
        elapsed = frame - start
        bed = 0
        for tone, shadow, offset, period, level in drone:
            phase = (elapsed + offset) % period * 1024 // period
            amount = (32768 + sine[(phase + 256) % 1024]) >> 8
            value = tone.sample() * (amount * 7 // 8) + shadow[tone.phase >> 22] * ((256 - amount) // 2)
            bed += c_div(value * level, 256 * 1024)
        # Shared 0–80% swell over whole bars, with a smaller accent on each pulse.
        dip = (32768 - sine[elapsed % fade_frames * 1024 // fade_frames] + 128) >> 8
        pulse_phase = (frame - pulse_start) * 1024 // pulse_frames
        accent = 232 + round(24 * sine[(pulse_phase + 256) % 1024] / 32768)
        bed = c_div(c_div(bed * (65536 - dip * dip), 81920) * accent, 256)
        a = b = 0
        if pad_active:
            bar_frame = elapsed % frames_per_bar
            swell = min(bar_frame, frames_per_bar - bar_frame) * 512 // frames_per_bar
            pad_level = swell * (512 - swell) // 256
            a = c_div(pad_a.sample() * pad_level, 256 * 50)
            b = c_div(pad_b.sample() * pad_level, 256 * 50)
        melody = c_div(lead.sample(), 20)
        drums_out = drums.sample()
        chop_l, chop_r = c_div(guitars[0].sample(), 15), c_div(guitars[1].sample(), 19)
        brass = c_div(horns[0].sample(), 21) + c_div(horns[1].sample(), 26)
        band = bed + melody + brass + c_div(3 * (chop_l + chop_r), 4)
        color, delay_send, room_send = effects.process(band, echo.mix)
        left, right = echo.process(melody + delay_send)
        room_left, room_right = room.process(melody + c_div(left + right, 2) + c_div(a + b, 3) + room_send)
        left += a + c_div(b, 2) + room_left
        right += b + c_div(a, 2) + room_right
        left += chop_l + c_div(chop_r, 2)
        right += chop_r + c_div(chop_l, 2)
        dry = bed + melody + c_div(bass.sample(), 15) + drums_out + brass + c_div(bell.sample(), 29) + color
        chunk.extend(struct.pack("<hh", c_div((dry + left) * gain, 2048), c_div((dry + right) * gain, 2048)))
        beat_remaining -= 1

        if len(chunk) >= 16_384:
            output.writeframesraw(chunk)
            chunk.clear()
    return end, current, fade_interval


def render(path, seconds, seed, voices="mixed"):
    rng = random.Random(seed)
    sine = [math.sin(index * 2 * math.pi / 1024) for index in range(1024)]
    tables = {name: wavetable(sine, partials) for name, partials in TIMBRES.items()}
    sample_count = seconds * RATE
    with wave.open(path, "wb") as output:
        output.setnchannels(2)
        output.setsampwidth(2)
        output.setframerate(RATE)
        chunk = bytearray()

        frame = 0
        previous = PreviousSong()
        fade_interval = 32
        while frame < sample_count:
            frame, previous, fade_interval = write_song(output, chunk, rng, tables, frame, sample_count,
                                                       previous, fade_interval, voices)
        if chunk:
            output.writeframesraw(chunk)
    print(f"Saved {seconds}s of audio to {path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", default="PocketDrone-preview.wav")
    parser.add_argument("--seconds", type=int, default=30, help="render length (default: 30)")
    parser.add_argument("--seed", type=int, help="repeatable songs")
    parser.add_argument("--voices", choices=("mixed", "generated", "presets"), default="mixed",
                        help="waveform source for lead, bass and drone (default: mixed)")
    args = parser.parse_args()
    if args.seconds < 1:
        parser.error("--seconds must be at least 1")
    render(args.output, args.seconds, args.seed, args.voices)


if __name__ == "__main__":
    main()
