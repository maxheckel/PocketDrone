#include <Arduino.h>
#if defined(ARDUINO_ARCH_ESP32)
#include "MiniAudio.h"
#else
#include <I2S.h>
#include <pico/rand.h>
#endif
#include <math.h>
#include <algorithm>
#include "PicoVoice.h"
#include "PicoSound.h"

using pocket_sound::rate;
using pocket_sound::Osc;
constexpr int framesPerBlock = 64;

#if defined(ARDUINO_ARCH_ESP32)
pocket_mini::Bluetooth audio;
constexpr int button = pocket_mini::buttonPin;
static_assert(rate == pocket_mini::Pcm::sourceRate && framesPerBlock == pocket_mini::Pcm::blockSize);
pocket_sound::Space *space = nullptr;
#else
I2S audio(OUTPUT);
constexpr int button = 15;
pocket_sound::Space room;
constexpr auto space = &room;
#endif
pocket_voice::Voice<rate> singer;
pocket_sound::Drums kit;
pocket_sound::BarEffects effects;

uint32_t hardwareSeed() {
#if defined(ARDUINO_ARCH_ESP32)
  return esp_random();
#else
  return get_rand_32();
#endif
}

uint32_t voiceSeed() {
#if defined(ARDUINO_ARCH_ESP32)
  // Replaying a song also reproduces the singer and lyric choices.
  return random(1, 0x7fffffffL);
#else
  return hardwareSeed();
#endif
}

// Each part rolls independently. Set to 100 for new spectra on every song.
constexpr int generatedVoicePercent = 50;
constexpr int maxDroneLayers = 4;
// Count whole frames so modulation stays on the music clock through pauses.
struct Swell {
  uint32_t frame, length;
  int sample(unsigned offset) {
    const unsigned index = frame * 1024 / length;
    if (++frame == length) frame = 0;
    return pocket_sound::waves[0][(index + offset) & 1023];
  }
};
Osc droneTones[maxDroneLayers];
uint8_t droneShadows[maxDroneLayers];
Swell droneSwells[maxDroneLayers], droneEnvelope, dronePulse;
int droneCount, droneOctave = -1, droneLevels[maxDroneLayers], droneTargets[maxDroneLayers];
Osc padA, padB;
int padOctave, padChance;
bool padActive;
uint32_t beat, beatRemaining = 0;
uint32_t framesPerBar, barFrame;
int swing;
uint32_t framesUntilSongChange;
uint32_t framesUntilLyric;
struct TimeSignature {
  uint8_t numerator, denominator;
  uint16_t pulses;
  int8_t firstSnare, secondSnare, secondaryKick;
};
// Each bit marks a pulse on the eighth-note grid, starting at the downbeat.
constexpr TimeSignature timeSignatures[] = {
  {3, 4, (1 << 0) | (1 << 2) | (1 << 4), 2, -1, -1},
  {4, 4, (1 << 0) | (1 << 2) | (1 << 4) | (1 << 6), 2, 6, -1},
  {5, 4, (1 << 0) | (1 << 2) | (1 << 4) | (1 << 6) | (1 << 8), 2, 8, 6},
  {6, 8, (1 << 0) | (1 << 3), 3, -1, -1},
  {7, 8, (1 << 0) | (1 << 2) | (1 << 4), 2, -1, 4}
};
const TimeSignature *meter;
uint8_t stepsPerBar;
int tonic, bpm;
struct Scale {
  uint8_t size;
  uint8_t notes[7];
  uint8_t support = 7;
};
constexpr Scale scales[] = {
  {5, {0, 2, 4, 7, 9}},         // Major pentatonic
  {5, {0, 3, 5, 7, 10}},        // Minor pentatonic
  {7, {0, 2, 4, 5, 7, 9, 11}},   // Major
  {7, {0, 2, 3, 5, 7, 8, 10}},   // Natural minor
  {7, {0, 2, 3, 5, 7, 9, 10}},   // Dorian
  {7, {0, 1, 3, 5, 7, 8, 10}},   // Phrygian
  {7, {0, 2, 4, 6, 7, 9, 11}},   // Lydian
  {7, {0, 2, 4, 5, 7, 9, 10}},   // Mixolydian
  {7, {0, 2, 3, 5, 7, 8, 11}},   // Harmonic minor
  {7, {0, 2, 3, 5, 7, 9, 11}},   // Melodic minor
  {6, {0, 3, 5, 6, 7, 10}},      // Minor blues
  {5, {0, 2, 3, 7, 8}},         // Hirajoshi
  {5, {0, 1, 5, 7, 10}},        // In Sen
  {5, {0, 1, 5, 6, 10}, 5},     // Iwato
  {6, {0, 2, 4, 6, 8, 10}, 8},  // Whole tone
  {7, {0, 2, 3, 6, 7, 8, 11}},  // Hungarian minor
  {7, {0, 1, 4, 5, 7, 8, 11}}   // Double harmonic
};
const Scale *scale;
constexpr int maxMotifs = 5;
constexpr int maxMotifBars = 4;
constexpr int maxStepsPerBar = 10;
constexpr int maxMotifSteps = maxStepsPerBar * maxMotifBars;
constexpr int maxHookNotes = 4;
constexpr int maxLeadNotes = maxHookNotes * maxMotifBars;
constexpr int maxSections = 2 * maxMotifs + 1;

struct PhraseNote {
  uint8_t degree;
  uint8_t spacing;  // Zero means a rest.
};

struct DrumBar {
  uint16_t kicks, snares, hats;
  void randomize(int drumDensity);
};

struct Groove {
  DrumBar drums[2];
  // Chord roles 0, 1 and 2 mean root, third and fifth. -1 leaves a rest.
  int8_t bass[maxStepsPerBar], chops[maxStepsPerBar];
  uint16_t lateChops;
  uint8_t tail, turnaround, bellCycle, bellOffset, turnBars, direction, reply;
  uint32_t clock;
  void randomize();
};
Groove groove;

struct Bar {
  uint8_t root, third, fifth;
  void harmonize(uint8_t degree);
  uint8_t tone(int role) const { return role == 0 ? root : role == 1 ? third : fifth; }
  bool contains(int d) const { return d == root || d == third || d == fifth; }
  Bar companion() const;
  uint8_t walkInto(int previous, int target, bool passing) const;
};

struct Hook {
  uint8_t count, step[maxHookNotes], degree[maxHookNotes];
  void chooseRhythm();
  void chooseNotes(const Bar &chord, const Bar &other);
};

struct Motif {
  uint8_t length, shape, replyStep, returns;
  int8_t lateStep;
  PhraseNote lead[maxMotifSteps], bass[maxMotifSteps];
  Bar measures[maxMotifBars];
  void randomize(int start, const Hook &rhythm);
};

struct Section {
  uint8_t motif, octave, fillDegree, energy, bassTurn;
  int8_t fillStep, answerShift, bassShift;
  bool trade;
  int leadDegree(int step) const;
};

