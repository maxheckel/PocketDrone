#include <Arduino.h>
#include <I2S.h>
#include <pico/rand.h>
#include <math.h>
#include <algorithm>

I2S audio(OUTPUT);
constexpr int rate = 32000;
constexpr int button = 15;
int16_t waves[4][1024];
struct Osc {
  uint32_t phase = 0, step = 0;
  uint8_t shape = 0;
  void tune(float hz) { step = uint32_t(hz * (4294967296.0 / rate)); }
  int sample() { phase += step; return waves[shape][phase >> 22]; }
  int softSample() {
    int tone = sample();
    return (3 * waves[0][phase >> 22] + tone) / 4;
  }
};
Osc droneTones[3], droneSwells[3], kickDrum, snareA, snareB, hatA, hatB, hatC;
uint32_t beat, beatRemaining = 0;
uint32_t framesUntilSongChange;
uint32_t kickEnvelope = 0, snareEnvelope = 0, hatEnvelope = 0;
uint32_t kickLength, snareLength;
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
int kickNote, snareNoteA, snareNoteB, hatNoteA, hatNoteB, hatNoteC;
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
constexpr int maxMotifSteps = 10 * maxMotifBars;
constexpr int maxLeadNotes = 4 + 2 * maxMotifBars;
constexpr int maxSections = 2 * maxMotifs + 1;

struct PhraseNote {
  uint8_t degree;
  uint8_t spacing;  // Zero means a rest.
};

struct DrumBar {
  uint16_t kicks, snares, hats;
  void randomize();
};

struct Motif {
  uint8_t length;
  PhraseNote lead[maxMotifSteps], bass[maxMotifSteps];
  DrumBar drums[maxMotifBars];
  void randomize(int start);
};

struct Section {
  uint8_t motif, octave, fillDegree;
  int8_t fillStep;
};

Motif motifs[maxMotifs];
Section sections[maxSections];
uint8_t motifCount, leadOctave, sectionCount, sectionIndex, sectionStep;

float hz(int midi) { return 440 * exp2f((midi - 69) / 12.0f); }

struct MelodyVoice {
  Osc osc;
  int rootNote;
  uint16_t peak;
  uint32_t duration, remaining;

  void reset(int root, uint8_t shape);
  void playNote(int degree, int octave, uint32_t samples, uint16_t notePeak = 256);
  int sample(uint32_t attackLength);
};
MelodyVoice lead, bass;

void DrumBar::randomize() {
  kicks = snares = hats = 0;
  for (int step = 0; step < stepsPerBar; ++step) {
    const uint16_t bit = 1u << step;
    const bool pulse = meter->pulses & bit;
    if (step == 0 || step == meter->secondaryKick || random(100) < (pulse ? 42 : 16)) kicks |= bit;
    if (step == meter->firstSnare ||
        (step == meter->secondSnare ? random(100) < 82 : !pulse && random(100) < 12)) snares |= bit;
    if (random(100) < (pulse ? 78 : 48)) hats |= bit;
  }
}

