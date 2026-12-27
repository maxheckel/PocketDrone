#pragma once

#include <Arduino.h>
#include <algorithm>
#include <math.h>

namespace pocket_sound {
constexpr int rate = 32000;
// Consecutive triples are related waveform families. Generated voices have
// dedicated slots so the singer, drums and backing instruments never change.
enum Wave : uint8_t {
  Sine, Triangle, Flute,
  Square, Clarinet, Pipe,
  Sawtooth, Pulse, Brass,
  Drawbar, Organ, Choir,
  Reed, StringTone, Vowel,
  Glass, Tine, Chime,
  presetCount, CustomLead = presetCount, CustomLeadEdge, CustomAnswer, CustomAnswerEdge,
  CustomBass, CustomBassEdge, CustomKeys, CustomKeysEdge, CustomDrone, CustomShadow, CustomSinger, waveCount
};
using WaveData = int16_t[1024];

inline uint8_t related(int shape) { return (shape / 3) * 3 + random(3); }

inline uint8_t chooseTone(bool bass, int a, int b = -1, int c = -1, int d = -1) {
  constexpr uint8_t lows[] = {Sine, Triangle, Square, Clarinet, Sawtooth, Pulse, Brass, Drawbar, Reed, StringTone, Glass, Tine};
  uint8_t pool[presetCount];
  int count = 0;
  for (int i = 0; i < (bass ? int(sizeof(lows)) : int(presetCount)); ++i) {
    const int shape = bass ? lows[i] : i;
    bool skip = false;
    for (int avoid : {a, b, c, d}) {
      if (avoid >= 0 && avoid / 3 == shape / 3) skip = true;
    }
    if (!skip) pool[count++] = shape;
  }
  return pool[random(count)];
}

template<size_t harmonics>
constexpr void fillWave(WaveData &wave, const WaveData &sine, const float (&partials)[harmonics], float *half) {
  // Sine harmonics have odd symmetry. Compute half a cycle once per patch.
  float peak = 0;
  for (int i = 1; i < 512; ++i) {
    float value = 0;
    for (size_t h = 1; h <= harmonics; ++h) value += partials[h - 1] * sine[i * h % 1024];
    half[i] = value;
    peak = fmaxf(peak, fabsf(value));
  }
  const float scale = 32767 / peak;
  for (int i = 1; i < 512; ++i) {
    const int value = lroundf(half[i] * scale);
    wave[i] = value;
    wave[1024 - i] = -value;
  }
}

template<size_t count>
constexpr void fillPresets(WaveData (&bank)[count], float *half) {
  static_assert(count >= presetCount);
  // Keep a pure sine for tuning, the singer, volume cues and slow modulation.
  for (int i = 0; i < 1024; ++i) bank[Sine][i] = lroundf(32767 * sinf(i * TWO_PI / 1024));
  // Up to eight harmonics stay below Nyquist even for MIDI 94.
  constexpr float partials[][8] = {
    {1, 0, -0.18f, 0, 0.05f, 0, -0.02f},  // triangle
    {1, 0.23f, 0.04f, 0, -0.05f},  // flute
    {1, 0, 0.42f, 0, 0.22f, 0, 0.12f},  // square
    {1, 0.035f, 0.86f, 0, -0.26f, 0, 0.12f},  // clarinet
    {1, 0, -0.56f, 0, 0.28f, 0, -0.14f},  // pipe
    {1, 0.54f, 0.32f, 0.22f, 0.16f, 0.11f, 0.08f, 0.05f},  // sawtooth
    {1, 0.72f, 0.19f, -0.21f, -0.24f, -0.11f, 0.04f, 0.1f},  // pulse
    {1, 0.84f, 0.65f, 0.55f, 0.4f, 0.28f, 0.18f, 0.12f},  // brass
    {1, 0.82f, 0, -0.28f, 0, 0.16f},  // drawbar
    {0.66f, 1, 0, 0.45f, 0, 0, 0, 0.1f},  // organ
    {0.74f, 1, -0.14f, 0, 0, 0.32f, 0, -0.21f},  // choir
    {0.8f, -0.24f, 0.73f, 0.21f, 0, -0.12f},  // reed
    {1, -0.53f, 0.08f, 0.33f, -0.24f, 0.19f, 0.22f, -0.13f},  // string
    {0.88f, 0.14f, -0.21f, 0.92f, 0.46f, 0, -0.14f},  // vowel
    {1, 0.08f, 0, 0, 0.42f, 0, 0, 0.19f},  // glass
    {1, 0, 0, -0.11f, 0, 0.12f, 0.58f},  // tine
    {0.82f, 0, -0.16f, 0.53f, 0, -0.09f, 0, 0.51f},  // chime
  };
  static_assert(sizeof(partials) / sizeof(partials[0]) == presetCount - 1);
  for (int shape = 1; shape < presetCount; ++shape) fillWave(bank[shape], bank[Sine], partials[shape - 1], half);
}

// On the original ESP32 the radio shares internal RAM with the synth.
// Bake only the fixed shapes into flash. The per-song patches stay writable.
inline float waveScratch[512];
#if defined(ARDUINO_ARCH_ESP32)
struct WaveBank {
  struct Presets {
    WaveData data[presetCount]{};
    constexpr Presets() {
      float scratch[512]{};
      fillPresets(data, scratch);
    }
  };
  WaveData patches[waveCount - presetCount];
  const WaveData &operator[](int shape) const {
    static constexpr Presets presets{};
    return shape < presetCount ? presets.data[shape] : patches[shape - presetCount];
  }
};
inline WaveBank waves;
inline void buildWaves() {}
inline WaveData &patch(int shape) { return waves.patches[shape - presetCount]; }
#else
inline WaveData waves[waveCount];
inline void buildWaves() { fillPresets(waves, waveScratch); }
inline WaveData &patch(int shape) { return waves[shape]; }
#endif

template<size_t harmonics>
inline void buildWave(int shape, const float (&partials)[harmonics]) {
  fillWave(patch(shape), waves[Sine], partials, waveScratch);
}

enum Articulation : uint8_t { Snap, Sustained, Bloom, Ring, styleCount };

// Generate the spectrum at song change. Only table lookups are needed during playback.
inline void randomPartials(float (&partials)[8], int style = -1, bool bass = false) {
  const int focus = random(bass || style < 0 ? 2 : 3, bass ? 6 : 9);
  const float brightness = random(320, 1001) * 0.001f;
  const float rolloff = random(350, 1701) * 0.001f;
  const float even = random(1001) * 0.001f;
  partials[0] = bass ? 1.0f : random(style < 0 ? 720 : 550, 1001) * 0.001f;
  for (int h = 2; h <= 8; ++h) {
    const float roll = random(1001) * 0.001f;
    float weight;
    if (style == Snap) weight = (0.18f + 0.27f * roll) * powf(2.0f / h, 2.6f);
    else if (style == Sustained) weight = h % 2 ? (0.58f + 0.52f * roll) * powf(3.0f / h, rolloff) : 0.08f * roll;
    else if (style == Bloom) weight = (0.49f + 0.46f * roll) * powf(2.0f / h, 0.45f + 0.6f * even);
    else if (style == Ring) weight = h == focus ? 0.7f + 0.45f * roll : 0.13f * roll;
    else {
      weight = 0.65f * roll * powf(2.0f / h, rolloff) * (h % 2 ? 1 - even : even);
      weight = brightness * (weight + (h == focus ? 0.8f : 0.0f));
    }
    partials[h - 1] = (random(2) ? weight : -weight) * (bass ? 0.82f : 1.0f);
  }
}

inline void generateWave(int shape) {
  float partials[8];
  randomPartials(partials);
  buildWave(shape, partials);
}

struct Osc {
  uint32_t phase = 0, step = 0;
  uint8_t shape = 0;
  void tune(float hz) { step = uint32_t(hz * (4294967296.0f / rate)); }
  int sample() {
    phase += step;
    return waves[shape][phase >> 22];
  }
};

template<int length>
struct Reflection {
  int16_t samples[length];
  int index, tone;

