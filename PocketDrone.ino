#include <Arduino.h>
#include <I2S.h>
#include <pico/rand.h>
#include <math.h>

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
uint8_t stepsPerBar, drumStep;
constexpr int maxBarSteps = 10;
bool kickPattern[maxBarSteps], snarePattern[maxBarSteps], hatPattern[maxBarSteps];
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
struct Motif {
  uint8_t degrees[4];
  uint8_t spacings[4];
};
float hz(int midi) { return 440 * exp2f((midi - 69) / 12.0f); }

struct MelodyVoice {
  Osc osc;
  Motif motifs[4];
  int rootNote, firstOctave, highestOctave;
  int motifCount, nextMotif, motifIndex, motifOctave, phraseOctave;
  int stepsUntilMotifNote, stepsUntilBlip;
  uint32_t duration, remaining;

  void randomize(int root, int lowOctave, int highOctave, uint8_t shape, int minimumMotifs);
  void playStep(bool accented);
  void playNote(int degree, int octave, int spacing);
  int sample(uint32_t attackLength);
};
MelodyVoice lead, bass;

void randomizeDrumBar() {
  for (int step = 0; step < stepsPerBar; ++step) {
    const bool pulse = (meter->pulses >> step) & 1;
    kickPattern[step] = step == 0 || step == meter->secondaryKick || random(100) < (pulse ? 42 : 16);
    snarePattern[step] = step == meter->firstSnare ||
      (step == meter->secondSnare ? random(100) < 82 : !pulse && random(100) < 12);
    hatPattern[step] = random(100) < (pulse ? 78 : 48);
  }
}

void MelodyVoice::playNote(int degree, int octave, int spacing) {
  osc.tune(hz(rootNote + 12 * octave + scale->notes[degree]));
  duration = min(uint32_t(rate * 7 / 10), (beat / 2) * spacing * 7 / 8);
  remaining = duration;
}

void MelodyVoice::randomize(int root, int lowOctave, int highOctave, uint8_t shape, int minimumMotifs) {
  rootNote = root;
  firstOctave = lowOctave;
  highestOctave = highOctave;
  osc.shape = shape;
  remaining = 0;
  motifCount = random(minimumMotifs, 5);
  uint8_t starts[] = {0, 1, 2, 3, 4, 5, 6};
  const int degrees = scale->size;
  int supportDegree = 0;
  while (scale->notes[supportDegree] != scale->support) ++supportDegree;
  for (int i = 0; i < motifCount; ++i) {
    // Give each phrase a different first note and generate the rest in scale degrees.
    int pick = random(degrees - i);
    int start = starts[pick];
    starts[pick] = starts[degrees - 1 - i];
    int second = (start + random(1, degrees)) % degrees;
    int third = (second + (random(2) ? 1 : degrees - 1)) % degrees;
    int landing = random(2) ? start : (start == 0 ? supportDegree : 0);
    motifs[i] = {{uint8_t(start), uint8_t(second), uint8_t(third), uint8_t(landing)},
                 {uint8_t(random(1, 4)), uint8_t(random(1, 4)), uint8_t(random(1, 4)), 2}};
  }
  motifOctave = random(firstOctave, highestOctave + 1);
  phraseOctave = motifOctave;
  nextMotif = motifIndex = 0;
  stepsUntilMotifNote = random(2, 6);
  stepsUntilBlip = 2;
}

void MelodyVoice::playStep(bool accented) {
  if (stepsUntilMotifNote > 0) --stepsUntilMotifNote;
  if (!motifCount || (motifIndex == 0 && stepsUntilMotifNote > 2)) {
    if (stepsUntilBlip > 0) --stepsUntilBlip;
    if (accented && stepsUntilBlip == 0) {
      playNote(random(scale->size), random(firstOctave, highestOctave + 1), 2);
      int delayHalfSeconds = motifCount ? random(3, 7) : 2 * random(2, 5);
      stepsUntilBlip = 1 + delayHalfSeconds * bpm / 60;
    }
  }
  if (!motifCount || stepsUntilMotifNote > 0 || (motifIndex == 0 && !accented)) {
    return;
  }
  // Start on a kick or snare, then follow the phrase rhythm across the drum pattern.
  const Motif &motif = motifs[nextMotif];
  int spacing = motif.spacings[motifIndex];
  playNote(motif.degrees[motifIndex], phraseOctave, spacing);
  if (++motifIndex < 4) {
    stepsUntilMotifNote = spacing;
    return;
  }
  motifIndex = 0;
  nextMotif = (nextMotif + 1) % motifCount;
  stepsUntilMotifNote = 4 + random(5, 12) * bpm / 30;
  stepsUntilBlip = random(2, 5);
  phraseOctave = motifOctave;
  if (firstOctave < highestOctave && random(4) == 0) {
    phraseOctave += motifOctave == highestOctave ? -1 : 1;
  }
}

int MelodyVoice::sample(uint32_t attackLength) {
  if (!remaining) return 0;
  int attack = int(min(attackLength, duration - remaining) * 256 / attackLength);
  int decay = int(remaining * 256 / duration);
  --remaining;
  return osc.sample() * attack / 256 * decay / 256 * decay / 256;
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
  lead.randomize(tonic, 1, 3, random(4), 1);
  bass.randomize(30 + (tonic - 30) % 12, 0, 0, random(2), 0);
  drumStep = 0;
  beatRemaining = 0;
  randomizeDrumBar();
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
  static bool changing = false;
  if (pressed()) changing = true;
  for (int i = 0; i < 64; i++) {
    if (++gainDivider >= 32) {
      gainDivider = 0;
      if (changing && --gain <= 0) { gain = 0; newScene(); changing = false; }
      else if (!changing && gain < 2048) ++gain;
    }
    if (!beatRemaining) {
      int step = drumStep;
      if (kickPattern[step]) kickEnvelope = kickLength;
      if (snarePattern[step]) snareEnvelope = snareLength;
      if (hatPattern[step]) hatEnvelope = rate * 35 / 1000;
      const bool accented = kickPattern[step] || snarePattern[step];
      lead.playStep(accented);
      bass.playStep(accented);
      beatRemaining = beat / 2;
      if (++drumStep == stepsPerBar) {
        drumStep = 0;
        randomizeDrumBar();
      }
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