Motif motifs[maxMotifs];
Section sections[maxSections];
uint8_t motifCount, sectionCount, sectionIndex, sectionStep;
int leadOctave = -1;
bool highBass;

// The generator avoids repeating these choices across song boundaries.
// They are as much a part of the next song's input as its random seed.
struct SongChoices {
  int8_t scale = -1, meter = -1, leadOctave = -1, droneOctave = -1;
  int8_t theme = -1, drone = -1, bass = -1, leadStyle = -1, bassStyle = -1;
};
SongChoices lastSong;

float hz(int midi) { return 440 * exp2f((midi - 69) / 12.0f); }

struct MelodyVoice {
  Osc osc;
  int rootNote;
  uint16_t peak, midpoint, level = 256;
  uint32_t duration, remaining, attackLength, attack, sweep;
  uint8_t edge, depth, sustain = 0, support, cutoffStart, cutoffEnd;
  int gate, tone;

  void reset(int root, uint8_t shape);
  void articulate(int style, bool low);
  void playNote(int degree, int octave, uint32_t samples, uint16_t notePeak = 256, uint32_t wait = 0);
  int sample(bool mellow = false);
};
MelodyVoice lead, bass;

void Bar::harmonize(uint8_t degree) {
  root = degree;
  const int rootNote = scale->notes[degree];
  auto closest = [rootNote](int target, int avoid) {
    int best = 24;
    uint8_t selected = 0;
    for (uint8_t i = 0; i < scale->size; ++i) {
      const int interval = (scale->notes[i] + 12 - rootNote) % 12;
      const int distance = abs(2 * interval - target);
      if (abs(interval - avoid) >= 2 && distance < best) {
        selected = i;
        best = distance;
      }
    }
    return selected;
  };
  // Half-semitone units give major and minor thirds equal weight.
  third = closest(7, -12);
  fifth = closest(14, (scale->notes[third] + 12 - rootNote) % 12);
}

void DrumBar::randomize(int drumDensity) {
  kicks = snares = hats = 0;
  for (int step = 0; step < stepsPerBar; ++step) {
    const uint16_t bit = 1u << step;
    const bool pulse = meter->pulses & bit;
    if (step == 0 || step == meter->secondaryKick || random(100) < (pulse ? drumDensity : drumDensity / 3)) kicks |= bit;
    if (step == meter->firstSnare ||
        (step == meter->secondSnare ? random(100) < 82 : !pulse && random(100) < drumDensity / 4)) snares |= bit;
    if (random(100) < (pulse ? drumDensity + 32 : drumDensity)) hats |= bit;
  }
}

void Groove::randomize() {
  clock = lateChops = 0;
  std::fill_n(bass, maxStepsPerBar, -1);
  std::fill_n(chops, maxStepsPerBar, -1);
  // Pick a set bit uniformly. All five meters have an early offbeat.
  auto selectStep = [](uint16_t mask) {
    int slots[maxStepsPerBar], count = 0;
    for (int i = 0; i < stepsPerBar; ++i) {
      if (mask & (1u << i)) slots[count++] = i;
    }
    return slots[random(count)];
  };
  const uint16_t all = (1u << stepsPerBar) - 1;
  const uint16_t offbeats = all & ~meter->pulses;
  const int pickup = selectStep(offbeats & (all >> 2));
  tail = stepsPerBar - 2 + random(2);
  bass[0] = 0;
  bass[pickup] = random(2) * 2;
  bass[tail] = random(1, 3);
  if (bpm < 175 && random(100) < 70) {
    const int extra = selectStep(meter->pulses & ~1u);
    if (bass[extra] < 0) bass[extra] = 2;
  }
  turnaround = (bass[tail] + random(1, 3)) % 3;
  int density = random(24, 55);
  if (bpm >= 168) density = density * 3 / 4;
  for (auto &part : drums) {
    part.randomize(density);
    part.kicks |= 1u << pickup;
    part.hats |= 1u << pickup;
    part.snares &= ~(1u << pickup);
  }
  if (drums[0].kicks & (1u << tail)) drums[1].kicks &= ~(1u << tail);
  else drums[1].kicks |= 1u << tail;

  uint16_t early = offbeats & ~(1u << pickup);
  uint16_t late = all & ~(1u << tail);
  for (int i = 0; early && i < 2; ++i) {
    const int pos = selectStep(early);
    chops[pos] = random(3);
    early &= ~(1u << pos);
    late &= ~(1u << pos);
  }
  for (int i = 0; late && i < (bpm > 170 ? 1 : 2); ++i) {
    const int pos = selectStep(late);
    chops[pos] = random(3);
    lateChops |= 1u << pos;
    late &= ~(1u << pos);
  }
  bellCycle = stepsPerBar % 3 == 0 ? 5 : stepsPerBar % 5 == 0 ? 3 : random(2) ? 3 : 5;
  bellOffset = random(bellCycle);
  turnBars = random(2, 5);
  direction = random(1, 3);  // Adding two modulo three turns backwards.
  reply = random(3);
}

// Pick a playable rhythm with both strong beats and syncopation, keeping
// the final eighth free. No search or allocation in the audio loop.
void Hook::chooseRhythm() {
  count = 3 + (stepsPerBar >= 8 && random(100) < (bpm < 160 ? 75 : 35));
  int best = -10000;
  for (int attempt = 0; attempt < 8; ++attempt) {
    uint8_t proposal[maxHookNotes] = {uint8_t(random(100) < 35)};
    uint8_t slots[maxStepsPerBar];
    int freeCount = 0;
    for (int s = proposal[0] + 1; s < stepsPerBar - 1; ++s) slots[freeCount++] = s;
    for (int i = 1; i < count; ++i) {
      const int pick = random(freeCount);
      proposal[i] = slots[pick];
      slots[pick] = slots[--freeCount];
    }
    std::sort(proposal + 1, proposal + count);
    int shortGaps = 0, longest = 0, weak = 0;
    bool pickup = false, varied = false;
    for (int i = 0; i < count; ++i) {
      const int pos = proposal[i];
      const int gap = (i + 1 < count ? proposal[i + 1] : stepsPerBar) - pos;
      shortGaps += gap == 1;
      if (gap > longest) longest = gap;
      varied |= gap != proposal[1] - proposal[0];
      if (!(meter->pulses & (1u << pos))) {
        ++weak;
        pickup |= groove.bass[pos] >= 0;
      }
    }
    const int score = random(300) + 100 * ((shortGaps > 0) + varied + pickup)
        + 200 * (weak > 0 && weak < count) - 200 * (shortGaps > 2) - 35 * longest;
    if (score > best) {
      best = score;
      std::copy_n(proposal, count, step);
    }
  }
}

// A shared tone can keep ringing while the chord under it changes.
Bar Bar::companion() const {
  Bar best{};
  int high = -1;
  for (int i = 0; i < scale->size; ++i) {
    if (i == root) continue;
    Bar next;
    next.harmonize(i);
    int shared = 0;
    for (int j = 0; j < 3; ++j) shared += next.contains(tone(j));
    const int gap = abs(scale->notes[i] - scale->notes[root]);
    const bool consonant = gap >= 3 && gap <= 9 && gap != 6;
    const int score = random(400) + 160 * (shared + consonant) + 100 * (i == 0);
    if (score > high) {
      high = score;
      best = next;
    }
  }
  return best;
}

