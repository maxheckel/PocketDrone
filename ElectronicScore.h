#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include "InstrumentBank.h"

// Fixed-size counterpart of web-score.js. The sketch supplies the current
// scale, tonic, meter, stepsPerBar and bpm before calling Score::start.
namespace electronic {
enum class Flair : uint8_t { None, Cascade, Duet, Answer, Walk, Break };

struct Note {
  uint8_t midi;  // Zero means rest.
  float delay;   // Fraction of this swung eighth.
  float length;  // In straight eighths, with swing already accounted for.
  float level, accent;
};
struct Step {
  Note lead, grace, bass, keys[3], counter;
  Flair flair;
  uint8_t pos, bar, energy, middle, chord[3], degrees[20], count;
  bool chill, intro, pulse, kick, snare, hat, accent, clap, open, answer, slide, repeat, rest;
  float motion;
};

struct Score {
  uint32_t clock;
  uint8_t motifCount, sectionCount, leadOctave;
  float swing;
  bool chill;

 private:
  uint8_t id, n, center, bassCenter;
  uint32_t state;
  // Only one external draw for the score. The number of notes and variations
  // can't perturb the synth's voice, effects or lyric rolls.
  static int draw(uint32_t &state, int count) {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    return int((state >> 16) * count >> 16);
  }
  int pick(int count) { return draw(state, count); }
  bool chance(int percent) { return pick(100) < percent; }
  static int flag(int i) { return 1 << i; }
  static int bits(int mask) { return __builtin_popcount(unsigned(mask)); }
  static int first(int mask) { return __builtin_ctz(unsigned(mask)); }
  static int last(int mask) { return 31 - __builtin_clz(unsigned(mask)); }
  int chooseBit(int mask) {
    int skip = pick(bits(mask));
    while (skip--) mask &= mask - 1;
    return first(mask);
  }
  int allSteps() const { return flag(n) - 1; }
  int offbeats() const { return allSteps() & ~meter->pulses; }
  bool pulse(int pos) const { return meter->pulses & flag(pos); }
  bool upbeat(int pos) const { return pulse(pos + 1 == n ? 0 : pos + 1); }
  bool driving() const { return id == Trance || id == Synthwave; }
  bool minimal() const { return id == Techno || id == Acid; }
  bool fourOnFloor() const { return id == Deep || id == House || id == Trance || minimal(); }
  uint8_t degree(int midi) const {
    const int semitone = (midi + 24 - tonic) % 12;
    for (uint8_t i = 0; i < scale->size; ++i) if (scale->notes[i] == semitone) return i;
    return 255;
  }

  struct Pattern {
    uint16_t kicks, snares, hats, accents;
  } drums[4];
  uint8_t pickup, anchor, middle, phase, turnBars, direction;
  uint16_t chops, late, lowSteps;
  uint8_t chopRole[10], bassRole[10];
  bool intro, reverse, grace;
  float gate, spread, leadLag;

  void groove() {
    // The meter defines groups, including the long beat in 7/8.
    constexpr uint8_t shuffle[][2] = {{3,11},{16,27},{0,2},{4,13},{10,22},
                                       {0,2},{0,4},{0,5},{0,6},{2,11}};
    const auto &s = shuffle[id];
    swing = meter->denominator == 8 ? 0 : (s[0] + pick(s[1] - s[0] + 1)) * 0.01f
        * (bpm <= 155 ? 1.0f : 155.0f / bpm);
    const int off = offbeats();
    int groups = meter->pulses;
    for (int skip = bits(groups) / 2; skip; --skip) groups &= groups - 1;
    middle = first(groups);
    // Odd meters use the later pulse for the second kick. 5/4 overrides
    // that placement to make room for its long second half.
    const int secondKick = meter->secondaryKick >= 0 ? meter->secondaryKick
        : bits(meter->pulses) % 2 ? first(groups & (groups - 1)) : middle;
    int around = 0;
    for (int i = 1; i < n; ++i) if (abs(i - secondKick) <= 2 && !pulse(i)) around |= flag(i);
    const int sync = chooseBit(around);
    anchor = id == Garage || id == Breaks ? sync : id == Dnb ? secondKick + 1 : secondKick;
    pickup = chooseBit(off & ~flag(anchor) & (allSteps() >> 1));
    phase = pick(3);
    turnBars = 4 << pick(3);
    direction = 1 + pick(2);
    int density = 55 + pick(40);
    if (bpm > 165) density = density * 76 / 100;
    intro = id == Down && chance(42);
    reverse = chance(40);
    grace = chance(66);
    gate = (78 + pick(24)) * 0.01f;
    spread = (4 + pick(8)) * 0.001f * bpm / 30;
    leadLag = (4 + pick(15)) * 0.001f * bpm / 30;
    const int tail = n - 2 + pick(2);
    const int low = chooseBit(off & (allSteps() >> 2));
    lowSteps = 1 | flag(low) | flag(tail);
    bassRole[0] = 0;
    bassRole[low] = pick(2) * 2;
    bassRole[tail] = 1 + pick(2);
    if (bpm < 175 && chance(70)) {
      const int extra = chooseBit(meter->pulses & ~1);
      if (!(lowSteps & flag(extra))) bassRole[extra] = 2;
      lowSteps |= flag(extra);
    }
    chops = late = 0;
    for (int i = 0; i < (bpm > 170 ? 3 : 4); ++i) {
      const int available = (i < 2 ? off & ~flag(low) : allSteps() & ~flag(tail)) & ~chops;
      if (!available) continue;
      const int slot = chooseBit(available);
      chops |= flag(slot);
      if (i >= 2) late |= flag(slot);
      chopRole[slot] = pick(3);
    }

    for (int bar = 0; bar < 4; ++bar) {
      Pattern &d = drums[bar];
      d = {};
      for (int i = 0; i < n; ++i) {
        const bool on = pulse(i), up = upbeat(i);
        const bool back = i == meter->firstSnare || i == meter->secondSnare;
        const bool turn = bar % 2 && i == pickup;
        const bool cross = (bar * n + i + phase) % 3 == 0;
        bool k = !i, a = false, h = false, sn = false;
        switch (id) {
          case House: k = on; a = back; h = up || chance(density / 3); break;
          case Deep:
            k = on; a = back && (i == meter->secondSnare || meter->secondSnare < 0 || chance(density));
            h = up && (!turn || chance(density)); sn = turn && !h; break;
          case Techno: k = on; a = cross; h = up || chance(density); sn = turn && chance(58); break;
          case Acid: k = on; a = back; h = up || chance(density * 72 / 100); sn = !on && cross && chance(density); break;
          case Trance: k = on; a = back; h = up || chance(density * 48 / 100); break;
          case Garage:
            k |= i == anchor || (turn && chance(58));
            sn = back; h = up || chance(density * 55 / 100); a = (cross && !sn) || turn; break;
          case Breaks:
            k |= i == anchor || turn || (i == n - 1 && chance(32));
            sn = back || (!on && !k && chance(15)); h = on || chance(density); a = cross && !sn; break;
          case Down:
            k |= turn || (i == sync && chance(54)); sn = bpm > 103 || !phase ? i == secondKick : back;
            h = chance(density * (on ? 65 : 84) / 100); a = up && cross; break;
          case Synthwave:
            k |= i == secondKick || (turn && chance(density)); sn = back;
            h = on || chance(density); a = bar == 3 && i >= n - 2; break;
          case Dnb:
            k |= i == (bar % 2 && phase == 1 ? secondKick - 1 : anchor) || (turn && chance(27));
            sn = back; h = up || chance(density); a = !sn && (cross || i == n - 1); break;
        }
        if (k && !sn) d.kicks |= flag(i);
        if (sn) d.snares |= flag(i);
        if (h) d.hats |= flag(i);
        if (a) d.accents |= flag(i);
      }
    }
  }