  void reset() {
    std::fill_n(samples, length, 0);
    index = tone = 0;
  }

  void push(int input, int halfSum) {
    const int reflected = halfSum - tone;
    tone += (samples[index] - tone) / 2;
    samples[index] = constrain(input + reflected * 25 / 32, -32768, 32767);
    if (++index == length) index = 0;
  }
};

// These sends are fed by the pitched instruments only. Their envelopes
// close before the existing echoes and room reflections finish decaying.
struct Sends {
  int delay = 0, room = 0, dotted = 0;
};

struct BarEffects {
  enum Kind { Phaser, Wah, Delay, Reverb, Chorus, Dotted, Tremolo };
  int kind;
  uint32_t nextBar, frame, length, phase, step;
  float depth, fadeRate, low, band, memory[4];
  bool reverse, chill;
  int16_t chorus[1024];

  void reset(bool relaxed = false) {
    chill = relaxed;
    kind = -1;
    frame = length = 0;
    nextBar = random(2, 4);
  }

  void downbeat(uint32_t bar, uint32_t frames, int pulses) {
    if (bar != nextBar) return;
    // On a gentle track favor the spatial effects, never the same one twice.
    uint8_t choices[12];
    int count = 0;
    for (auto fx : {Phaser, Wah, Delay, Reverb, Chorus, Dotted, Tremolo}) {
      if (fx != kind) choices[count++] = fx;
    }
    if (chill) {
      for (auto fx : {Chorus, Chorus, Dotted, Tremolo, Reverb}) {
        if (fx != kind) choices[count++] = fx;
      }
    }
    kind = choices[random(count)];
    const int bars = random(1, 3) * (kind >= Chorus ? 2 : 1);
    nextBar += bars + random(2, 6);
    frame = phase = 0;
    length = frames * bars;
    depth = random(450, 701) * (kind >= Chorus ? .001f : .00035f);
    const int speeds[] = {1, 2, pulses};
    int cycles = kind == Wah ? bars * speeds[random(3)] : 1;
    if (kind == Chorus || kind == Tremolo) {
      const float period = (kind == Chorus ? 4.9f : 3.2f) * rate;
      cycles = max(1, int(length / period + .5f));
    }
    fadeRate = (kind == Tremolo ? 4.0f * cycles : 8.0f) / length;
    step = uint32_t(4294967296.0f * cycles / length);
    reverse = random(2);
    low = band = 0;
    std::fill_n(memory, 4, 0.0f);
    if (kind == Chorus) std::fill_n(chorus, 1024, 0);
  }