// Prefer a step into the next bass root. On a short upbeat we can also
// walk through the scale, keeping longer and brass-accented notes in the chord.
uint8_t Bar::walkInto(int previous, int target, bool passing) const {
  uint8_t result = root;
  int best = 100;
  const int choices = passing && abs(target - previous) > 1 ? 4 : 3;
  for (int i = 0; i < choices; ++i) {
    const int d = i < 3 ? tone(i) : target + (previous > target ? 1 : -1);
    const int gap = abs(scale->notes[d] - scale->notes[target]);
    const int cost = 3 * abs(gap - 2) + abs(scale->notes[d] - scale->notes[previous])
        + 5 * (d == previous) + 2 * !contains(d);
    if (cost < best) {
      best = cost;
      result = d;
    }
  }
  return result;
}

void Hook::chooseNotes(const Bar &chord, const Bar &other) {
  uint8_t anchors[3];
  int common = 0;
  for (int i = 0; i < 3; ++i) {
    if (other.contains(chord.tone(i))) anchors[common++] = chord.tone(i);
  }
  int best = -10000;
  for (int attempt = 0; attempt < 12; ++attempt) {
    uint8_t proposal[maxHookNotes];
    proposal[0] = common ? anchors[random(common)] : chord.tone(random(3));
    int score = random(500), previousJump = 0;
    unsigned distinct = 0;
    bool bends = false;
    for (int i = 0; i < count; ++i) {
      if (i) {
        const int previous = proposal[i - 1];
        const bool move = i == 1 || previous == proposal[i - 2];
        proposal[i] = move ? (previous + random(1, scale->size)) % scale->size : random(scale->size);
        const int jump = scale->notes[proposal[i]] - scale->notes[previous];
        if (jump && abs(jump) <= 3) score += 100;
        if (abs(jump) > 5) score -= 200 * (abs(jump) - 5);
        bends |= jump * previousJump < 0;
        previousJump = jump;
      }
      distinct |= 1u << proposal[i];
      if ((meter->pulses & (1u << step[i])) && chord.contains(proposal[i])) score += 100;
    }
    score += 150 * chord.contains(proposal[count - 1]) + 200 * (bends + (__builtin_popcount(distinct) >= 3));
    if (score > best) {
      best = score;
      std::copy_n(proposal, count, degree);
    }
  }
}

void Motif::randomize(int start, const Hook &rhythm) {
  *this = {};
  const int bars = (bpm >= 152 ? 3 : 2) + (random(100) < 42);
  length = bars * stepsPerBar;
  const int change = 1 + (bars > 2 && (bpm >= 168 || random(100) < 45));
  replyStep = change * stepsPerBar - 1;
  measures[0].harmonize(start);
  const Bar other = measures[0].companion();
  for (int i = 1; i < bars; ++i) measures[i] = i < change ? measures[0] : other;
  if (bars > change + 1 && random(100) < 60) measures[bars - 1] = measures[0];

  Hook call = rhythm;
  call.chooseNotes(measures[0], other);
  for (int bar = 0; bar < bars; ++bar) {
    const bool last = bar == bars - 1;
    const Bar &chord = measures[bar];
    const int offset = bar * stepsPerBar;
    Hook phrase = call;
    if (last) {
      // Recall the opening interval but land on the new chord.
      const int end = phrase.count - 1;
      const int from = call.degree[end - 1];
      int best = 10000;
      for (int i = 0; i < 3; ++i) {
        const int d = chord.tone(i);
        if (d == from) continue;
        const int gap = abs(scale->notes[d] - scale->notes[from]);
        const int cost = 100 * abs(gap - 2) + 300 * (d == call.degree[end]) + random(300);
        if (cost < best) {
          best = cost;
          phrase.degree[end] = d;
        }
      }
      phrase.step[end] = stepsPerBar - 2 - (phrase.step[end - 1] < stepsPerBar - 3 && random(2));
    } else if (bar) {
      phrase.chooseRhythm();
      if (bar == change) {
        --phrase.count;
        for (int i = 0; i < phrase.count; ++i) phrase.step[i] = phrase.step[i + 1];
      }
      phrase.chooseNotes(chord, measures[bars - 1]);
    }
    for (int i = 0; i < phrase.count; ++i) {
      const int pos = phrase.step[i];
      const int end = i + 1 < phrase.count ? phrase.step[i + 1] : stepsPerBar - 1;
      lead[offset + pos] = {phrase.degree[i], uint8_t(end - pos)};
    }

    int previous = -1;
    for (int pos = 0; pos < stepsPerBar; ++pos) {
      if (groove.bass[pos] < 0) continue;
      uint8_t d = chord.tone(groove.bass[pos]);
      if (pos == groove.tail && !last && measures[bar + 1].root != chord.root) {
        d = chord.walkInto(previous, measures[bar + 1].root, pos == stepsPerBar - 1);
      }
      int end = pos + 1;
      while (end < stepsPerBar && groove.bass[end] < 0) ++end;
      bass[offset + pos] = {d, uint8_t(end - pos)};
      previous = d;
    }
  }

  // Copy the same sixteenth-note displacement into the call and reply.
  // At high tempos only delay a note if there is room before the next one.
  lateStep = -1;
  for (int i = 1; i < call.count; ++i) {
    const int pos = call.step[i];
    const bool busy = groove.bass[pos] >= 0 || (groove.drums[0].snares & (1u << pos));
    const int ending = lead[length - stepsPerBar + pos].spacing;
    if (busy && (bpm < 144 || (lead[pos].spacing > 1 && ending != 1))) {
      lateStep = pos;
      break;
    }
  }
}

int Section::leadDegree(int step) const {
  const Motif &riff = motifs[motif];
  int degree = riff.lead[step].degree;
  if (step <= riff.replyStep || step >= riff.length - 3) return degree;
  degree = abs(degree + answerShift);
  return degree < scale->size ? degree : 2 * (scale->size - 1) - degree;
}