  // One chord per scale degree. The bass supplies the root so the three
  // upper voices can substitute a seventh, sixth or ninth.
  struct Chord {
    uint8_t core[3], color, mask, quality;
    bool has(int d) const { return d != 255 && (mask & flag(d)); }
  } palette[7];
  uint8_t changes[2][4];
  void harmony(int colorChance, int vampChance) {
    for (int root = 0; root < scale->size; ++root) {
      auto &c = palette[root];
      const int base = tonic + scale->notes[root];
      int third = 0, fifth = 0;
      for (int i : {3, 4, 5, 2}) if (degree(base + i) != 255) { third = i; break; }
      for (int i : {7, 8, 9, 10, 5}) if (degree(base + i) != 255 && i != third) { fifth = i; break; }
      c.core[0] = root;
      c.core[1] = degree(base + third);
      c.core[2] = degree(base + fifth);
      c.mask = flag(root) | flag(c.core[1]) | flag(c.core[2]);
      c.quality = (third == 3 || third == 4) + (fifth == 7);
      int extras = 0;
      for (int i : {10, 11, 9, 2, 5}) {
        const int d = degree(base + i);
        if (d != 255 && abs(i - third) > 1 && abs(i - fifth) > 1) extras |= flag(d);
      }
      c.color = extras && (bits(c.mask) < 3 || chance(colorChance)) ? chooseBit(extras) : c.core[2];
      c.mask |= flag(c.color);
      // Some Japanese pentatonics have no conventional third for a given root.
      for (int i = 0; i < scale->size && bits(c.mask) < 3; ++i) c.mask |= flag(i);
      if (!third) c.core[1] = first(c.mask & ~flag(root) & ~flag(c.core[2]));
      if (!fifth) c.core[2] = first(c.mask & ~flag(root) & ~flag(c.core[1]));
    }
    for (int pass = 0; pass < 2; ++pass) {
      const bool vamp = !pass && chance(vampChance);
      int best = -100000;
      for (int trial = 0; trial < 36; ++trial) {
        uint8_t path[4] = {uint8_t(pass ? 1 + pick(scale->size - 1) : 0)};
        int score = pick(450), used = 0;
        for (int i = 1; i < 4; ++i) {
          int choices = (flag(scale->size) - 1) & ~flag(path[i - 1]);
          if (i == 3) choices &= ~flag(path[0]);
          path[i] = chooseBit(choices);
        }
        if (vamp) {
          const uint8_t away = path[1];
          if (pick(2)) path[1] = 0;
          path[2] = path[1] ? 0 : away;
          if (chance(68)) path[3] = away;
        }
        for (int i = 0; i < 4; ++i) {
          const int a = path[i], b = path[(i + 1) % 4];
          used |= flag(a);
          const int move = (scale->notes[b] - scale->notes[a] + 12) % 12;
          const int gap = move < 6 ? move : 12 - move;
          const int common = bits(palette[a].mask & palette[b].mask);
          if (pass && a != changes[0][i]) score += 100;
          score += 125 * palette[a].quality + 58 * (common > 2 ? 2 : common);
          score += gap == 5 ? 100 : gap == 6 ? -200 : gap == 1 ? -100 : 0;
          if (id == Deep || id == Down) score += 150 * common;
          if (driving()) score += 180 * (gap == 2 || gap == 5) + 300 * (i == 3 && move == 5);
          if (minimal()) score += 300 * (a == 0) + 100 * (gap <= 3);
        }
        score += 170 * bits(used);
        if (score > best) {
          best = score;
          std::copy_n(path, 4, changes[pass]);
        }
      }
    }
  }

