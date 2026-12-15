"""Exercise the Python composer and note timing without rendering minutes of PCM."""

import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import render_preview as audio


def check_envelopes():
    # Constant tables isolate the actual gain curve from the oscillator.
    tables = {shape: [256] * 1024 for shape in audio.WAVES}
    rng = random.Random(41)
    for style in audio.ARTICULATIONS:
        for bass in (False, True):
            part = audio.moving_pluck(rng, tables, "sine", style, bass)
            for length in (640, 9600):
                part.trigger(48, length, wait=3)
                assert all(part.sample() == 0 for _ in range(3))
                samples = [part.sample() for _ in range(length)]
                assert 0 < part.attack <= length // 3
                assert samples[0] == samples[-1] == part.sample() == 0
                assert samples[part.attack] == max(samples) == part.level
                assert samples[length // 2] == part.level * part.sustain // 256
            part.trigger(24, 1200)
            assert bool(part.support) == bass


def check_song(bpm, previous):
    rng = random.Random(bpm)
    meter = audio.TIME_SIGNATURES[bpm % len(audio.TIME_SIGNATURES)]
    _, scale = audio.SCALES[bpm % len(audio.SCALES)]
    tonic = 36 + bpm % 12
    n = meter.steps_per_bar
    step_frames = audio.RATE * 30 // bpm
    song = audio.Song(rng, bpm, tonic, scale, meter, step_frames, previous)
    assert song.lead_style != previous.lead_style
    assert song.bass_style not in (previous.bass_style, song.lead_style)
    assert song.octave != previous.octave
    theme = song.motifs[0]
    assert 3 <= len(song.motifs) <= 5
    assert theme.shape != song.motifs[1].shape
    assert [bool(x) for x in theme.lead[:n]] == [bool(x) for x in song.motifs[1].lead[:n]]
    for motif in song.motifs:
        assert len(motif.lead) in (2 * n, 3 * n, 4 * n)
        assert len({note[0] for note in motif.bass[::n]}) == 2
        head = [note[0] for note in motif.lead[:n] if note]
        ending = [note[0] for note in motif.lead[-n:] if note]
        assert head[0] != head[1] and head[:2] == ending[:2]
        assert ending[-1] in audio.triad(scale, motif.bass[-n][0])

    # Run the real sequencer through both kinds of breakdown. A pickup or
    # delayed note must never change the bar length or overlap the next note.
    frame = lead_end = bass_end = 0
    for turn in range(2):
        sections = song.sections
        assert sections[0].motif is theme and sections[-1].motif is theme
        assert sections[0].octave == sections[-1].octave == song.octave
        assert sections[0].bass_shift == sections[-1].bass_shift == 0
        assert all(abs(a.octave - b.octave) <= 1 for a, b in zip(sections, sections[1:]))
        assert any(part.trade for part in sections)
        for part in sections:
            assert 0 <= part.octave <= 3
            root = song.bass_root + 12 * part.bass_shift
            assert root in (tonic - 12, tonic) and root < tonic + 12 * part.octave
            quote = not part.energy and abs(part.answer_shift) == 1
            if not part.energy:
                assert abs(part.octave - song.octave) in (1, 2)
                assert quote == (turn == 0)
            for step, written in enumerate(part.motif.lead):
                drums, lead, bass, _, parts, length = song.step()
                assert not (drums[1] and drums[2])
                if quote and step < n:
                    assert not lead
                    if written:
                        assert (bass[0] - tonic) % 12 == scale[written[0]]
                elif written:
                    assert lead and lead[3] == (part.trade and step >= len(part.motif.lead) - n)
                    assert parts[2] is None  # No extra horn accent on the melody.
                if lead:
                    assert (lead[0] - tonic) % 12 in scale
                    register = (lead[0] - tonic) // 12
                    assert abs(register - part.octave) <= 1 if lead[3] else register == part.octave
                    assert lead[1] > 0 and lead[-1] in (0, length // 2)
                    assert frame >= lead_end
                    lead_end = frame + lead[-1] + lead[1]
                if bass:
                    assert (bass[0] - tonic) % 12 in scale
                    assert 0 <= bass[0] - (tonic if quote and step < n else root) < 12
                    if lead:
                        assert bass[0] < lead[0]
                    assert bass[1] > 0 and bass[-1] in (0, length // 2)
                    assert frame >= bass_end
                    bass_end = frame + bass[-1] + bass[1]
                frame += length
                if (step + 1) % n == 0:
                    assert frame % (n * step_frames) == 0
        assert song.index == song.position == 0
    return audio.PreviousSong(lead=theme.shape, octave=song.octave, bass=song.bass_shape,
                              lead_style=song.lead_style, bass_style=song.bass_style)


if __name__ == "__main__":
    check_envelopes()
    previous = audio.PreviousSong()
    registers, pairs = set(), set()
    for tempo in range(48, 241):
        previous = check_song(tempo, previous)
        registers.add(previous.octave)
        pairs.add((previous.lead_style, previous.bass_style))
    assert registers == {0, 1, 2, 3} and len(pairs) == 12
    print("Two passes through all 193 tempos with in-scale notes and bar-aligned handoffs.")