void arrangeSong() {
  uint8_t order[maxSections] = {0};
  uint8_t remaining[] = {1, 2, 3, 4};
  sectionCount = 1;
  int left = motifCount - 1;
  while (left > 0) {
    const int pick = random(left);
    const int motif = remaining[pick];
    remaining[pick] = remaining[--left];
    order[sectionCount++] = motif;
    if (random(100) < 35) order[sectionCount++] = motif;
  }
  const int reprise = random(2, sectionCount);
  for (int i = sectionCount; i > reprise; --i) order[i] = order[i - 1];
  order[reprise] = 0;
  ++sectionCount;
  order[sectionCount++] = 0;

  // Climb or descend to the reprise one octave per phrase, then return home.
  const int direction = leadOctave == 0 || (leadOctave < 3 && random(2)) ? 1 : -1;
  const int destination = leadOctave + 2 * direction;
  const int reach = destination >= 0 && destination <= 3 && random(100) < 58 ? 2 : 1;
  const int depart = random(1, reprise - reach + 2);
  const int home = random(reprise + reach, sectionCount);
  const bool answerBass = random(100) < 70;
  for (int i = 0; i < sectionCount; ++i) {
    const int motif = order[i];
    const int travel = max(0, min(reach, min(i - depart + 1, home - i)));
    const int octave = leadOctave + direction * travel;
    const bool lift = travel && answerBass ? !highBass : highBass;
    const int8_t bassShift = int(lift && octave > 0) - int(highBass);
    const auto &next = motifs[order[(i + 1) % sectionCount]];
    const uint8_t pickup = next.lead[next.lead[0].spacing ? 0 : 1].degree;
    const int fill = random(100) < 55 ? motifs[motif].length - 1 : -1;
    const bool trade = i && motif && (i == reprise - 1 || motif == order[i - 1]);
    // Each motif's answer steps away and back over four statements.
    constexpr int distances[] = {0, 1, 2, 1};
    const int distance = distances[motifs[motif].returns++ % 4];
    const int8_t shift = groove.direction == 1 ? distance : -distance;
    const bool peak = i == reprise - 1 || i == sectionCount - 1;
    const uint8_t energy = i == reprise ? 0 : !i ? 1 : peak ? 3 : 2;
    // Leave the shared motif intact. Its last bass note depends on the
    // next chord in this particular pass through the song.
    const Motif &riff = motifs[motif];
    const int last = riff.length - stepsPerBar;
    const Bar &chord = riff.measures[last / stepsPerBar];
    const int target = next.measures[0].root;
    uint8_t turn = chord.tone(groove.turnaround);
    if (target != chord.root) {
      int prior = last + groove.tail - 1;
      while (prior > last && !riff.bass[prior].spacing) --prior;
      turn = chord.walkInto(riff.bass[prior].degree, target, groove.tail == stepsPerBar - 1 && !peak);
    }
    sections[i] = {uint8_t(motif), uint8_t(octave), pickup, energy, turn, int8_t(fill), shift, bassShift, trade};
  }
}

// Uniformly skip the previous choice without retrying.
int chooseOther(int count, int previous) {
  if (previous < 0) return random(count);
  const int index = random(count - 1);
  return index + (index >= previous);
}

void randomizeSong() {
  const int theme = pocket_sound::chooseTone(false, lastSong.theme, droneTones[0].shape);
  const int answer = pocket_sound::chooseTone(false, theme, droneTones[0].shape);
  groove.randomize();
  motifCount = random(3, 6);
  uint8_t starts[] = {1, 2, 3, 4, 5, 6};
  int startsLeft = scale->size - 1;
  Hook rhythm{};
  rhythm.chooseRhythm();
  motifs[0].randomize(0, rhythm);
  motifs[0].shape = theme;
  for (int i = 1; i < motifCount; ++i) {
    const int pick = random(startsLeft);
    Hook beats = rhythm;
    if (i > 1 && random(100) >= 35) beats.chooseRhythm();
    motifs[i].randomize(starts[pick], beats);
    motifs[i].shape = i == 1 || random(100) < 40 ? answer : theme;
    starts[pick] = starts[--startsLeft];
  }
  // Favor the two middle registers without repeating the last opening.
  uint8_t octaves[6];
  int count = 0;
  for (int octave : {0, 1, 1, 2, 2, 3}) {
    if (octave != lastSong.leadOctave) octaves[count++] = octave;
  }
  leadOctave = octaves[random(count)];
  highBass = leadOctave > 0 && random(2);
  sectionStep = sectionIndex = 0;
  arrangeSong();
}

void MelodyVoice::reset(int root, uint8_t shape) {
  rootNote = root;
  osc.shape = shape;
#if defined(ARDUINO_ARCH_ESP32)
  osc.phase = 0;
#endif
  remaining = sweep = 0;
  tone = 0;
}

void MelodyVoice::articulate(int style, bool low) {
  using namespace pocket_sound;
  // Times in milliseconds, levels and one-pole filter coefficients in 256ths.
  struct Shape {
    uint8_t attackMin, attackMax, sweepMin, sweepMax, mixMin, mixMax;
    uint8_t sustainMin, sustainMax, start, end;
    uint16_t level;
  };
  constexpr Shape shapes[] = {
    { 2,  6,  23,  62, 128, 217,  38,  76, 210,  38, 292},  // snap
    { 8, 21,  70, 137,  28,  86, 182, 220, 185, 142, 188},  // sustained reed
    {42, 95, 105, 232, 145, 221, 147, 193,  34, 168, 225},  // swell
    { 3, 11,  14,  34,  64, 139,  81, 114, 234,  95, 248}   // ringing overtone
  };
  static_assert(sizeof(shapes) / sizeof(shapes[0]) == styleCount);
  const auto &s = shapes[style];
  const int ms = low && style == Bloom ? random(18, 41) : random(s.attackMin, s.attackMax + 1);
  attackLength = ms * rate / 1000;
  sweep = random(s.sweepMin, s.sweepMax + 1) * rate / 1000;
  depth = random(s.mixMin, s.mixMax + 1);
  sustain = random(s.sustainMin, s.sustainMax + 1);
  cutoffStart = s.start;
  cutoffEnd = s.end;
  level = s.level;
  gate = style == Snap ? random(low ? 7 : 6, 11) : random(low ? 11 : 12, low ? 16 : 17);
}

void MelodyVoice::playNote(int degree, int octave, uint32_t samples, uint16_t notePeak, uint32_t wait) {
  const int note = rootNote + 12 * octave + scale->notes[degree];
  osc.tune(hz(note));
  support = max(0, 36 - note);
  attack = min(attackLength, max(uint32_t(1), samples / 3));
  peak = notePeak * level / 256;
  midpoint = peak * sustain / 256;
  duration = samples;
  remaining = samples + wait;
  tone = 0;
}

int MelodyVoice::sample(bool mellow) {
  if (!remaining) return 0;
  if (remaining > duration) {
    --remaining;
    return 0;
  }
  const uint32_t age = duration - remaining;
  const int decay = int(remaining * 256 / duration);
  int gain = peak;
  if (age < attack) gain = age * peak / attack;
  else if (sustain) {
    const uint32_t half = duration / 2;
    gain = age < half ? peak - (peak - midpoint) * (age - attack) / (half - attack)
                      : midpoint * remaining / (duration - half);
  }
  --remaining;
  int value = osc.sample();
  if (age < sweep) {
    const int mix = int(depth * (sweep - age) / sweep);
    const int transient = pocket_sound::waves[edge][osc.phase >> 22];
    value += (transient - value) * mix / 256;
  }
  if (support) {
    // Reinforce very low bass with two quiet octaves in quadrature.
    const auto &sine = pocket_sound::waves[pocket_sound::Sine];
    const int second = sine[((osc.phase >> 21) + 256) & 1023];
    const int fourth = sine[((osc.phase >> 20) + 256) & 1023];
    value += (4 * second + 3 * fourth) * support / 256;
  }
  if (mellow) {
    const int color = cutoffEnd + (cutoffStart - cutoffEnd) * max(0, decay - 128) / 128;
    tone += (value - tone) * color / 256;
    value = tone;
  }
  value = value * gain / 256;
  return sustain ? value : value * decay / 256 * (128 + decay / 2) / 256;
}