void Motif::randomize(int start) {
  *this = {};
  const int bars = (bpm >= 152 ? 3 : 2) + (random(100) < 42);
  length = bars * stepsPerBar;
  const int restStart = length / 2 - 1 + random(2);
  const int restLength = length >= 21 ? 3 : 2;
  const int lastNote = length - 4;
  const int target = 3 + 2 * bars + random(2);
  const int count = min(target, lastNote + 1 - restLength);
  struct Slot {
    uint16_t weight;
    uint8_t step;
  };
  Slot slots[maxMotifSteps];
  int slotCount = 0;
  for (int step = 1; step < lastNote; ++step) {
    if (step >= restStart && step < restStart + restLength) continue;
    const bool pulse = (meter->pulses >> (step % stepsPerBar)) & 1;
    slots[slotCount++] = {uint16_t(random(pulse ? 14500 : 10000)), uint8_t(step)};
  }
  std::sort(slots, slots + slotCount, [](const Slot &a, const Slot &b) { return a.weight > b.weight; });
  uint8_t positions[maxLeadNotes] = {0};
  for (int i = 1; i < count - 1; ++i) positions[i] = slots[i - 1].step;
  std::sort(positions + 1, positions + count - 1);
  positions[count - 1] = lastNote;

  // Echo the opening notes after the rest, then end on a chord tone.
  uint8_t degrees[maxLeadNotes] = {uint8_t(start)};
  int answer = 1;
  while (positions[answer] < restStart + restLength) ++answer;
  const int direction = random(2) ? 1 : -1;
  for (int i = 1; i < count - 1; ++i) {
    if (i == answer || (i == answer + 1 && random(100) < 70)) {
      degrees[i] = degrees[i - answer];
    } else {
      const int jump = 1 + (random(100) < 30) + (random(100) < 14);
      const int next = degrees[i - 1] + jump * (random(100) < 63 ? direction : -direction);
      degrees[i] = constrain(next, 0, scale->size - 1);
    }
  }
  int landing = 0;
  if (start != 0 && random(100) >= 60) {
    while (scale->notes[landing] != scale->support) ++landing;
  }
  degrees[count - 1] = landing;
  for (int i = 0; i < count; ++i) {
    const int step = positions[i];
    const int end = i + 1 < count ? positions[i + 1] : lastNote + 2;
    lead[step] = {degrees[i], uint8_t((step < restStart ? min(end, restStart) : end) - step)};
  }

  uint8_t pulses[9];
  int pulseCount = 0;
  for (int step = 1; step < stepsPerBar; ++step) {
    if ((meter->pulses >> step) & 1) pulses[pulseCount++] = step;
  }
  uint8_t bassPositions[maxMotifBars * 3];
  int bassCount = 0;
  for (int bar = 0; bar < bars; ++bar) {
    const int downbeat = bar * stepsPerBar;
    const int pulse = pulses[random(pulseCount)];
    bassPositions[bassCount++] = downbeat;
    if (pulse > 2 && random(100) < 30) bassPositions[bassCount++] = downbeat + pulse - 1;
    bassPositions[bassCount++] = downbeat + pulse;
    drums[bar].randomize();
  }
  int melodyIndex = 0;
  for (int i = 0; i < bassCount; ++i) {
    const int step = bassPositions[i];
    while (melodyIndex + 1 < count && positions[melodyIndex + 1] <= step) ++melodyIndex;
    const int end = i + 1 < bassCount ? bassPositions[i + 1] : length;
    bass[step] = {degrees[melodyIndex], uint8_t(end - step)};
  }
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

  for (int i = 0; i < sectionCount; ++i) {
    const int motif = order[i];
    int octave = leadOctave;
    if (i > 0 && random(100) < 28) {
      octave += leadOctave == 1 ? 1 : leadOctave == 3 ? -1 : random(2) ? 1 : -1;
    }
    const int fill = random(100) < 55 ? motifs[motif].length - 1 - random(2) : -1;
    sections[i] = {uint8_t(motif), uint8_t(octave), uint8_t(random(scale->size)), int8_t(fill)};
  }
}

void randomizeSong() {
  motifCount = random(3, 6);
  uint8_t starts[] = {1, 2, 3, 4, 5, 6};
  int startsLeft = scale->size - 1;
  motifs[0].randomize(0);
  for (int i = 1; i < motifCount; ++i) {
    const int pick = random(startsLeft);
    motifs[i].randomize(starts[pick]);
    starts[pick] = starts[--startsLeft];
  }
  leadOctave = random(1, 4);
  sectionStep = sectionIndex = 0;
  arrangeSong();
}

void MelodyVoice::reset(int root, uint8_t shape) {
  rootNote = root;
  osc.shape = shape;
  remaining = 0;
}

void MelodyVoice::playNote(int degree, int octave, uint32_t samples, uint16_t notePeak) {
  osc.tune(hz(rootNote + 12 * octave + scale->notes[degree]));
  peak = notePeak;
  duration = remaining = samples;
}

