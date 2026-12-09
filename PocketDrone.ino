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
};
Osc root, fifth, color, lead, swell, colorSwell, kickDrum, snareA, snareB, hatA, hatB, hatC;
uint32_t beat, remaining, duration, beatRemaining = 0, drumBeat = 0;
uint32_t kickEnvelope = 0, snareEnvelope = 0, hatEnvelope = 0;
uint32_t kickLength, snareLength;
bool kickPattern[8], snarePattern[8], hatPattern[8];
int tonic, mode, bpm;
int kickNote, snareNoteA, snareNoteB, hatNoteA, hatNoteB, hatNoteC;
const int scales[2][5] = {{0,2,4,7,9},{0,3,5,7,10}};
struct Motif {
  uint8_t degrees[4];
  uint8_t spacings[4];
};
Motif motifs[4];
int motifCount, nextMotif, motifIndex, motifOctave, phraseOctave;
int stepsUntilMotifNote, stepsUntilBlip;
float hz(int midi) { return 440 * exp2f((midi - 69) / 12.0f); }

void randomizeDrumBar() {
  for (int step = 0; step < 8; step++) {
    kickPattern[step] = step == 0 || random(100) < (step % 2 ? 16 : 42);
    snarePattern[step] = (step == 2 || step == 6) ? random(100) < 78 :
                         (step % 2 && random(100) < 12);
    hatPattern[step] = random(100) < (step % 2 ? 48 : 78);
  }
  snarePattern[2] = true;
  snarePattern[6] = random(100) < 82;
}

void playLeadNote(int degree, int octave, int spacing) {
  lead.tune(hz(tonic + 12 * octave + scales[mode][degree]));
  duration = min(uint32_t(rate * 7 / 10), (beat / 2) * spacing * 7 / 8);
  remaining = duration;
}

void randomizeMelody() {
  motifCount = random(5);
  uint8_t starts[] = {0, 1, 2, 3, 4};
  for (int i = 0; i < motifCount; ++i) {
    // Give each phrase a different first note and generate the rest in scale degrees.
    int pick = random(5 - i);
    int start = starts[pick];
    starts[pick] = starts[4 - i];
    int second = (start + random(1, 5)) % 5;
    int third = (second + (random(2) ? 1 : 4)) % 5;
    int landing = random(2) ? start : (start == 0 ? 2 : 0);
    motifs[i] = {{uint8_t(start), uint8_t(second), uint8_t(third), uint8_t(landing)},
                 {uint8_t(random(1, 4)), uint8_t(random(1, 4)), uint8_t(random(1, 4)), 2}};
  }
  motifOctave = random(1, 4);
  phraseOctave = motifOctave;
  nextMotif = motifIndex = 0;
  stepsUntilMotifNote = random(2, 6);
  stepsUntilBlip = 2;
}

void playMelodyStep(bool accented) {
  if (stepsUntilMotifNote > 0) --stepsUntilMotifNote;
  if (!motifCount || (motifIndex == 0 && stepsUntilMotifNote > 2)) {
    if (stepsUntilBlip > 0) --stepsUntilBlip;
    if (accented && stepsUntilBlip == 0) {
      playLeadNote(random(5), random(1, 4), 2);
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
  playLeadNote(motif.degrees[motifIndex], phraseOctave, spacing);
  if (++motifIndex < 4) {
    stepsUntilMotifNote = spacing;
    return;
  }
  motifIndex = 0;
  nextMotif = (nextMotif + 1) % motifCount;
  stepsUntilMotifNote = 4 + random(5, 12) * bpm / 30;
  stepsUntilBlip = random(2, 5);
  phraseOctave = motifOctave;
  if (random(4) == 0) phraseOctave += (motifOctave == 3 ? -1 : 1);
}

void newScene() {
  tonic = 36 + random(12);
  mode = random(2);
  bpm = random(48, 241);
  beat = rate * 60 / bpm;
  kickLength = min(uint32_t(rate / 5), beat / 2);
  snareLength = min(uint32_t(rate * 16 / 100), beat / 2);
  kickEnvelope = snareEnvelope = hatEnvelope = 0;
  root.tune(hz(tonic));
  fifth.tune(hz(tonic + 7));
  color.tune(hz(tonic + (mode ? 3 : 4) + 12));
  kickNote = random(48, 97);
  snareNoteA = random(120, 221); snareNoteB = random(230, 361);
  hatNoteA = random(4600, 6201); hatNoteB = random(6500, 8101); hatNoteC = random(8400, 10001);
  kickDrum.tune(kickNote);
  snareA.tune(snareNoteA); snareB.tune(snareNoteB);
  hatA.tune(hatNoteA); hatB.tune(hatNoteB); hatC.tune(hatNoteC);
  root.shape = random(4);
  fifth.shape = random(4);
  color.shape = random(4);
  lead.shape = random(4);
  randomizeMelody();
  float randomAmount = random(1000) / 1000.0f;
  float fasterTempoBias = 1.0f + (bpm - 48) / 46.0f;
  int swellSeconds = 24 + int(52.0f * powf(randomAmount, fasterTempoBias));
  swell.tune(1.0f / swellSeconds);
  swell.phase = 0xc0000000u;
  colorSwell.tune(1.0f / random(18, 43));
  colorSwell.phase = 0x40000000u;
  remaining = 0;
  drumBeat = 0;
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
      int step = drumBeat % 8;
      if (kickPattern[step]) kickEnvelope = kickLength;
      if (snarePattern[step]) snareEnvelope = snareLength;
      if (hatPattern[step]) hatEnvelope = rate * 35 / 1000;
      playMelodyStep(kickPattern[step] || snarePattern[step]);
      beatRemaining = beat / 2;
      ++drumBeat;
      if (step == 7) randomizeDrumBar();
    }
    // Short attack, then a plucked decay and a little space before the next note.
    int melody = 0;
    if (remaining) {
      int attack = min(uint32_t(256), duration - remaining);
      int decay = int(remaining * 256 / duration);
      melody = lead.sample() * attack / 256 * decay / 256 * decay / 256;
      --remaining;
    }
    int breath = (32768 + swell.sample()) / 256;
    int colorBreath = (32768 + colorSwell.sample()) / 256;
    int drone = (root.sample() / 3 + fifth.sample() / 5) * breath / 256;
    drone += color.sample() / 6 * colorBreath / 256;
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
    int16_t out = (drone / 12 + melody / 32 + drums) * gain / 2048;
    audio.write16(out, out);
    --beatRemaining;
  }
}