// Keep common tones and move the other layers to the nearest free chord notes.
void tuneDrone(int root, int third, int fifth) {
  const int chord[] = {root, third, fifth};
  int pitches[maxDroneLayers];
  std::copy_n(droneTargets, droneCount, pitches);
  for (int i = 0; i < droneCount; ++i) {
    const int target = droneTargets[i];
    int distance = 36;
    for (int octave = 0; octave <= 24; octave += 12) {
      for (int note : chord) {
        const int candidate = octave + note;
        const int delta = abs(candidate - target);
        if (delta >= distance) continue;
        // A layer can keep its own note, but cannot take another layer's.
        if (delta && std::find(pitches, pitches + droneCount, candidate) != pitches + droneCount) continue;
        distance = delta;
        pitches[i] = candidate;
      }
    }
    droneTones[i].tune(hz(tonic + pitches[i]));
  }
}

struct Ensemble {
  MelodyVoice guitar[2], horns[2], bell;
  uint32_t bellBase, halfway;
  int lateDegree;

  void reset() {
    halfway = 0;
    guitar[0].reset(tonic + 12, pocket_sound::Sawtooth);
    guitar[1].reset(tonic + 24, pocket_sound::Pulse);
    guitar[0].attackLength = 64;
    guitar[1].attackLength = 80;
    horns[0].reset(tonic + 12, pocket_sound::Reed);
    horns[1].reset(tonic + 12, pocket_sound::Sawtooth);
    horns[0].attackLength = 480;
    horns[1].attackLength = 600;
    bell.reset(tonic + 24, pocket_sound::Reed);
    bell.attackLength = 32;
  }

  void trigger(const Motif &motif, const Bar &bar, int energy, int pos, bool pulse, bool snareHit) {
    const int turn = groove.clock / (stepsPerBar * groove.turnBars) * groove.direction % 3;
    const uint8_t chord[] = {motif.bass[sectionStep - pos].degree, bar.third, bar.fifth};
    halfway = (beatRemaining + 1) / 2;
    lateDegree = -1;
    const int remaining = motif.length - sectionStep;
    const bool reply = (energy >= 2 && sectionStep == motif.replyStep) || (energy == 3 && remaining <= 2 && !motif.lead[sectionStep].spacing);
    if (energy && !reply && !motif.lead[sectionStep].spacing && groove.chops[pos] >= 0) {
      const int degree = chord[(groove.chops[pos] + turn) % 3];
      if (groove.lateChops & (1u << pos)) {
        if (energy >= 2) lateDegree = degree;
      } else {
        guitar[0].playNote(degree, 0, min(uint32_t(3200), beatRemaining * 3 / 4));
      }
    }
    if (reply) {
      const int role = groove.reply + turn + (remaining <= 2 ? 3 - remaining : 0);
      const int hornCount = energy == 3 ? 2 : 1;
      for (int i = 0; i < hornCount; ++i) {
        horns[i].playNote(chord[(role + i) % 3], 0, min(uint32_t(7680), beatRemaining * 4 / 5));
      }
    }
    if (energy && !snareHit && !reply && (groove.clock + groove.bellOffset) % groove.bellCycle == 0) {
      bell.playNote(0, 0, 1600, pulse ? 86 : 118);
      bellBase = bell.osc.step;
    }
  }

  // Use the swung eighth's midpoint for the second guitar.
  void subdivide() {
    if (beatRemaining == halfway) {
      if (lateDegree >= 0) guitar[1].playNote(lateDegree, 0, min(uint32_t(2360), halfway));
    }
    if (bell.remaining) bell.osc.step = bellBase + (bellBase / 1024) * max(0, int(bell.remaining) - 1344);
  }
};
Ensemble band;

void playSongStep(bool allowLyrics) {
  const Section &section = sections[sectionIndex];
  const Motif &motif = motifs[section.motif];
  const Bar &bar = motif.measures[sectionStep / stepsPerBar];
  const int position = sectionStep % stepsPerBar;
  const uint16_t bit = 1u << position;
  const bool pulse = meter->pulses & bit;
  const DrumBar &pattern = groove.drums[groove.clock / stepsPerBar % 2];
  const bool intro = groove.clock < stepsPerBar;
  const bool stripped = section.energy == 0;
  const bool kick = stripped ? position == 0 : (pattern.kicks & bit) != 0;
  const bool fill = sectionStep == motif.length - 1 && section.energy != 1;
  const bool snare = fill || (!stripped && (pattern.snares & bit));
  const bool hat = !snare && (pattern.hats & bit) && (!stripped || sectionStep >= stepsPerBar);
  kit.trigger(kick, snare, hat, pulse, !position);
  if (pulse) {
    int next = position + 1;
    while (next < stepsPerBar && !(meter->pulses & (1u << next))) ++next;
    dronePulse = {0, (next - position) * (beat / 2)};
  }
  if (!position) {
    barFrame = 0;
    effects.downbeat(groove.clock / stepsPerBar, framesPerBar, __builtin_popcount(meter->pulses));
    tuneDrone(scale->notes[motif.bass[sectionStep].degree], scale->notes[bar.third], scale->notes[bar.fifth]);
    padActive = !stripped && !intro && random(100) < padChance;
    padA.tune(hz(tonic + padOctave + scale->notes[bar.third]));
    padB.tune(hz(tonic + padOctave + scale->notes[bar.fifth]));
  }
  const int offset = position % 2 ? -swing : swing;
  beatRemaining = int(beat / 2) + offset;
  auto span = [offset](int spacing) {
    return uint32_t(int(beat / 2) * spacing + (spacing % 2 ? offset : 0));
  };

  const PhraseNote &leadNote = motif.lead[sectionStep];
  const int octave = section.octave;
  lead.osc.shape = motif.shape;
  // On alternate breakdowns the bass carries the hook for one bar.
  const bool firstBar = sectionStep < stepsPerBar;
  const bool lastBar = sectionStep >= motif.length - stepsPerBar;
  const bool quote = stripped && abs(section.answerShift) == 1 && firstBar;
  const uint32_t wait = leadNote.spacing && (firstBar || lastBar) && position == motif.lateStep
      ? beatRemaining / 2 : 0;
  if (leadNote.spacing && !quote) {
    const int degree = section.leadDegree(sectionStep);
    const bool trade = section.trade && lastBar;
    const int hornOctave = octave == 0 || (octave == 2 && leadOctave == 1) ? 1 : 2;
    const int note = tonic + (trade ? hornOctave : octave) * 12 + scale->notes[degree];
    const int peak = (position <= 1 ? 256 : pulse ? 226 : 198) - max(0, note - 68) * 5;
    const int gate = (lead.gate + (leadNote.spacing > 1 ? 17 : 12)) / 2;
    const uint32_t duration = min(uint32_t(rate * 4 / 5), (span(leadNote.spacing) - wait) * gate / 16);
    if (trade) band.horns[0].playNote(degree, hornOctave - 1, duration, peak * 5 / 4, wait);
    else lead.playNote(degree, octave, duration, peak, wait);
  } else if (section.energy < 3 && sectionStep == section.fillStep && (kick || snare)) {
    lead.playNote(section.fillDegree, octave, beatRemaining * 3 / 4, 140);
  }
  PhraseNote bassNote = quote ? leadNote : motif.bass[sectionStep];
  if (quote && !position && !bassNote.spacing) bassNote = {0, 1};
  if (bassNote.spacing) {
    if (position == groove.tail && lastBar) bassNote.degree = section.bassTurn;
    const uint32_t length = span(bassNote.spacing);
    const uint32_t duration = quote ? min(uint32_t(rate), (length - wait) * 7 / 8)
                                    : min(uint32_t(rate * 3 / 2), length * bass.gate / 16);
    bass.playNote(bassNote.degree, quote ? int(!highBass) : section.bassShift, duration,
                  !position || quote ? 256 : 195, quote ? wait : 0);
  }

  if (allowLyrics && !framesUntilLyric && !singer.active() && pulse) {
    uint8_t degrees[maxLeadNotes];
    uint8_t count = 0;
    for (uint8_t step = 0; step < motif.length; ++step) {
      if (motif.lead[step].spacing) degrees[count++] = section.leadDegree(step);
    }
    const uint32_t duration = singer.start(beat, bpm >= 168, tonic, scale->notes, degrees, count, voiceSeed());
    framesUntilLyric = max(uint32_t(random(18, 31) * rate), duration + rate * 13 / 2);
  }

  band.trigger(motif, bar, section.energy, position, pulse, snare);
  ++groove.clock;
  if (++sectionStep == motif.length) {
    sectionStep = 0;
    if (++sectionIndex == sectionCount) {
      sectionIndex = 0;
      arrangeSong();
    }
  }
}

