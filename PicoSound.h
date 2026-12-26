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
  presetCount, CustomLead = presetCount, CustomAnswer, CustomLeadEdge,
  CustomBass, CustomBassEdge, CustomDrone, CustomShadow, CustomSinger, waveCount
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
// Bake only the fixed shapes into flash. The eight per-song patches stay writable.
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
inline void generateWave(int shape, int style = -1, bool bass = false) {
  const int focus = random(bass || style < 0 ? 2 : 3, bass ? 6 : 9);
  const float brightness = random(320, 1001) * 0.001f;
  const float rolloff = random(350, 1701) * 0.001f;
  const float even = random(1001) * 0.001f;
  float partials[8] = {bass ? 1.0f : random(style < 0 ? 720 : 550, 1001) * 0.001f};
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

struct Drums {
  void reset(int beat) {
    kick.tune(random(42, 76));
    snare.tune(random(130, 265));
    snareTone = random(2, 11);
    baseStep = kick.step;
    kickLength = min(beat * 2 / 5, int(random(3500, 9001)) * 2 / 3);
    snareLength = min(beat * 2 / 5, int(random(2100, 5401)) * 3 / 5);
    hatLength = random(620, 2401) * 2 / 3;
    noiseState = random(1, 0x7fffffff);
    kickLeft = snareLeft = hatLeft = 0;
    low = mid = previous = 0;
  }

  void trigger(bool hitKick, bool hitSnare, bool hitHat, bool pulse, bool downbeat) {
    if (hitKick) {
      kickLeft = kickLength;
      kick.phase = 0;
      kickPeak = downbeat ? 256 : pulse ? 205 : 155;
    }
    if (hitSnare) {
      snareLeft = snareLength;
      snare.phase = 0;
      snarePeak = pulse ? 155 : 85;
    }
    if (hitHat) {
      hatLeft = hatLength;
      hatPeak = pulse ? 180 : 124;
    }
  }

  int sample() {
    int out = 0;
    if (kickLeft) {
      const int sweep = max(0, 832 - (kickLength - kickLeft)) / 4;
      kick.step = baseStep + (baseStep / 32768) * sweep * sweep;
      const int level = kickLeft-- * 256 / kickLength;
      out = (kick.sample() * level / 256) * level * kickPeak / (9 * 65536);
    }
    if (snareLeft || hatLeft) {
      noiseState = 1664525u * noiseState + 1013904223u;
      const int noise = int(noiseState >> 16) - 32768;
      if (snareLeft) {
        mid += (noise - mid) / 2;
        low += (mid - low) / 5;
        const int body = snare.sample() * snareTone / 192 + (mid - low) * (14 - snareTone) / 96;
        const int level = snareLeft-- * 256 / snareLength;
        out += (body * level / 256) * level * snarePeak / 65536;
      }
      if (hatLeft) {
        const int hiss = (noise - previous) / 54;
        const int level = hatLeft-- * 256 / hatLength;
        out += (hiss * level / 256) * level * hatPeak / 65536;
      }
      previous = noise;
    }
    return out;
  }

 private:
  Osc kick, snare;
  uint32_t baseStep, noiseState;
  int kickLength, snareLength, hatLength, snareTone;
  int kickPeak, snarePeak, hatPeak;
  int kickLeft, snareLeft, hatLeft;
  int low, mid, previous;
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

// One effect for one or two whole bars. Reuse the existing stereo delay and
// reverb lines as sends so tails survive the fade without extra audio buffers.
struct BarEffects {
  enum Kind { Phaser, Wah, Delay, Reverb, kinds };
  int kind;
  uint32_t nextBar, frame, length, cycles;
  float depth, low, band, memory[4];
  bool reverse;

  void reset() {
    kind = -1;
    frame = length = 0;
    nextBar = random(2, 4);
  }

  void downbeat(uint32_t bar, uint32_t frames, int pulses) {
    if (bar != nextBar) return;
    int pick = random(kind < 0 ? kinds : kinds - 1);
    kind = pick + (kind >= 0 && pick >= kind);
    const int bars = random(1, 3);
    nextBar += bars + random(2, 6);
    frame = 0;
    length = frames * bars;
    depth = random(450, 701) * 0.001f;
    const int speeds[] = {1, 2, pulses};
    cycles = kind == Wah ? bars * speeds[random(3)] : 1;
    reverse = random(2);
    low = band = 0;
    std::fill_n(memory, 4, 0.0f);
  }

  int process(int signal, int &delaySend, int &roomSend) {
    if (frame >= length) return 0;
    const float gain = depth * min(1.0f, min(frame, length - frame) * 8.0f / length);
    const uint32_t pos = frame++;
    if (kind == Delay) {
      delaySend = int(gain * signal);
      return 0;
    }
    if (kind == Reverb) {
      roomSend = int(gain * 1.7f * signal);
      return 0;
    }
    const int phase = int(pos * cycles * 1024 / length);
    const float sweep = 0.5f + (reverse ? 1 : -1) * waves[Sine][(phase + 256) & 1023] / 65536.0f;
    if (kind == Wah) {
      const float freq = 0.065f + 0.38f * sweep;
      low += freq * band;
      band += freq * (signal - low - 0.52f * band);
      return int(gain * (0.86f * band - 0.62f * signal));
    }
    float filtered = signal;
    const float coefficient = 0.96f - 0.40f * sweep;
    for (float &state : memory) {
      const float out = state - coefficient * filtered;
      state = filtered + coefficient * out;
      filtered = out;
    }
    return int((filtered - signal) * gain * 0.5f);
  }
};

struct Space {
  void reset(int beat) {
    // Halve slow beats so the longest echo fits in 30,000 frames.
    if (beat > rate * 3 / 4) beat /= 2;
    shortTap = beat * random(2, 5) / 4;
    mix = random(2, 7);
    length = beat * 5 / 4;
    std::fill_n(echo, length, 0);
    index = filtered = 0;
    a.reset();
    b.reset();
    c.reset();
    d.reset();
  }

  void process(int melody, int ambience, int &left, int &right, int delaySend) {
    const int early = echo[index < shortTap ? index + length - shortTap : index - shortTap];
    const int late = echo[index];
    const int extra = delaySend ? delaySend * 27 / (mix * 4) : 0;
    filtered += (melody + extra + late / 5 - filtered) / 3;
    echo[index] = constrain(filtered, -32768, 32767);
    if (++index == length) index = 0;
    const int l = (early * 4 + late) * mix / 128;
    const int r = (late * 4 + early) * mix / 128;
    left += l + (a.tone + c.tone) / 9;
    right += r + (b.tone + d.tone) / 9;

    const int input = melody + (l + r) / 2 + ambience;
    const int halfSum = (a.tone + b.tone + c.tone + d.tone) / 2;
    a.push(input, halfSum);
    b.push(input, halfSum);
    c.push(input, halfSum);
    d.push(input, halfSum);
  }

 private:
  int16_t echo[rate * 15 / 16];
  int index, filtered, shortTap, length, mix;
  Reflection<1153> a;
  Reflection<1451> b;
  Reflection<1789> c;
  Reflection<2137> d;
};
}  // namespace pocket_sound
