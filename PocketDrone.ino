#include <Arduino.h>
#include <I2S.h>
#include <pico/rand.h>
#include <math.h>
#include <algorithm>
#include "PicoVoice.h"
#include "PicoSound.h"

using pocket_sound::rate;
using pocket_sound::Osc;

I2S audio(OUTPUT);
constexpr int button = 15;
pocket_voice::Voice<rate> singer(pocket_sound::waves[0]);
pocket_sound::Drums kit;
pocket_sound::Space space;
Osc droneTones[3], droneSwells[3], padA, padB;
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
constexpr int maxMotifSteps = 10 * maxMotifBars;
constexpr int maxLeadNotes = 4 + 2 * maxMotifBars;
constexpr int maxSections = 2 * maxMotifs + 1;

struct PhraseNote {
  uint8_t degree;
  uint8_t spacing;  // Zero means a rest.
};

struct Bar {
  uint16_t kicks, snares, hats;
  uint8_t third, fifth;
  void randomize();
  void harmonize(uint8_t degree);
};

struct Motif {
  uint8_t length;
  PhraseNote lead[maxMotifSteps], bass[maxMotifSteps];
  Bar measures[maxMotifBars];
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

void Bar::harmonize(uint8_t degree) {
  const int root = scale->notes[degree];
  auto closest = [root](int target, int avoid) {
    int best = 24;
    uint8_t selected = 0;
    for (uint8_t i = 0; i < scale->size; ++i) {
      const int interval = (scale->notes[i] + 12 - root) % 12;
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
  fifth = closest(14, (scale->notes[third] + 12 - root) % 12);
}

void Bar::randomize() {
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
      int next = degrees[i - 1] + jump * (random(100) < 63 ? direction : -direction);
      if (next < 0 || next >= scale->size) next = 2 * degrees[i - 1] - next;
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
    measures[bar].randomize();
  }
  int melodyIndex = 0;
  for (int i = 0; i < bassCount; ++i) {
    const int step = bassPositions[i];
    while (melodyIndex + 1 < count && positions[melodyIndex + 1] <= step) ++melodyIndex;
    const int end = i + 1 < bassCount ? bassPositions[i + 1] : length;
    Bar &bar = measures[step / stepsPerBar];
    const int position = step % stepsPerBar;
    uint8_t degree = degrees[melodyIndex];
    if (!position) bar.harmonize(degree);
    else if ((meter->pulses >> position) & 1) degree = bar.fifth;
    bass[step] = {degree, uint8_t(end - step)};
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
  return osc.sample() * attack / 256 * decay / 256 * (128 + decay / 2) / 256;
}

void playSongStep(bool allowLyrics) {
  const Section &section = sections[sectionIndex];
  const Motif &motif = motifs[section.motif];
  const Bar &bar = motif.measures[sectionStep / stepsPerBar];
  const int position = sectionStep % stepsPerBar;
  const uint16_t bit = 1u << position;
  const bool pulse = meter->pulses & bit;
  const bool stripped = section.motif == 0 && sectionIndex > 0 && sectionIndex + 1 < sectionCount;
  const bool kick = stripped ? position == 0 : (bar.kicks & bit) != 0;
  const bool snare = !stripped && (bar.snares & bit);
  const bool hat = (bar.hats & bit) && (!stripped || sectionStep >= stepsPerBar);
  kit.trigger(kick, snare, hat, pulse, !position);
  if (!position) {
    barFrame = 0;
    padA.tune(hz(tonic + 12 + scale->notes[bar.third]) * 0.997116f);
    padB.tune(hz(tonic + 12 + scale->notes[bar.fifth]) * 1.002892f);
  }
  const int offset = position % 2 ? -swing : swing;
  beatRemaining = int(beat / 2) + offset;
  auto span = [offset](int spacing) {
    return uint32_t(int(beat / 2) * spacing + (spacing % 2 ? offset : 0)) * 15 / 16;
  };

  const PhraseNote &leadNote = motif.lead[sectionStep];
  const int octave = tonic + 12 * section.octave < 55 ? section.octave + 1 : section.octave;
  if (leadNote.spacing) {
    const int note = tonic + octave * 12 + scale->notes[leadNote.degree];
    const int peak = (pulse ? 256 : 195) - max(0, note - 72) * 4;
    lead.playNote(leadNote.degree, octave, min(uint32_t(rate * 6 / 5), span(leadNote.spacing)), peak);
  } else if (sectionStep == section.fillStep && (kick || snare)) {
    lead.playNote(section.fillDegree, octave, beatRemaining * 3 / 4, 160);
  }
  const PhraseNote &bassNote = motif.bass[sectionStep];
  if (bassNote.spacing) {
    bass.playNote(bassNote.degree, 0, min(uint32_t(rate * 3 / 2), span(bassNote.spacing)), position ? 195 : 256);
  }

  if (allowLyrics && !framesUntilLyric && !singer.active() && pulse) {
    uint8_t degrees[maxLeadNotes];
    uint8_t count = 0;
    for (uint8_t step = 0; step < motif.length; ++step) {
      if (motif.lead[step].spacing) degrees[count++] = motif.lead[step].degree;
    }
    const uint32_t duration = singer.start(beat, bpm >= 168, tonic, scale->notes, degrees, count, get_rand_32());
    framesUntilLyric = max(uint32_t(random(18, 31) * rate), duration + rate * 13 / 2);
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
  space.reset(beat);
  padA.shape = 1;
  padB.shape = 2;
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
    constexpr float detune[] = {1.0f, 0.997692f, 1.002892f};
    droneTones[i].tune(hz(tonic + intervals[i]) * detune[i]);
    droneTones[i].shape = 1 + random(4);
    float variation = random(1000) / 1000.0f;
    int swellSeconds = minimumSwell[i] + int(swellRange[i] * powf(variation, fasterTempoBias));
    droneSwells[i].tune(1.0f / swellSeconds);
    droneSwells[i].phase = uint32_t(random(65536)) << 16;
  }
  kit.reset(beat);
  lead.reset(tonic, 1 + random(4));
  bass.reset(29 + (tonic - 29) % 12, 1 + random(2));
  randomizeSong();
  swing = meter->denominator == 4 ? beat / 2 * random(5, 12) / 100 : 0;
  singer.stop();
  framesUntilLyric = random(6 * rate, 20 * rate + 1);
  uint32_t firstPassSteps = 0;
  for (int i = 0; i < sectionCount; ++i) firstPassSteps += motifs[sections[i].motif].length;
  framesPerBar = stepsPerBar * (beat / 2);
  const uint32_t earliestBar = max(firstPassSteps / stepsPerBar, (300 * rate + framesPerBar - 1) / framesPerBar);
  const uint32_t latestBar = 900 * rate / framesPerBar;
  framesUntilSongChange = random(earliestBar, latestBar + 1) * framesPerBar;
  beatRemaining = 0;
}

enum class ButtonEvent { None, Tap, Pause, Resume };

struct PlaybackButton {
  ButtonEvent update(uint32_t now, bool paused) {
    constexpr uint32_t debounceMs = 25;
    constexpr uint32_t holdMs = 700;
    // Reading BOOTSEL briefly pauses flash access, so poll outside the sample loop.
    if (now - lastPoll >= 8) {
      lastPoll = now;
      const bool down = digitalRead(button) == LOW || BOOTSEL;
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
        } else if (!consumed) {
          return ButtonEvent::Tap;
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
  pinMode(button, INPUT_PULLUP);
  pinMode(22, OUTPUT);
  digitalWrite(22, LOW);
  pocket_sound::buildWaves();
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
  static int volume = 80;
  static int outputGain = volumeLevel(80), targetGain = volumeLevel(80);
  static uint8_t gainDivider = 0;
  static uint8_t fadeInterval = 32;
  static bool changing = false, paused = false;
  static PlaybackButton playbackButton;
  static TapSequence taps;
  static VolumeBeep volumeBeep;
  const uint32_t now = millis();
  const auto event = playbackButton.update(now, paused);
  if (event == ButtonEvent::Pause || event == ButtonEvent::Resume) {
    paused = event == ButtonEvent::Pause;
    taps = {};
  }
  // Let an in-progress press resolve before committing a pending single tap.
  const auto action = !paused && !playbackButton.isDown()
      ? taps.update(event == ButtonEvent::Tap, now) : TapAction::None;
  if (action == TapAction::Randomize) {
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
  const int wantedGain = paused ? 0 : targetGain;
  for (int i = 0; i < 64; i++) {
    if (outputGain != wantedGain) outputGain += outputGain < wantedGain ? 1 : -1;
    if (paused && outputGain == 0) {
      audio.write16(0, 0);
      continue;
    }
    if (!paused && ++gainDivider >= fadeInterval) {
      gainDivider = 0;
      if (changing && --gain <= 0) { gain = 0; newScene(); changing = false; }
      else if (!changing && gain < 2048) ++gain;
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
    constexpr int droneLevels[] = {24, 18, 13};
    int drone = 0;
    for (int layer = 0; layer < 3; ++layer) {
      const int breath = 48 + (32768 + droneSwells[layer].sample()) * 208 / 65536;
      drone += droneTones[layer].sample() * breath * droneLevels[layer] / (256 * 1024);
    }
    const int swell = min(barFrame, framesPerBar - barFrame) * 512 / framesPerBar;
    ++barFrame;
    const int padLevel = swell * (512 - swell) / 256;
    const int a = padA.sample() * padLevel / (256 * 46);
    const int b = padB.sample() * padLevel / (256 * 46);
    const int melody = lead.sample(384) / 20;
    const int voice = singer.sample();
    const int dry = drone + melody + bass.sample(512) / 15 + kit.sample() + voice;
    int left = dry + a + b / 2;
    int right = dry + b + a / 2;
    space.process(melody, (a + b + voice) / 3, left, right);
    const int combinedGain = gain * outputGain / volumeScale;
    const int cue = volumeBeep.sample();
    audio.write16(constrain(left * combinedGain / 2048 + cue, -32768, 32767),
                  constrain(right * combinedGain / 2048 + cue, -32768, 32767));
    --beatRemaining;
  }
}