  struct Bar {
    uint8_t root, keys[3];
    bool crowded(int midi) const {
      for (int key : keys) if (abs(key - midi) == 1) return true;
      return false;
    }
  };
  void voice(Bar &bar, const uint8_t *previous) const {
    const Chord &c = palette[bar.root];
    uint8_t notes[8], degrees[8];
    int count = 0;
    for (int midi = 49; midi <= 69; ++midi) {
      const int d = degree(midi);
      if (!c.has(d)) continue;
      notes[count] = midi;
      degrees[count++] = d;
    }
    int best = -100000;
    for (int i = 0; i < count; ++i) for (int j = i + 1; j < count; ++j) {
      if (notes[j] - notes[i] < 3) continue;
      for (int k = j + 1; k < count; ++k) {
        const int width = notes[k] - notes[i];
        if (width > 15 || width < 6 || notes[k] - notes[j] < 2) continue;
        const int kinds = flag(degrees[i]) | flag(degrees[j]) | flag(degrees[k]);
        const int score = 400 * bits(kinds) + 300 * bool(kinds & flag(c.core[1]))
            + 200 * bool(kinds & flag(c.color)) - 33 * abs(notes[j] - 60) - 16 * abs(width - 10)
            - 60 * (abs(notes[i] - previous[0]) + abs(notes[j] - previous[1]) + abs(notes[k] - previous[2]));
        if (score > best) {
          best = score;
          bar.keys[0] = notes[i]; bar.keys[1] = notes[j]; bar.keys[2] = notes[k];
        }
      }
    }
  }

  struct Head { int slots, late, leap; };
  Head call() {
    const int count = 3 + (n >= 8 && chance(bpm < 160 ? 75 : 35));
    int slots = 0, best = -10000;
    const int available = allSteps() >> 1;
    for (int trial = 0; trial < 8; ++trial) {
      const int start = chance(35);
      int mask = flag(start);
      const int later = available & ~(flag(start + 1) - 1);
      for (int i = 1; i < count; ++i) mask |= flag(chooseBit(later & ~mask));
      const int weak = mask & offbeats();
      int lengths = 0, quick = 0;
      for (int m = mask; m; m &= m - 1) {
        const int rest = m & (m - 1);
        const int gap = (rest ? first(rest) : n) - first(m);
        lengths |= flag(gap);
        quick += gap == 1;
      }
      const int score = pick(300) + 100 * ((quick > 0) + (bits(lengths) > 1) + bool(weak & lowSteps))
          + 200 * (weak && weak != mask) - 200 * (quick > 2) - 35 * last(lengths);
      if (score > best) { best = score; slots = mask; }
    }
    if (bpm >= 168 && count > 3) slots &= ~flag(last(slots & ~flag(last(slots))));
    else if (bpm < 124 && chance(42)) slots |= flag(chooseBit(available & ~slots));
    else if (last(slots) < n - 2 && chance(46)) slots <<= 1;
    if (minimal() || id == Deep || id == Down || id == Dnb) {
      const int rest = slots & (slots - 1);
      slots = flag(first(slots)) | flag(first(rest)) | flag(last(rest));
    } else if (driving() && bpm < 155 && slots != available && chance(64)) {
      slots |= flag(chooseBit(available & ~slots));
    }
    const int relaxed = (slots & (slots - 1)) & ~(slots >> 1);
    const int push = !driving() && !minimal() && relaxed && bpm <= 140 && chance(54) ? chooseBit(relaxed) : -1;
    constexpr int wide[] = {3,4,5,7,7}, tight[] = {1,2,2,3}, normal[] = {2,2,3,3,4,5,5,7};
    return {slots, push, driving() ? wide[pick(5)] : minimal() ? tight[pick(4)] : normal[pick(8)]};
  }

  struct Cell { uint8_t midi, span, accent, gate; bool late; };
  struct Motif {
    Bar bars[4];
    Cell lead[40];
    uint8_t bass[40], returns;
    int8_t lift;
    bool answer;
  } motifs[5], part;
  int bassAt(int d, int near) const {
    int best = 10000, pitch = 0;
    for (int m = tonic + scale->notes[d] - 24; m <= 51; m += 12) if (m >= 30) {
      const int distance = 100 * abs(m - near) + 34 * abs(m - bassCenter);
      if (distance < best) { best = distance; pitch = m; }
    }
    return pitch;
  }
  int bassBar(uint8_t *line, int b, int near, const Bar *bars) {
    const int odd = b % 2;
    int mask = 1;
    switch (id) {
      case House: case Trance: mask |= (meter->pulses >> 1) | flag(n - 1); break;
      case Deep:
        mask |= flag(first(meter->pulses & ~1) - 1) | flag(last(meter->pulses) - 1);
        if (odd) mask |= flag(n - 1);
        break;
      case Garage: mask |= flag(pickup) | flag(anchor) | (odd << (n - 1)); break;
      case Breaks: mask |= drums[b].kicks | flag(pickup); break;
      case Down: if (odd || chance(36)) mask |= flag(anchor); break;
      case Dnb: mask |= flag(odd ? pickup : anchor + 1 < n ? anchor + 1 : n - 1); break;
      case Synthwave: mask = allSteps(); break;
      case Techno:
        for (int i = 1; i < n; ++i) if ((b * n + i) % 3 != phase) mask |= flag(i);
        break;
      case Acid:
        mask |= lowSteps | chops;
        for (int i = 1; i < n; i += 2) if (chance(47)) mask |= flag(i);
        mask &= ~flag(odd ? anchor : pickup);
        break;
    }
    const bool walk = odd && chance(id == Down || id == Techno ? 18 : 44);
    if (walk) mask |= flag(n - 1);
    const Chord &c = palette[bars[b].root];
    const int root = bassAt(c.core[0], near);
    for (; mask; mask &= mask - 1) {
      const int i = first(mask);
      near = root;
      if (i && walk && i == n - 1) {
        const int target = bassAt(bars[(b + 1) % 4].root, root);
        int best = -10000;
        for (int d = 0; d < scale->size; ++d) {
          const int m = bassAt(d, target);
          const int value = pick(100) - 100 * abs(abs(m - target) - 2) - 30 * abs(m - root) - 200 * (m == root);
          if (value > best) { best = value; near = m; }
        }
      } else if (i && id == Synthwave) {
        if (i % 2) near += root <= 39 ? 12 : root >= 42 ? -12 : 0;
        else if (odd && i == anchor) near = bassAt(c.core[2], root);
      } else if (i && id == Acid) {
        const int role = lowSteps & flag(i) ? bassRole[i] : chops & flag(i) ? chopRole[i] : 0;
        near = bassAt(c.core[role], root);
        if (role == 1 && near <= 39) near += 12;
      } else if (i && chance(id == Garage || id == Breaks ? 53 : 21)) near = bassAt(c.core[1 + pick(2)], root);
      line[i] = near;
    }
    return near;
  }

