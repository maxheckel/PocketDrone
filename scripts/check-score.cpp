// Run with c++ -std=c++17 -O2 -I. scripts/check-score.cpp -o /tmp/check-score && /tmp/check-score
#include <algorithm>
#include <cassert>
#include <cstdio>
#include <cstdlib>
#include <cstdint>
#include "InstrumentBank.h"
#include "SongSettings.h"

// The firmware draws one seed from Arduino's RNG at the start of a song.
static uint32_t seed;
static long random(long lo, long hi) {
  assert(seed >= lo && seed < hi);
  return seed;
}
#include "ElectronicScore.h"

using namespace electronic;

static void check(const Note &note, int low, int high) {
  if (!note.midi) return;
  assert(note.midi >= low && note.midi <= high);
  const int pitch = (note.midi - tonic + 24) % 12;
  const auto *end = scale->notes + scale->size;
  assert(std::find(scale->notes, end, pitch) != end);
  assert(note.length > 0 && note.delay >= 0 && note.delay < 1);
  assert(note.level > 0 && note.accent > 0);
}

int main() {
  Score score{};
  int songs = 0, steps = 0;
  for (int style = 0; style < styleCount; ++style) {
    const auto &p = profiles[style];
    const bool straightKick = style == Deep || style == House || style == Trance || style == Techno || style == Acid;
    bool answer = false, slide = false, repeat = false;
    int counts = 0, moods = 0, gestures = 0;
    for (const auto &signature : timeSignatures) for (const auto &selected : scales)
      for (int key = 0; key < 12; ++key) for (int tempo : {48, (p.lo + p.hi) / 2, 240}) {
        seed = (uint32_t(++songs) * 2654435761u) >> 1;
        meter = &signature;
        stepsPerBar = meter->numerator * 8 / meter->denominator;
        scale = &selected;
        bpm = tempo;
        tonic = 36 + key;
        score.start(style, p.center, p.color, p.vamp);
        moods |= 1 << score.chill;
        assert(score.clock == 0 && score.sectionCount <= 9);
        assert(score.motifCount >= 3 && score.motifCount <= 5);
        counts |= 1 << score.motifCount;
        assert(score.swing >= 0 && score.swing <= .271f);
        if (meter->denominator == 8) assert(!score.swing);

        // Cover the opening, two later passes, and a return to the main theme.
        const int phrase = stepsPerBar * 4, length = phrase * 22;
        Step theme{};
        bool rest = false;
        Flair current = Flair::None, previous = Flair::None;
        int lastBar = -1, counter = 0, walked = 0;
        for (int i = 0; i < length; ++i) {
          ++steps;
          const int bar = i / stepsPerBar;
          const bool singing = bar % 13 == 6;
          const Step e = score.next(length - i, singing);
          assert(e.pos == i % stepsPerBar && e.bar == (i / stepsPerBar) % 4 && e.energy <= 3);
          assert(e.count >= 8 && e.count <= 18);
          for (int j = 0; j < e.count; ++j) assert(e.degrees[j] < scale->size);
          assert(e.chill == (score.chill || e.energy == 0));
          assert(signature.pulses & (1u << e.middle));
          if (score.chill) assert(e.energy <= 2);
          if (e.chill && e.energy < 2 && !e.pos) assert(e.bass.midi);
          if (!e.pos) {
            current = e.flair;
            counter = walked = 0;
            if (current != Flair::None) {
              gestures |= 1 << int(current);
              assert(current != previous);
              assert(lastBar < 0 ? bar == 2 || bar == 3 : bar - lastBar >= (score.chill ? 5 : 3));
              previous = current;
              lastBar = bar;
            }
          }
          assert(e.flair == current);
          if (singing || !e.energy || i >= length - phrase) assert(current == Flair::None);
          const int left = stepsPerBar - e.pos;
          const bool pause = current == Flair::Break && (signature.pulses >> (e.pos + 1)) == 0;
          assert(e.rest == pause);
          if (pause) {
            assert(!score.chill && !e.kick && !e.snare && !e.hat && !e.clap && !e.accent);
            assert(!e.bass.midi && !e.lead.midi && !e.grace.midi);
            assert(bool(e.counter.midi) == (left == 1));
          }
          if (current == Flair::Walk) {
            assert(e.bar != 3);
            if (left <= 3) {
              assert(!e.slide && !e.repeat);
              walked += !!e.bass.midi;
            }
          }
          if (current == Flair::Answer && left <= 3) assert(!e.lead.midi && !e.grace.midi);
          check(e.counter, 50, 84);
          if (e.counter.midi) {
            ++counter;
            if (current == Flair::Duet) {
              const int gap = abs(e.lead.midi - e.counter.midi);
              assert(e.lead.midi && gap >= 3 && gap <= 9 && gap != 6);
              assert(e.counter.delay > e.lead.delay && e.counter.level <= e.lead.level * .5f);
            } else {
              assert(left <= 3 && (current == Flair::Answer || current == Flair::Cascade || pause));
              assert(e.counter.midi >= 61 && e.counter.midi <= 81);
            }
          }
          if (left == 1) {
            if (current == Flair::Duet) assert(counter <= 2);
            if (current == Flair::Cascade) assert(counter == 2 || (!score.chill && counter == 3));
            if (current == Flair::Walk) assert(walked == 2 || (!score.chill && walked == 3));
            if (current == Flair::Answer) assert(counter == 2 || (!score.chill && counter == 3));
          }
          if (!i) theme = e;
          if (i == (straightKick ? 2 : 1) * phrase)
            assert(std::equal(theme.degrees, theme.degrees + 2, e.degrees));
          if (i == length - phrase) {
            assert(e.count == theme.count && !e.answer);
            assert(std::equal(theme.degrees, theme.degrees + theme.count, e.degrees));
          }
          for (int d : e.chord) assert(d < scale->size);
          assert(e.chord[0] != e.chord[1] && e.chord[1] != e.chord[2] && e.chord[0] != e.chord[2]);
          assert(!(e.kick && e.snare));
          if (straightKick && e.energy) assert(e.kick == (e.pulse && !pause));
          if (!e.energy) {
            rest = true;
            assert(!e.hat && !e.snare && !e.accent && !e.clap);
          }
          check(e.lead, 50, 84);
          check(e.grace, 50, 84);
          if (e.grace.midi) assert(e.grace.midi < e.lead.midi && e.grace.delay < e.lead.delay);
          check(e.bass, 30, 51);
          for (const auto &note : e.keys) check(note, 49, 69);
          if (current == Flair::Cascade || pause || (current == Flair::Walk && left <= 3)) {
            for (const auto &note : e.keys) assert(!note.midi);
          } else if (style == Trance && e.energy >= 2 && bpm < 188)
            assert(e.keys[0].midi && e.keys[1].midi && e.keys[1].delay == .5f);
          answer |= e.lead.midi && e.answer;
          slide |= e.slide;
          repeat |= e.repeat;
        }
        assert(rest && score.clock == uint32_t(length));
        // Restart the same seed after changing the score's internal state.
        score.start(style, p.center, p.color, p.vamp);
        const Step replay = score.next();
        assert(replay.count == theme.count && replay.kick == theme.kick && replay.hat == theme.hat);
        assert(std::equal(theme.degrees, theme.degrees + theme.count, replay.degrees));
      }
    assert(moods == 3);
    assert(gestures == 0x3e);
    assert(counts == ((1 << 3) | (1 << 4) | (1 << 5)) && answer);
    assert(slide == (style == Acid || style == Dnb));
    assert(repeat == (style == Acid));
  }
  std::printf("%d styles, %d songs and %d steps. Score uses %zu bytes.\n", int(styleCount), songs, steps, sizeof(Score));
}