void randomizeDrone() {
  const int primary = pocket_sound::chooseTone(false, lastSong.drone);
  const int secondary = pocket_sound::chooseTone(false, primary);
  droneOctave = chooseOther(3, lastSong.droneOctave);
  const int root = 12 * droneOctave;
  const int support = scale->support;
  int colors[7], colorCount = 0;
  for (int i = 1; i < scale->size; ++i) {
    const int n = scale->notes[i];
    if (n >= 2 && n <= 10 && n != 6 && n != support) colors[colorCount++] = n;
  }
  // Give high drones a lower anchor, and spread close seconds across registers.
  const int companions[] = {support, root == 24 ? 0 : 12 + support, root == 12 ? 0 : 12};
  const int companion = companions[random(3)];
  int upper = colors[random(colorCount)] + (random(2) ? 12 : 24);
  if (min(abs(upper - root), abs(upper - companion)) <= 2) upper += upper < 24 ? 12 : -12;
  const int intervals[] = {root, companion, upper, root < 24 ? 24 : companion == 0 ? 12 : 0};
  constexpr int levels[][maxDroneLayers] = {{33, 24}, {28, 20, 15}, {25, 18, 14, 11}};
  const float tempoBias = 1.0f + (bpm - 48) / 46.0f;
  const float phase = random(65536) / 65536.0f;
  droneCount = random(2, maxDroneLayers + 1);
  for (int i = 0; i < droneCount; ++i) {
    const int midi = tonic + intervals[i];
    const int level = levels[droneCount - 2][i];
    droneLevels[i] = midi >= 60 ? level * 5 / 8 : level;
    droneTargets[i] = intervals[i];
    droneTones[i].shape = i ? pocket_sound::related(primary) : primary;
    droneShadows[i] = i ? pocket_sound::related(secondary) : secondary;
    const float seconds = 24 - i * 4 + 54 * powf(random(1000) / 1000.0f, tempoBias);
    const int bars = 2 * max(2, int(roundf(seconds * rate / (2 * framesPerBar))));
    const int offset = int((phase + float(i) / droneCount) * bars) % bars;
    droneSwells[i] = {offset * framesPerBar, bars * framesPerBar};
    if (i == 0) {
      const int fadeBars = 4 * max(1, int(roundf(bars * 1.25f / 4)));
      droneEnvelope = {0, fadeBars * framesPerBar};
    }
  }
}

void randomizeVoices() {
  using namespace pocket_sound;
  const int theme = motifs[0].shape, answer = motifs[1].shape;
  const int low = chooseTone(true, lastSong.bass, theme, answer, droneTones[0].shape);
  const int leadStyle = chooseOther(styleCount, lastSong.leadStyle);
  int choices[styleCount], count = 0;
  for (int style = 0; style < styleCount; ++style) {
    if (style != leadStyle && style != lastSong.bassStyle) choices[count++] = style;
  }
  const int bassStyle = choices[random(count)];
  const bool customLead = random(100) < generatedVoicePercent;
  const bool customBass = random(100) < generatedVoicePercent;
  const bool customDrone = random(100) < generatedVoicePercent;
  if (customLead) {
    generateWave(CustomLead, leadStyle);
    generateWave(CustomAnswer, chooseOther(styleCount, leadStyle));
    generateWave(CustomLeadEdge, chooseOther(styleCount, leadStyle));
    for (int i = 0; i < motifCount; ++i) {
      motifs[i].shape = motifs[i].shape == theme ? CustomLead : CustomAnswer;
    }
  }
  if (customBass) {
    generateWave(CustomBass, bassStyle, true);
    generateWave(CustomBassEdge, chooseOther(styleCount, bassStyle), true);
  }
  if (customDrone) {
    generateWave(CustomDrone);
    generateWave(CustomShadow);
    for (int i = 0; i < droneCount; ++i) {
      droneTones[i].shape = CustomDrone;
      droneShadows[i] = CustomShadow;
    }
  }
  lead.reset(tonic, motifs[0].shape);
  lead.edge = customLead ? CustomLeadEdge : chooseTone(false, theme, answer);
  lead.articulate(leadStyle, false);
  bass.reset(highBass ? tonic : tonic - 12, customBass ? int(CustomBass) : low);
  lastSong.bass = low;
  lastSong.leadStyle = leadStyle;
  lastSong.bassStyle = bassStyle;
  bass.edge = customBass ? CustomBassEdge : chooseTone(false, low);
  bass.articulate(bassStyle, true);
}