  int contour;
  void phrase(Motif &m, int index, const Head &head) {
    m = {};
    m.answer = index == 1 || (index > 1 && pick(2));
    constexpr uint8_t start[] = {54,60,65};
    for (int b = 0; b < 4; ++b) {
      m.bars[b].root = changes[index == 2 || index == 4][(b + (index >= 3 ? 2 : 0)) % 4];
      voice(m.bars[b], b ? m.bars[b - 1].keys : start);
    }
    constexpr int offset[] = {-4,-2,3,5};
    const int aim = center + (index ? offset[pick(4)] : 0);
    const int land = pick(3);
    int replies = flag(land);
    if (chance(minimal() ? 28 : id == Down || id == Dnb ? 50 : 84)) {
      const int earliest = (std::max)(land + 1, int(n) - 4);
      const int end = earliest + pick(n - earliest - 1);
      replies |= flag(end);
      if (driving() && end > land + 2) replies |= flag(land + 2);
    }
    int prev = aim, prevLow = bassCenter, motion = 0, lo = 100, hi = 0;
    for (int b = 0; b < 4; ++b) {
      const Bar &bar = m.bars[b];
      const Chord &c = palette[bar.root];
      prevLow = bassBar(m.bass + n * b, b, prevLow, m.bars);
      const bool reply = b % 2;
      int slots = reply ? replies : head.slots;
      int prior = 0;
      for (int i = 0; slots; ++i, slots &= slots - 1) {
        const int pos = first(slots), rest = slots & (slots - 1);
        const int span = (rest ? first(rest) : n - reply) - pos;
        const bool end = !rest && reply;
        const bool push = !reply && pos == head.late;
        const bool strong = !i || end || (pulse(pos) && !push);
        const int shape = (index < 2 ? contour : -contour) * (reply ? -1 : 1);
        const bool opening = !reply && i == 1;
        int best = -100000, pitch = 0;
        for (int midi = center - 11; midi <= center + 12; ++midi) {
          if (midi < 51 || midi > 83) continue;
          const int d = degree(midi);
          if (d == 255 || (strong && !c.has(d)) || (span > 1 && bar.crowded(midi))) continue;
          const int delta = midi - prev, gap = abs(delta);
          int score = pick(500) - 34 * abs(aim - midi) + 180 * c.has(d);
          if (opening) score -= 210 * abs(gap - head.leap);
          else if (gap > 4) score -= (gap - 4) * 170;
          if (!b && !i && palette[m.bars[2].root].has(d)) score += 350;
          if (i || b) {
            if (!opening && gap && gap <= 3) score += 260;
            if (motion * delta < 0) score += abs(motion) > 3 ? 250 : 50;
            if (shape * delta > 0) score += 200;
            if (i >= 2 && midi == prior) score -= 165;
            if (gap == 1 && !c.has(d)) score -= 100;
          }
          if (!gap) score -= i == 1 ? 500 : 150;
          if (end && b == 3 && palette[m.bars[0].root].has(d)) score += 300;
          if (score > best) { best = score; pitch = midi; }
        }
        if (!pitch) pitch = bar.keys[1];
        if (!b && index == 1 && i < 2) pitch = motifs[0].lead[pos].midi;
        if (b == 2 && i < 2) {
          const int quote = m.lead[pos].midi;
          if (c.has(degree(quote)) && (span == 1 || !bar.crowded(quote)) && abs(quote - prev) <= 7) pitch = quote;
        }
        const int velocity = (end ? 83 : !i ? 100 : strong ? 90 : 72) * (93 + pick(14)) / 100;
        m.lead[b * n + pos] = {uint8_t(pitch), uint8_t(span), uint8_t(velocity),
            uint8_t(end ? 103 : span > 1 ? 78 + pick(25) : 77 + pick(30)), push};
        if (pitch < lo) lo = pitch;
        if (pitch > hi) hi = pitch;
        prior = prev; motion = pitch - prev; prev = pitch;
      }
    }
    m.lift = hi <= 70 ? 12 : lo >= 66 ? -12 : 0;
    for (int j = 0; m.lift && j < n * 4; ++j)
      if (m.lead[j].span > 1 && m.bars[j / n].crowded(m.lead[j].midi + m.lift)) m.lift = 0;
  }

  int quality(const Motif &m) {
    int lo = 100, hi = 0, count = 0;
    uint8_t line[20];
    for (const auto &cell : m.lead) if (cell.midi) {
      line[count++] = cell.midi;
      if (cell.midi < lo) lo = cell.midi;
      if (cell.midi > hi) hi = cell.midi;
    }
    int score = pick(300);
    if (hi - lo > 12) score -= (hi - lo - 12) * 100;
    if (hi - lo < 5) score -= (5 - hi + lo) * 100;
    for (int i = 0; i < count; ++i) {
      const int prev = line[(count + i - 1) % count], prior = line[(count + i - 2) % count];
      const int delta = line[i] - prev, before = prev - prior;
      if (abs(delta) > 7) score -= (abs(delta) - 7) * 200;
      if (abs(before) >= 5 && abs(delta) <= 3 && before * delta < 0) score += 100;
      if (!delta) score -= before ? 55 : 400;
      if (line[i] == prior && prev == line[(count + i - 3) % count]) score -= 200;
    }
    const int leap = abs(line[0] - line[count - 1]);
    return score - (leap > 4 ? 65 * (leap - 4) : 0);
  }