int MelodyVoice::sample(uint32_t attackLength) {
  if (!remaining) return 0;
  int attack = int(min(attackLength, duration - remaining) * peak / attackLength);
  int decay = int(remaining * 256 / duration);
  --remaining;
  return osc.sample() * attack / 256 * decay / 256 * decay / 256;
}

void playSongStep() {
  const Section &section = sections[sectionIndex];
  const Motif &motif = motifs[section.motif];
  const DrumBar &bar = motif.drums[sectionStep / stepsPerBar];
  const uint16_t bit = 1u << (sectionStep % stepsPerBar);
  const uint32_t stepLength = beat / 2;
  if (bar.kicks & bit) kickEnvelope = kickLength;
  if (bar.snares & bit) snareEnvelope = snareLength;
  if (bar.hats & bit) hatEnvelope = rate * 35 / 1000;

  const PhraseNote &leadNote = motif.lead[sectionStep];
  if (leadNote.spacing) {
    lead.playNote(leadNote.degree, section.octave,
                  min(uint32_t(rate * 7 / 10), stepLength * leadNote.spacing * 7 / 8));
  } else if (sectionStep == section.fillStep && ((bar.kicks | bar.snares) & bit)) {
    lead.playNote(section.fillDegree, section.octave, stepLength * 3 / 4, 174);
  }
  const PhraseNote &bassNote = motif.bass[sectionStep];
  if (bassNote.spacing) {
    bass.playNote(bassNote.degree, 0, min(uint32_t(rate * 105 / 100), stepLength * bassNote.spacing * 7 / 8));
  }

  if (++sectionStep == motif.length) {
    sectionStep = 0;
    if (++sectionIndex == sectionCount) {
      sectionIndex = 0;
      arrangeSong();
    }
  }
}

void newScene() {
  tonic = 36 + random(12);
  constexpr int scaleCount = sizeof(scales) / sizeof(scales[0]);
  const int scaleIndex = scale ? (scale - scales + random(1, scaleCount)) % scaleCount : random(scaleCount);
  scale = &scales[scaleIndex];
  bpm = random(48, 241);
  constexpr int meterCount = sizeof(timeSignatures) / sizeof(timeSignatures[0]);
  const int meterIndex = meter ? (meter - timeSignatures + random(1, meterCount)) % meterCount : random(meterCount);
  meter = &timeSignatures[meterIndex];
  stepsPerBar = meter->numerator * 8 / meter->denominator;
  beat = rate * 60 / bpm;
  kickLength = min(uint32_t(rate / 5), beat / 2);
  snareLength = min(uint32_t(rate * 16 / 100), beat / 2);
  kickEnvelope = snareEnvelope = hatEnvelope = 0;
  uint8_t colorTones[7];
  int colorCount = 0;
  for (int degree = 1; degree < scale->size; ++degree) {
    int interval = scale->notes[degree];
    if (interval != 6 && interval != scale->support) colorTones[colorCount++] = interval;
  }
  const int intervals[] = {random(3) == 0 ? 12 : 0, scale->support + (random(4) == 0 ? 12 : 0),
                           12 + colorTones[random(colorCount)]};
  const int minimumSwell[] = {24, 20, 18};
  const int swellRange[] = {52, 48, 40};
  const float fasterTempoBias = 1.0f + (bpm - 48) / 46.0f;
  for (int i = 0; i < 3; ++i) {
    droneTones[i].tune(hz(tonic + intervals[i]));
    droneTones[i].shape = random(4);
    float variation = random(1000) / 1000.0f;
    int swellSeconds = minimumSwell[i] + int(swellRange[i] * powf(variation, fasterTempoBias));
    droneSwells[i].tune(1.0f / swellSeconds);
    droneSwells[i].phase = uint32_t(random(65536)) << 16;
  }
  kickNote = random(48, 97);
  snareNoteA = random(120, 221); snareNoteB = random(230, 361);
  hatNoteA = random(4600, 6201); hatNoteB = random(6500, 8101); hatNoteC = random(8400, 10001);
  kickDrum.tune(kickNote);
  snareA.tune(snareNoteA); snareB.tune(snareNoteB);
  hatA.tune(hatNoteA); hatB.tune(hatNoteB); hatC.tune(hatNoteC);
  lead.reset(tonic, random(4));
  bass.reset(30 + (tonic - 30) % 12, random(2));
  randomizeSong();
  uint32_t firstPassSteps = 0;
  for (int i = 0; i < sectionCount; ++i) firstPassSteps += motifs[sections[i].motif].length;
  const uint32_t framesPerBar = stepsPerBar * (beat / 2);
  const uint32_t earliestBar = max(firstPassSteps / stepsPerBar, (300 * rate + framesPerBar - 1) / framesPerBar);
  const uint32_t latestBar = 900 * rate / framesPerBar;
  framesUntilSongChange = random(earliestBar, latestBar + 1) * framesPerBar;
  beatRemaining = 0;
}