void newScene() {
  tonic = 36 + random(12);
  constexpr int scaleCount = sizeof(scales) / sizeof(scales[0]);
  const int scaleIndex = lastSong.scale < 0 ? random(scaleCount) : (lastSong.scale + random(1, scaleCount)) % scaleCount;
  scale = &scales[scaleIndex];
  bpm = random(48, 241);
  constexpr int meterCount = sizeof(timeSignatures) / sizeof(timeSignatures[0]);
  const int meterIndex = lastSong.meter < 0 ? random(meterCount) : (lastSong.meter + random(1, meterCount)) % meterCount;
  meter = &timeSignatures[meterIndex];
  stepsPerBar = meter->numerator * 8 / meter->denominator;
  beat = rate * 60 / bpm;
  framesPerBar = stepsPerBar * (beat / 2);
  space->reset(beat);
  randomizeDrone();
  constexpr int padOctaves[] = {0, 12, 12, 24};
  padOctave = padOctaves[random(4)];
  padChance = random(20, 66);
  constexpr uint8_t pads[] = {pocket_sound::Sine, pocket_sound::Triangle, pocket_sound::Sawtooth,
    pocket_sound::Square, pocket_sound::Organ, pocket_sound::Glass, pocket_sound::Reed, pocket_sound::Pulse};
  const int pad = random(sizeof(pads));
  padA.shape = pads[pad];
  padB.shape = pads[chooseOther(sizeof(pads), pad)];
  kit.reset(beat);
  randomizeSong();
  band.reset();
  randomizeVoices();
  lastSong.scale = scaleIndex;
  lastSong.meter = meterIndex;
  lastSong.leadOctave = leadOctave;
  lastSong.droneOctave = droneOctave;
  lastSong.theme = motifs[0].shape;
  lastSong.drone = droneTones[0].shape;
  effects.reset();
  swing = meter->denominator == 4 ? beat / 2 * random(5, 12) / 100 : 0;
  singer.newSinger(bpm, leadOctave, voiceSeed());
  framesUntilLyric = random(6 * rate, 20 * rate + 1);
  uint32_t firstPassSteps = 0;
  for (int i = 0; i < sectionCount; ++i) firstPassSteps += motifs[sections[i].motif].length;
  const uint32_t earliestBar = max(firstPassSteps / stepsPerBar, (300 * rate + framesPerBar - 1) / framesPerBar);
  const uint32_t latestBar = 900 * rate / framesPerBar;
  framesUntilSongChange = random(earliestBar, latestBar + 1) * framesPerBar;
  beatRemaining = 0;
}

#if defined(ARDUINO_ARCH_ESP32)
// Only retain the inputs to the generator. History lasts until sleep/reset
// and never writes to flash. Next always starts a fresh branch.
struct SongHistory {
  struct Entry { uint32_t seed; SongChoices avoid; };
  static constexpr int capacity = 16;
  Entry songs[capacity];
  int current = 0, count = 0;

  void start(bool previous) {
    if (previous && count) {
      if (count > 1) {
        current = (current + capacity - 1) % capacity;
        --count;
      }
    } else {
      current = (current + 1) % capacity;
      songs[current] = {hardwareSeed() | 1u, lastSong};
      if (count < capacity) ++count;
    }
    const auto &song = songs[current];
    lastSong = song.avoid;
    randomSeed(song.seed);
    padA.phase = padB.phase = 0;
    for (auto &tone : droneTones) tone.phase = 0;
    newScene();
    Serial.printf("Song %08lx, %d BPM, %d/%d\n", (unsigned long)song.seed, bpm,
                  meter->numerator, meter->denominator);
  }
};
SongHistory history;
#endif

enum class ButtonEvent { None, Tap, Pause, Resume, Pair, Sleep };

struct PlaybackButton {
  ButtonEvent update(uint32_t now, bool paused) {
    constexpr uint32_t debounceMs = 25;
    constexpr uint32_t holdMs = 700;
    // Poll outside the sample loop. On Pico, BOOTSEL briefly pauses flash access.
    if (now - lastPoll >= 8) {
      lastPoll = now;
#if defined(ARDUINO_ARCH_ESP32)
      const bool down = digitalRead(button) == LOW;
#else
      const bool down = digitalRead(button) == LOW || BOOTSEL;
#endif
      if (down != reading) {
        reading = down;
        changed = now;
      }
      if (reading != pressed && now - changed >= debounceMs) {
        pressed = reading;
        if (pressed) {
          holdStarted = now;
          consumed = paused;
          if (paused) return ButtonEvent::Resume;
        } else {
          // Resolve extended holds on release, so going to sleep never scans.
#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
          if (now - holdStarted >= pocket_mini::sleepMs) return ButtonEvent::Sleep;
#endif
#if defined(ARDUINO_ARCH_ESP32)
          if (now - holdStarted >= pocket_mini::pairMs) return ButtonEvent::Pair;
#endif
          if (!consumed) return ButtonEvent::Tap;
        }
      }
    }
    if (pressed && reading && !consumed && now - holdStarted >= holdMs) {
      consumed = true;
      return ButtonEvent::Pause;
    }
    return ButtonEvent::None;
  }

  bool isDown() const { return pressed || reading; }
  uint32_t heldFor(uint32_t now) const { return pressed ? now - holdStarted : 0; }

 private:
  uint32_t lastPoll = 0, changed = 0, holdStarted = 0;
  bool reading = false, pressed = false, consumed = false;
};

enum class TapAction { None, Randomize, Louder, Quieter };

struct TapSequence {
  TapAction update(bool tap, uint32_t now) {
    constexpr uint32_t quickTapMs = 320;
    constexpr uint32_t tapTimeoutMs = 1500;
    const uint32_t interval = now - lastTap;
    if (waiting && interval >= tapTimeoutMs) {
      const auto result = adjustedVolume ? TapAction::None : TapAction::Randomize;
      waiting = tap;
      adjustedVolume = false;
      if (tap) lastTap = now;
      return result;
    }
    if (!tap) return TapAction::None;
    lastTap = now;
    if (!waiting) {
      waiting = true;
      return TapAction::None;
    }
    adjustedVolume = true;
    return interval <= quickTapMs ? TapAction::Louder : TapAction::Quieter;
  }

 private:
  uint32_t lastTap = 0;
  bool waiting = false, adjustedVolume = false;
};

constexpr int volumeScale = 1024;
constexpr int volumeLevel(int percent) { return percent * percent * volumeScale / 10000; }

struct VolumeBeep {
  void play(bool louder, int gain) {
    tone.tune(louder ? 1047.0f : 330.0f);
    tone.phase = 0;
    remaining = duration;
    level = gain;
  }

  int sample() {
    if (!remaining) return 0;
    const int envelope = min(ramp, min(duration - remaining, remaining - 1));
    --remaining;
    return (tone.sample() / 12) * envelope * level / (ramp * volumeScale);
  }

 private:
  static constexpr int duration = rate * 80 / 1000;
  static constexpr int ramp = rate * 8 / 1000;
  Osc tone;
  int remaining = 0, level = 0;
};