  // Rephrase answers on a working copy. Preserve the original call and
  // give the bass its rhythm on alternate passes.
  void improvise(int b) {
    const auto &bar = part.bars[b];
    const auto &chord = palette[bar.root];
    Cell *reply = part.lead + b * n;
    int prev = 0, aim = 0;
    for (int i = -n; i < 0; ++i) if (reply[i].midi) {
      prev = reply[i].midi;
      if (!aim) aim = prev;
    }
    std::fill_n(reply, n, Cell{});
    const int start = pick(3), end = n - 2 - pick(2);
    int slots = flag(start) | flag(end);
    if (end - start >= 4 && chance(54)) slots |= flag(start + 2);
    for (; slots; slots &= slots - 1) {
      const int i = first(slots), rest = slots & (slots - 1);
      int best = -100000, pitch = 0;
      for (int midi = 54; midi <= 79; ++midi) {
        if (!chord.has(degree(midi)) || bar.crowded(midi)) continue;
        const int gap = abs(midi - prev);
        const int value = pick(400) - 38 * abs(aim - midi) - 320 * (gap == 0) - (gap > 4 ? 180 * (gap - 4) : 0);
        if (value > best) { best = value; pitch = midi; }
      }
      reply[i] = {uint8_t(pitch), uint8_t((rest ? first(rest) : n) - i),
                  uint8_t(i == start ? 95 : 76), uint8_t(rest ? 69 : 81), false};
      prev = pitch;
    }
  }
  void bassFeature(int b) {
    const Chord &chord = palette[part.bars[b].root];
    auto *line = part.bass + b * n;
    auto *call = part.lead + b * n;
    int prev = line[0], origin = call[0].midi;
    for (int i = 1; i < n; ++i) {
      line[i] = 0;
      if (!call[i].midi) continue;
      if (!origin) origin = call[i].midi;
      const int target = call[i].midi - origin;
      int best = -100000;
      for (int midi = 30; midi <= 51; ++midi) {
        if (!chord.has(degree(midi))) continue;
        const int gap = abs(midi - prev);
        const int value = pick(200) - 100 * abs(midi - prev - target)
            - (gap > 6 ? (gap - 6) * 100 : 0) - 300 * !gap;
        if (value > best) { best = value; line[i] = midi; }
      }
      prev = line[i]; origin = call[i].midi;
    }
  }

  uint8_t order[9], index, breakAt, energy, variation;
  bool opening, stripped, trade, sparse, feature, finale;
  void arrange(bool initial) {
    opening = initial;
    sectionCount = index = 0;
    auto add = [&](int motif) { order[sectionCount++] = motif; };
    add(initial ? 0 : 1);
    if (fourOnFloor()) add(order[0]);
    if (initial) add(1);
    add(0);
    const bool refrain = id == Breaks || id == Dnb || id == Synthwave;
    int rest = (flag(motifCount) - 1) & ~3;
    while (rest) {
      if (refrain && bits(rest) == 1 && sectionCount >= 3) add(0);
      const int choice = chooseBit(rest);
      add(choice);
      if (choice == 2) breakAt = sectionCount - 1;
      rest &= ~flag(choice);
    }
    if (!initial && chance(55)) add(order[sectionCount - 1]);
    if (!initial && chance(40)) add(1 + pick(motifCount - 1));
    add(0);
    if (!initial) breakAt = 2 + pick(sectionCount - 3);
    stripped = initial || chance(45);
  }

  void prepare(uint32_t remaining) {
    if (clock && ++index == sectionCount) arrange(false);
    finale = remaining <= uint32_t(4 * n);
    const bool end = index == sectionCount - 1 || finale;
    Motif &source = motifs[finale ? 0 : order[index]];
    part = source;
    variation = source.returns++ % 4;
    energy = finale ? 2 : !index ? 1 : end ? 3 : index == breakAt ? !stripped : index == 2 && opening ? 3 : 2;
    if (!finale && variation && part.lift && chance(45))
      for (auto &cell : part.lead) if (cell.midi) cell.midi += part.lift;
    trade = !finale && variation && chance(55);
    sparse = opening ? fourOnFloor() && !index : !end && energy < 3 && chance(minimal() || id == Down ? 67 : 33);
    feature = !opening && !end && index == 0 && variation % 2;
    if (feature) { bassFeature(0); bassFeature(2); }
    if (!opening && !end && (!index || chance(42))) { improvise(1); improvise(3); }
  }