  // Fractional delay reads at 1/256 sample resolution. The two sides
  // drift in opposite directions so the center image stays in tune.
  int voice(int delay) const {
    const int i = (frame - (delay >> 8)) & 1023;
    return chorus[i] + ((chorus[(i - 1) & 1023] - chorus[i]) * (delay & 255) >> 8);
  }

  void process(int tune, int backing, int drone, int &left, int &right, Sends &send) {
    if (frame >= length) return;
    const float edge = fminf(1, min(frame, length - frame) * fadeRate);
    const float gain = depth * edge * edge * (3 - 2 * edge);
    ++frame;
    const int signal = tune + backing + drone;
    if (kind == Delay) {
      send.delay = int(gain * signal);
      return;
    }
    if (kind == Reverb) {
      send.room = int(gain * 1.7f * signal);
      return;
    }
    if (kind == Dotted) {
      send.dotted = int(gain * 1.62f * tune);
      return;
    }
    phase += step;
    const int i = phase >> 22;
    const auto &sine = waves[Sine];
    if (kind == Chorus) {
      // Interpolate the LFO as well as the audio to avoid pitch steps.
      const int frac = (phase >> 14) & 255;
      const int lfo = sine[i] + ((sine[(i + 1) & 1023] - sine[i]) * frac >> 8);
      const int offset = (reverse ? -48 : 48) * lfo >> 7;
      low += .5f * (tune + backing - low);
      chorus[frame & 1023] = constrain(int(low), -32768, 32767);
      const float trim = gain * .23f * (tune + backing);
      left += int(gain * .32f * voice(448 * 256 + offset) - trim);
      right += int(gain * .32f * voice(640 * 256 - offset) - trim);
      return;
    }
    if (kind == Tremolo) {
      const float level = gain * (tune + backing) / 32768;
      const float pan = level * .64f * (reverse ? -sine[i] : sine[i]);
      const float dip = level * .13f * (32768 - sine[(2 * i + 256) & 1023]);
      left -= int(dip + pan);
      right += int(pan - dip);
      return;
    }
    const float sweep = 0.5f + (reverse ? 1 : -1) * sine[(i + 256) & 1023] / 65536.0f;
    int color;
    if (kind == Wah) {
      const float freq = 0.065f + 0.38f * sweep;
      low += freq * band;
      band += freq * (signal - low - 0.52f * band);
      color = int(gain * (0.86f * band - 0.62f * signal));
    } else {
      float filtered = signal;
      const float coefficient = 0.96f - 0.40f * sweep;
      for (float &state : memory) {
        const float out = state - coefficient * filtered;
        state = filtered + coefficient * out;
        filtered = out;
      }
      color = int((filtered - signal) * gain * 0.5f);
    }
    left += color;
    right += color;
  }
};

// The two echo lines share the original RAM budget. Filter before writing
// at 16 kHz (ordinary repeats) and 8 kHz (dotted), interpolate on playback.
struct DottedEcho {
  int16_t samples[rate * 27 / 64];  // Three dotted eighths at 80 BPM.
  int tap, index, remaining, tone, smooth, second, third, prevL, prevR, nextL, nextR;