void setup() {
#if defined(ARDUINO_ARCH_ESP32)
  Serial.begin(115200);
  pocket_mini::setupControls();
  // ESP32 limits static DRAM separately from available heap. Reserve the
  // entire echo and room buffer once, before starting Bluetooth.
  space = new (std::nothrow) pocket_sound::Space{};
  if (!space || !audio.begin()) {
    Serial.printf("Mini startup failed. Largest free block %u bytes.\n", ESP.getMaxAllocHeap());
    while (true) delay(1000);
  }
#else
  pinMode(button, INPUT_PULLUP);
  pinMode(22, OUTPUT);
  digitalWrite(22, LOW);
#endif
  pocket_sound::buildWaves();
#if defined(ARDUINO_ARCH_ESP32)
  history.start(false);
#else
  randomSeed(hardwareSeed() | 1u);
  newScene();
  audio.setBCLK(10);  // Word select follows on GP11.
  audio.setDATA(9);
  audio.setBitsPerSample(16);
  if (!audio.begin(rate)) while (true) delay(100);
  digitalWrite(22, HIGH);
#endif
}

void loop() {
  static int gain = 0;
  static int volume = 80;
  static int outputGain = volumeLevel(80), targetGain = volumeLevel(80);
  static uint8_t gainDivider = 0;
  static uint8_t fadeInterval = 32;
  static bool changing = false, paused = false;
  static PlaybackButton playbackButton;
  static TapSequence taps;
  static VolumeBeep volumeBeep;
  const uint32_t now = millis();
#if defined(ARDUINO_ARCH_ESP32)
  static bool previous = false;
  using Key = pocket_mini::Bluetooth::Key;
  const Key key = audio.poll(now);
  if (key != Key::None) {
    taps = {};  // A pending single tap must not trigger a second switch.
    if (key == Key::Play || key == Key::Pause) {
      paused = key == Key::Pause;
      Serial.println(paused ? "Remote pause." : "Remote play.");
    } else {
      previous = key == Key::Previous;
      Serial.println(previous ? "Remote previous." : "Remote next.");
      fadeInterval = 6;  // 384 ms per side, with no tap recognition delay.
      changing = true;
    }
  }
#endif
  const auto event = playbackButton.update(now, paused);
#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
  audio.indicator(now, playbackButton.heldFor(now));
  if (event == ButtonEvent::Sleep) {
    audio.sleep();
    return;
  }
#endif
#if defined(ARDUINO_ARCH_ESP32)
  if (event == ButtonEvent::Pair) {
    taps = {};
    paused = false;
    audio.pair();
  }
#endif
  if (event == ButtonEvent::Pause || event == ButtonEvent::Resume) {
    paused = event == ButtonEvent::Pause;
    taps = {};
  }
  // Let an in-progress press resolve before committing a pending single tap.
  const auto action = !paused && !playbackButton.isDown()
      ? taps.update(event == ButtonEvent::Tap, now) : TapAction::None;
  if (action == TapAction::Randomize) {
#if defined(ARDUINO_ARCH_ESP32)
    previous = false;
#endif
    fadeInterval = 32;
    changing = true;
  } else if (action == TapAction::Louder || action == TapAction::Quieter) {
    const bool louder = action == TapAction::Louder;
    const int newVolume = constrain(volume + (louder ? 10 : -10), 0, 100);
    if (newVolume != volume) {
      const int newGain = volumeLevel(newVolume);
      // The cue stays audible at the previous level when the new level is mute.
      volumeBeep.play(louder, max(targetGain, newGain));
      volume = newVolume;
      targetGain = newGain;
    }
  }
#if defined(ARDUINO_ARCH_ESP32)
  // A skip while paused selects the song silently, ready for PLAY.
  if (changing && paused && outputGain == 0) {
    history.start(previous);
    gain = gainDivider = 0;
    changing = previous = false;
  }
  if (!audio.beginBlock(now, paused)) {
    delay(1);
    return;
  }
#endif
  const int wantedGain = paused ? 0 : targetGain;
  for (int i = 0; i < framesPerBlock; i++) {
    if (outputGain != wantedGain) outputGain += outputGain < wantedGain ? 1 : -1;
    if (paused && outputGain == 0) {
      audio.write16(0, 0);
      continue;
    }
    if (!paused && ++gainDivider >= fadeInterval) {
      gainDivider = 0;
      if (changing && --gain <= 0) {
        gain = 0;
#if defined(ARDUINO_ARCH_ESP32)
        history.start(previous);
        previous = false;
#else
        newScene();
#endif
        changing = false;
      } else if (!changing && gain < 2048) ++gain;
    }
    if (framesUntilSongChange) --framesUntilSongChange;
    if (framesUntilLyric) --framesUntilLyric;
    if (!beatRemaining) {
      if (!paused && !changing && !framesUntilSongChange && sectionStep % stepsPerBar == 0) {
        fadeInterval = 56;
        changing = true;
      }
      playSongStep(!changing && !paused);
    }
    int drone = 0;
    for (int layer = 0; layer < droneCount; ++layer) {
      const int amount = (32768 + droneSwells[layer].sample(256)) >> 8;
      Osc &tone = droneTones[layer];
      const int primary = tone.sample();
      const int shadow = pocket_sound::waves[droneShadows[layer]][tone.phase >> 22];
      const int value = primary * (amount * 7 / 8) + shadow * ((256 - amount) / 2);
      drone += value * droneLevels[layer] / (256 * 1024);
    }
    // Shared 0–80% swell over whole bars, with a smaller accent on each pulse.
    const int dip = (32768 - droneEnvelope.sample(0) + 128) >> 8;
    const int accent = 232 + ((24 * dronePulse.sample(256) + 16384) >> 15);
    drone = drone * (65536 - dip * dip) / 81920 * accent / 256;
    const int swell = min(barFrame, framesPerBar - barFrame) * 512 / framesPerBar;
    ++barFrame;
    const int padLevel = padActive ? swell * (512 - swell) / 256 : 0;
    const int a = padA.sample() * padLevel / (256 * 50);
    const int b = padB.sample() * padLevel / (256 * 50);
    const int melody = lead.sample(true) / 20;
    const int voice = singer.sample();
    band.subdivide();
    const int brass = band.horns[0].sample() / 32 + band.horns[1].sample() / 40;
    const int chopL = band.guitar[0].sample() / 25;
    const int chopR = band.guitar[1].sample() / 32;
    int delaySend = 0, roomSend = 0;
    const int color = effects.process(drone + melody + brass + 3 * (chopL + chopR) / 4, delaySend, roomSend);
    const int dry = drone + melody + bass.sample() / 15 + voice + brass + color;
    const int panL = a + chopL;
    const int panR = b + chopR;
    int left = dry + panL + panR / 2;
    int right = dry + panR + panL / 2;
    space->process(melody, (a + b + voice) / 3 + roomSend, left, right, delaySend);
    // Mix percussion after the echo and room returns so it always stays dry.
    const int percussion = kit.sample() + band.bell.sample() / 29;
    left += percussion;
    right += percussion;
    const int combinedGain = gain * outputGain / volumeScale;
    const int cue = volumeBeep.sample();
    audio.write16(constrain(left * combinedGain / 2048 + cue, -32768, 32767),
                  constrain(right * combinedGain / 2048 + cue, -32768, 32767));
    --beatRemaining;
  }
#if defined(ARDUINO_ARCH_ESP32)
  audio.endBlock();
#endif
}
