"""Exercise the Python composer and note timing without rendering minutes of PCM."""

import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import render_preview as audio


def check_song(bpm):
    rng = random.Random(bpm)
    meter = audio.TIME_SIGNATURES[bpm % len(audio.TIME_SIGNATURES)]
    _, scale = audio.SCALES[bpm % len(audio.SCALES)]
    tonic = 36 + bpm % 12
    n = meter.steps_per_bar
    step_frames = audio.RATE * 30 // bpm
    song = audio.Song(rng, bpm, tonic, scale, meter, step_frames, audio.PreviousSong())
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
        assert any(part.trade for part in sections)
        for part in sections:
            quote = not part.energy and abs(part.answer_shift) == 1
            if not part.energy:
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
                    assert lead[1] > 0 and lead[-1] in (0, length // 2)
                    assert frame >= lead_end
                    lead_end = frame + lead[-1] + lead[1]
                if bass:
                    assert (bass[0] - tonic) % 12 in scale
                    assert bass[1] > 0 and bass[-1] in (0, length // 2)
                    assert frame >= bass_end
                    bass_end = frame + bass[-1] + bass[1]
                frame += length
                if (step + 1) % n == 0:
                    assert frame % (n * step_frames) == 0
        assert song.index == song.position == 0


if __name__ == "__main__":
    for tempo in range(48, 241):
        check_song(tempo)
    print("Two passes through all 193 tempos with in-scale notes and bar-aligned handoffs.")