  // A two-bar comping figure. On later passes the arpeggio can invert
  // or add the intervening sixteenth without changing the chord.
  enum Strike { Rest, Block, Pair, Roll, Arp };
  struct Comp { Strike type; float length, level; int finger; } backing[2][10];
  void accompaniment() {
    const int start = pick(2) * 2;
    for (int b = 0; b < 2; ++b) {
      int finger = start;
      for (int i = 0; i < n; ++i) {
        const bool up = upbeat(i), chop = chops & flag(i);
        Comp &c = backing[b][i];
        c = {};
        switch (id) {
          case House:
            if (up && (i == first(meter->pulses & ~1) - 1 || chance(79))) c = {Block, .82f, .029f, 0};
            break;
          case Deep:
            if (i == 1 || i == middle + b || (up && chop)) c = {Block, up ? 2.3f : 1.1f, .024f, 0};
            break;
          case Garage:
            if (chop || (up && chance(68))) c = {Pair, .54f, .032f, 0};
            break;
          case Techno:
            if ((i + b * n) % 3 == direction || chop) c = {Arp, .63f, .041f, chop ? chopRole[i] : start};
            break;
          case Breaks:
            if (i == !b || (up && chop)) c = {Block, .92f, .032f, 0};
            break;
          case Down:
            if (!i) c = {Roll, n * .89f, .022f, 0};
            if (b && i == n - 2) c = {Pair, 1.72f, .017f, 0};
            break;
          case Trance:
            c = {Arp, .8f, .034f, finger};
            finger = (finger + (chance(69) ? 1 : 2)) % 3;
            break;
          case Synthwave:
            if (!i) c = {Block, n * .91f, .021f, 0};
            else if (up && b && chop) c = {Pair, .95f, .017f, 0};
            break;
          case Dnb:
            if (i == b) c = {Block, n * .72f, .023f, 0};
            if (i == n - 2 && b) c = {Pair, 1.26f, .02f, 0};
            break;
          case Acid:
            if (up && (i == n - 1 || chance(32))) c = {Pair, .69f, .024f, 0};
            break;
        }
      }
    }
  }

  void accompany(Step &e, float duration) {
    Comp c = backing[e.bar % 2][e.pos];
    const bool relaxed = e.chill && e.energy < 2;
    if (relaxed) {
      // Some chords enter on the upbeat. Other bars answer the roll
      // with a quiet dyad just before the chord changes.
      const int start = e.energy && (e.bar + variation + reverse) % 3 == 1;
      const bool reply = (e.bar + variation) % 2 && e.energy;
      if (e.pos == start) c = {Roll, (reply ? n - 2.3f : n * .88f) - start, .024f, 0};
      else if (reply && e.pos == n - 2) c = {Pair, 1.58f, .016f, 0};
      else return;
    }
    if (!c.type) return;
    const auto &keys = part.bars[e.bar].keys;
    const float strength = c.level * (e.energy == 3 ? 1.1f : e.energy == 0 ? .83f : 1);
    if (c.type == Arp) {
      const int i = reverse && variation == 2 ? 2 - c.finger : c.finger;
      e.keys[0] = {keys[i], 0, duration * c.length, strength, 1};
      if (id == Trance && e.energy >= 2 && bpm <= 187)
        e.keys[1] = {keys[(i + 1 + reverse) % 3], .5f, duration * .42f, strength * .82f, .9f};
      return;
    }
    const bool up = reverse != bool(e.pos % 2);
    const int start = c.type == Pair ? (e.bar + variation) % 2 : 0;
    const int count = c.type == Pair ? 2 : 3;
    const float roll = (std::min)(.26f, .092f * bpm / 30);
    const float spacing = c.type == Roll ? roll : id == House ? .004f * bpm / 30 : spread;
    const float lag = (4 + pick(8)) * .001f * bpm / 30 / duration
        + (!relaxed && id == Garage && (late & flag(e.pos)) ? .49f : 0);
    for (int i = 0; i < count; ++i) {
      const float delay = (up ? count - 1 - i : i) * spacing;
      e.keys[i] = {keys[start + i], lag + delay / duration, (std::min)(3.6f * bpm / 30, c.length - delay), strength, i == 1 ? .9f : 1};
    }
  }

  // A separate random stream keeps these short gestures independent of the
  // composition. The current motif and its singing notes are never rewritten.
  struct {
    uint32_t state, due;
    Flair favorite, last, kind;
    uint8_t line[3], voices, late;
    bool descending;
  } flair;

  static int chordPitch(const Bar &bar, int target, int previous = 0) {
    int best = 1000, pitch = 0;
    for (int key : bar.keys) for (int m = key; m <= 78; m += 12) {
      if (m < 62 || bar.crowded(m)) continue;
      const int cost = abs(m - target) + 5 * (previous == m);
      if (cost < best) { best = cost; pitch = m; }
    }
    return pitch;
  }

  void planFlair(int b, bool available) {
    auto &f = flair;
    f.kind = Flair::None;
    const uint32_t bar = clock / n;
    if (bar < f.due || !available || finale || !energy || (sparse && b < 2)) return;
    Flair choices[7];
    int size = 0;
    for (Flair kind : {Flair::Cascade, Flair::Duet, Flair::Answer, Flair::Walk, Flair::Break}) {
      if (kind == f.last || (kind == Flair::Break && chill) || (kind == Flair::Walk && b == 3)) continue;
      choices[size++] = kind;
      if (kind == f.favorite) {
        choices[size++] = kind;
        choices[size++] = kind;
      }
    }
    f.kind = f.last = choices[draw(f.state, size)];
    f.due = bar + (chill ? 5 + draw(f.state, 5) : 3 + draw(f.state, 4));
    f.descending = draw(f.state, 2);
    f.voices = 0;
    const auto &harmony = part.bars[b];
    if (f.kind == Flair::Cascade) {
      for (int i = 0; i < 3; ++i) f.line[i] = harmony.keys[f.descending ? 2 - i : i] + 12;
      if (chill || draw(f.state, 3) == 0) f.line[1] = 0;
    } else if (f.kind == Flair::Answer) {
      int hook[3], count = 0;
      for (const auto &note : motifs[0].lead) {
        if (note.midi) hook[count++] = note.midi;
        if (count == 3) break;
      }
      const bool skip = chill || draw(f.state, 3) == 0;
      const int anchor = 65 + draw(f.state, 10);
      int previous = 0;
      for (int i = 0; i < 3; ++i) {
        const int delta = hook[f.descending ? 2 - i : i] - hook[f.descending ? 2 : 0];
        f.line[i] = skip && i == 1 ? 0 : chordPitch(harmony, anchor + delta, previous);
        if (f.line[i]) previous = f.line[i];
      }
    } else if (f.kind == Flair::Walk) {
      // Work backwards in scale steps from the upcoming root. If the
      // approach hits the edge of the bass register, try the other side.
      const int root = part.bass[(b + 1) * n];
      const int count = chill || draw(f.state, 3) == 0 ? 2 : 3;
      const int direction = f.descending ? 1 : -1;
      for (int step : {direction, -direction}) {
        int i = 3;
        for (int m = root + step; m >= 30 && m <= 51 && i > 3 - count; m += step)
          if (degree(m) != 255) f.line[--i] = m;
        if (i == 3 - count) break;
      }
      if (count == 2) { f.line[0] = f.line[1]; f.line[1] = 0; }
    } else if (f.kind == Flair::Break) {
      f.line[2] = chordPitch(harmony, 62 + draw(f.state, 17));
    }
    // Delay one of the opening notes, never the final pickup.
    f.late = 3;
    if (!chill && bpm < 161 && f.kind != Flair::Duet && f.kind != Flair::Break && draw(f.state, 100) < 55)
      f.late = f.line[1] && draw(f.state, 100) < 55 ? 1 : 0;
  }