  void reset(int beat) {
    tap = beat * 3 / 16;
    std::fill_n(samples, tap * 3, 0);
    index = remaining = tone = smooth = second = third = prevL = prevR = nextL = nextR = 0;
  }

  void process(const Sends &send, int phase, int &left, int &right) {
    // Let all three taps and the filters drain, then skip this path entirely.
    if (send.dotted) remaining = 3 * tap * 4 + 128;
    if (!remaining) return;
    --remaining;
    tone = (2 * tone + send.dotted) / 3;
    smooth = (2 * smooth + tone) / 3;
    if (!phase) {
      const int first = samples[index < tap ? index + 2 * tap : index - tap];
      second = (second + 2 * samples[index < 2 * tap ? index + tap : index - 2 * tap]) / 3;
      third = (third + samples[index]) / 2;
      samples[index] = constrain(smooth, -32768, 32767);
      if (++index == tap * 3) index = 0;
      prevL = nextL;
      prevR = nextR;
      // Left, right, left, with increasingly dark, quiet repeats.
      nextL = (first * 31 + second * 4 + third * 10) / 256;
      nextR = (first * 6 + second * 18 + third * 2) / 256;
    }
    left += prevL + (nextL - prevL) * phase / 4;
    right += prevR + (nextR - prevR) * phase / 4;
  }
};

struct Space {
  void reset(int beat) {
    // Halve slow beats so both lines can hold the longest echo.
    if (beat > rate * 3 / 4) beat /= 2;
    dotted.reset(beat);
    shortTap = beat * random(2, 5) / 8;
    mix = random(2, 7);
    length = beat * 5 / 8;
    std::fill_n(echo, length, 0);
    index = filtered = phase = feedback = wetL = wetR = 0;
    a.reset();
    b.reset();
    c.reset();
    d.reset();
  }

  void process(int melody, int ambience, int &left, int &right, const Sends &send) {
    int l = wetL, r = wetR;
    if (!(phase & 1)) {
      const int early = echo[index < shortTap ? index + length - shortTap : index - shortTap];
      const int late = echo[index];
      feedback = late / 5;
      wetL = (early * 4 + late) * mix / 128;
      wetR = (late * 4 + early) * mix / 128;
      l = (l + wetL) / 2;
      r = (r + wetR) / 2;
    }
    const int extra = send.delay ? send.delay * 27 / (mix * 4) : 0;
    filtered += (melody + extra + feedback - filtered) / 3;
    if (!(phase & 1)) {
      echo[index] = constrain(filtered, -32768, 32767);
      if (++index == length) index = 0;
    }
    dotted.process(send, phase, left, right);
    phase = (phase + 1) & 3;
    left += l + (a.tone + c.tone) / 9;
    right += r + (b.tone + d.tone) / 9;

    const int input = melody + (l + r) / 2 + ambience + send.room;
    const int halfSum = (a.tone + b.tone + c.tone + d.tone) / 2;
    a.push(input, halfSum);
    b.push(input, halfSum);
    c.push(input, halfSum);
    d.push(input, halfSum);
  }

 private:
  int16_t echo[rate * 15 / 32];
  int index, filtered, shortTap, length, mix, phase, feedback, wetL, wetR;
  DottedEcho dotted;
  Reflection<1153> a;
  Reflection<1451> b;
  Reflection<1789> c;
  Reflection<2137> d;
};
}  // namespace pocket_sound