bool pressed() {
  static bool previous = HIGH, stable = HIGH;
  static uint32_t changed;
  bool reading = digitalRead(button);
  if (previous != reading) { previous = reading; changed = millis(); }
  if (stable == reading || millis() - changed < 25) return false;
  stable = reading;
  return stable == LOW;
}

void setup() {
  pinMode(button, INPUT_PULLUP);
  pinMode(22, OUTPUT);
  digitalWrite(22, LOW);
  for (int i = 0; i < 1024; i++) {
    float phase = float(i) / 1024.0f;
    float sine = sinf(phase * TWO_PI);
    float triangle = 1.0f - 4.0f * fabsf(phase - 0.5f);
    float saw = 2.0f * phase - 1.0f;
    float square = phase < 0.5f ? 1.0f : -1.0f;
    waves[0][i] = lroundf(32767 * sine);
    waves[1][i] = lroundf(32767 * triangle);
    waves[2][i] = lroundf(32767 * saw);
    waves[3][i] = lroundf(32767 * square);
  }
  randomSeed(get_rand_32() | 1u);
  newScene();
  audio.setBCLK(10);  // Word select follows on GP11.
  audio.setDATA(9);
  audio.setBitsPerSample(16);
  if (!audio.begin(rate)) while (true) delay(100);
  digitalWrite(22, HIGH);
}

void loop() {
  static int gain = 0;
  static uint8_t gainDivider = 0;
  static uint8_t fadeInterval = 32;
  static bool changing = false;
  if (pressed()) {
    fadeInterval = 32;
    changing = true;
  }
  for (int i = 0; i < 64; i++) {
    if (++gainDivider >= fadeInterval) {
      gainDivider = 0;
      if (changing && --gain <= 0) { gain = 0; newScene(); changing = false; }
      else if (!changing && gain < 2048) ++gain;
    }
    if (framesUntilSongChange) --framesUntilSongChange;
    if (!beatRemaining) {
      if (!changing && !framesUntilSongChange && sectionStep % stepsPerBar == 0) {
        fadeInterval = 56;
        changing = true;
      }
      playSongStep();
      beatRemaining = beat / 2;
    }
    constexpr int droneLevels[] = {18, 12, 8};
    int drone = 0;
    for (int layer = 0; layer < 3; ++layer) {
      const int breath = 48 + (32768 + droneSwells[layer].sample()) * 208 / 65536;
      drone += droneTones[layer].softSample() * breath * droneLevels[layer] / (256 * 1024);
    }
    int drums = 0;
    if (kickEnvelope) {
      drums += kickDrum.sample() * int(kickEnvelope) / int(kickLength) / 5;
      --kickEnvelope;
    }
    if (snareEnvelope) {
      drums += (snareA.sample() + snareB.sample()) * int(snareEnvelope) / int(snareLength) / 16;
      --snareEnvelope;
    }
    if (hatEnvelope) {
      drums += (hatA.sample() + hatB.sample() + hatC.sample()) * int(hatEnvelope) / int(rate * 35 / 1000) / 40;
      --hatEnvelope;
    }
    int16_t out = (drone + lead.sample(256) / 32 + bass.sample(512) / 18 + drums * 72 / 100) * gain / 2048;
    audio.write16(out, out);
    --beatRemaining;
  }
}