  void performFlair(Step &e, float duration) {
    auto &f = flair;
    e.flair = f.kind;
    if (f.kind == Flair::None) return;
    const auto &bar = part.bars[e.bar];
    if (f.kind == Flair::Duet) {
      if (!e.lead.midi || f.voices == 2) return;
      const int direction = f.descending ? -1 : 1;
      for (int gap : {3, 4, 5, 7, 8, 9}) for (int sign : {direction, -direction}) {
        const int pitch = e.lead.midi + gap * sign;
        if (pitch < 50 || pitch > 84 || bar.crowded(pitch) || !palette[bar.root].has(degree(pitch))) continue;
        const float delay = (std::min)(.97f, e.lead.delay + .015f * bpm / 30 / duration);
        e.counter = {uint8_t(pitch), delay, e.lead.length * .89f, e.lead.level * (chill ? .42f : .5f), e.lead.accent};
        ++f.voices;
        return;
      }
      return;
    }

    const int i = e.pos - (n - 3);
    const bool stop = f.kind == Flair::Break;
    const int left = (stop ? last(meter->pulses) : n - 3) - e.pos;
    // Shorten holds that would cross into a replacement part. The synth
    // still releases those notes smoothly, even on an uneven swung pair.
    auto clearAtBoundary = [&](Note &note) {
      if (left <= 0) note = {};
      else if (note.midi) {
        const float span = left + (left % 2 ? duration - 1 : 0);
        note.length = fminf(note.length, .85f * (span - note.delay * duration));
      }
    };
    if (stop || f.kind == Flair::Walk) {
      clearAtBoundary(e.bass);
      if (left <= 0) e.slide = e.repeat = false;
      for (auto &key : e.keys) clearAtBoundary(key);
    }
    if (stop || f.kind == Flair::Answer) {
      clearAtBoundary(e.lead);
      clearAtBoundary(e.grace);
    }
    if (f.kind == Flair::Cascade) for (auto &key : e.keys) key = {};
    if (left > 0) return;
    if (stop) {
      e.rest = true;
      e.kick = e.snare = e.hat = e.clap = e.accent = e.open = false;
      if (i != 2) return;
    }
    const auto pitch = f.line[i];
    if (!pitch) return;
    const float touch = chill ? .84f : 1;
    const float lag = i == f.late ? .4f : 0;
    const bool acrossGap = !i && !f.line[1];
    const float span = duration * (1 - lag);
    if (f.kind == Flair::Walk) {
      const float length = acrossGap ? 1.49f - lag * duration : span * .74f;
      e.bass = {pitch, .025f + lag, length, .084f * touch, .82f + .06f * i};
    } else if (f.kind == Flair::Cascade) {
      constexpr float accents[] = {.76f, 1, .70f};
      const float length = acrossGap ? 1.35f - lag * duration : span * (i == 2 ? .91f : .66f);
      e.counter = {pitch, .05f + lag, length, .024f * touch, accents[i]};
    } else {
      const float length = acrossGap ? 1.35f - lag * duration : span * (i == 2 ? .91f : .77f);
      e.counter = {pitch, .035f + lag, length, .032f * touch, i == 1 ? .72f : .96f};
    }
  }

 public:
  void start(uint8_t style, int registerCenter, int colorPercent, int vampPercent) {
    state = random(1, 0x7fffffffL);
    flair = {};
    flair.state = state ^ 0x9e3779b9u;
    id = style;
    n = stepsPerBar;
    clock = 0;
    groove();
    harmony(colorPercent, vampPercent);
    const auto &profile = profiles[id];
    const int registerDraw = pick(900);
    const int pace = 10 * (profile.lo + profile.hi - 2 * bpm) / (profile.hi - profile.lo);
    chill = registerDraw % 100 < profile.chill + std::clamp(pace, -10, 10);
    constexpr Flair favorites[] = {Flair::Duet, Flair::Answer, Flair::Break, Flair::Break, Flair::Duet,
      Flair::Cascade, Flair::Cascade, Flair::Walk, Flair::Answer, Flair::Walk};
    static_assert(sizeof favorites / sizeof *favorites == styleCount);
    flair.favorite = !chill && draw(flair.state, 2) ? favorites[id] : Flair(1 + draw(flair.state, chill ? 4 : 5));
    flair.due = 2 + draw(flair.state, 2);
    center = registerCenter + registerDraw / 100 - 3;
    leadOctave = (center - tonic + 6) / 12;
    bassCenter = (id == Deep || id == Garage || id == Dnb || id == House || id == Down ? 32 : 36) + pick(6);
    contour = pick(2) ? -1 : 1;
    motifCount = 3 + pick(3);
    const Head theme = call();
    int best = -100000;
    for (int attempt = 0; attempt < 4; ++attempt) {
      phrase(part, 0, theme);
      const int score = quality(part);
      if (score > best) { best = score; motifs[0] = part; }
    }
    phrase(motifs[1], 1, theme);
    for (int i = 2; i < motifCount; ++i) phrase(motifs[i], i, call());
    arrange(true);
    accompaniment();
  }

  Step next(uint32_t remainingSteps = UINT32_MAX, bool singing = false) {
    const int step = clock % (n * 4), pos = step % n, b = step / n;
    if (!step) prepare(remainingSteps);
    Step e{};
    e.pos = pos;
    e.bar = b;
    e.energy = finale && b >= 2 ? 3 - b : energy;
    e.middle = middle;
    e.chill = chill || !e.energy;
    if (chill && e.energy > 1) --e.energy;
    const bool relaxed = e.chill && e.energy < 2;
    e.answer = part.answer != (b % 2 && trade);
    e.pulse = pulse(pos);
    std::copy_n(palette[part.bars[b].root].core, 3, e.chord);
    for (const auto &cell : part.lead) if (cell.midi) e.degrees[e.count++] = degree(cell.midi);
    const bool introBar = intro && clock < n;
    e.intro = introBar;
    const bool offbeat = id == House || id == Trance || id == Deep;
    if (!introBar) {
      const auto &pattern = drums[b];
      const int bit = flag(pos);
      e.kick = (pattern.kicks & bit) && (e.energy || !pos);
      e.snare = (pattern.snares & bit) && e.energy;
      e.hat = (pattern.hats & bit) && e.energy;
      e.accent = (pattern.accents & bit) && e.energy;
      e.clap = id == Garage ? e.snare : e.accent && (offbeat || id == Acid);
      e.open = offbeat ? !e.pulse : b == 3 && pos == n - 1 && e.energy >= 2;
    }
    const float offset = pos % 2 ? -swing : swing;
    const float duration = 1 + offset;
    auto span = [&](int steps) { return steps + (steps % 2 ? offset : 0); };
    const float angle = (clock % (turnBars * n)) * (6.2831853f / (turnBars * n));
    e.motion = .42f + .12f * e.energy - .32f * cosf(angle);
    if (e.chill) e.motion *= .65f;
    const bool quote = feature && !(b % 2);
    const bool skip = offbeat && !pos && e.energy && !quote;
    if (relaxed && !quote && !introBar) {
      // Let the original pickup lead back to the next sustained root.
      const int begin = step - pos;
      int last = n;
      if (e.energy) for (int i = n - 1; i >= middle; --i) {
        if (part.bass[begin + i]) { last = i; break; }
      }
      if (!pos || pos == last) {
        const int steps = pos ? n - pos : last;
        e.bass = {part.bass[step], .009f * bpm / 30 / duration,
                  (std::min)(2.6f * bpm / 30, span(steps) * .88f), .089f, pos ? .73f : .94f};
      }
    } else if (part.bass[step] && !skip && ((!introBar && e.energy) || !pos)) {
      int steps = 1;
      while (pos + steps < n && !part.bass[step + steps]) ++steps;
      const bool rolling = minimal() || id == Synthwave;
      const bool chop = chops & flag(pos);
      const float length = quote ? .76f : rolling ? .70f : id == Dnb ? .98f : (pos ? .8f : 1) * gate;
      const float level = introBar ? .045f : quote ? .10f : offbeat ? .105f
          : id == Breaks || id == Synthwave ? .099f : .086f;
      const float touch = !pos || offbeat || quote || chop ? .94f : id == Acid ? .66f : .79f;
      e.bass = {part.bass[step], (3 + pick(9)) * .001f * bpm / 30 / duration,
                (std::min)(1.6f * bpm / 30, span(steps) * length), level, touch};
      e.slide = (id == Acid || id == Dnb) && pos && (late & flag(pos));
      e.repeat = id == Acid && e.energy >= 2 && chop && !quote && !e.slide;
    }
    accompany(e, duration);
    auto head = part.lead[step];
    if (relaxed && head.midi && !(b % 2)) {
      // Keep the first and last attacks of a call, then play the answer intact.
      int first = 0, last = n - 1;
      while (first < pos && !part.lead[b * n + first].midi) ++first;
      while (last > pos && !part.lead[b * n + last].midi) --last;
      if (pos == first && pos < last) head.span = last - first;
      else if (pos != last) head.midi = 0;
    }
    if (head.midi && !quote && (e.energy || b % 2) && !(sparse && b < 2)) {
      const float push = head.late ? .47f : 0;
      const int jitter = pick(7);
      const float lag = leadLag + (jitter - pick(7)) * .001f * bpm / 30;
      const float length = relaxed ? .97f : minimal() ? .37f : id == Garage || id == House || id == Breaks ? .62f : .97f;
      const float level = id == Acid ? .034f : id == Techno ? .027f : id == Down ? .04f : .035f;
      const float hold = (span(head.span) - push * duration) * head.gate * .01f * length;
      e.lead = {head.midi, push + (std::max)(0.0f, lag) / duration, (std::min)(1.66f * bpm / 30, hold),
                level * (1 - (std::max)(0, head.midi - 72) * .024f), head.accent * .01f};
      // A short step up into a sustained answer. Keep its original end
      // time so the ornament doesn't crowd the next note.
      if (!relaxed && grace && variation && b % 2 && e.lead.length > .42f * bpm / 30 && head.accent > 90) {
        const float turn = (std::min)(.079f * bpm / 30, duration * .27f);
        for (int m = head.midi - 1; m >= head.midi - 3 && m >= 50; --m) {
          if (degree(m) == 255) continue;
          e.grace = {uint8_t(m), e.lead.delay, turn * .88f, e.lead.level, .52f};
          e.lead.delay += turn / duration;
          e.lead.length -= turn;
          break;
        }
      }
    }
    if (!pos) planFlair(b, !singing && !quote);
    performFlair(e, duration);
    ++clock;
    return e;
  }
};
}  // namespace electronic
