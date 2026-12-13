#pragma once

#include <Arduino.h>
#include <algorithm>
#include <math.h>

namespace pocket_sound {
constexpr int rate = 32000;
enum Wave : uint8_t { Sine, Triangle, Sawtooth, Square, Organ, Glass, Reed, Pulse, waveCount };
inline int16_t waves[waveCount][1024];

inline void buildWaves() {
  // Keep a pure sine for tuning, the singer, volume cues and slow modulation.
  for (int i = 0; i < 1024; ++i) waves[0][i] = lroundf(32767 * sinf(i * TWO_PI / 1024));
  // Up to eight harmonics stay below Nyquist even for MIDI 94.
  constexpr float partials[][8] = {
    {1, 0, -0.18f, 0, 0.05f, 0, -0.02f},
    {1, 0.54f, 0.32f, 0.22f, 0.16f, 0.11f, 0.08f, 0.05f},
    {1, 0, 0.42f, 0, 0.22f, 0, 0.12f},
    {0.66f, 1, 0, 0.45f, 0, 0, 0, 0.10f},
    {1, 0.08f, 0, 0, 0.42f, 0, 0, 0.19f},
    {0.8f, -0.24f, 0.73f, 0.21f, 0, -0.12f},
    {1, 0.72f, 0.19f, -0.21f, -0.24f, -0.11f, 0.04f, 0.10f}
  };
  static_assert(sizeof(partials) / sizeof(partials[0]) == waveCount - 1);
  for (int shape = 0; shape < waveCount - 1; ++shape) {
    float peak = 0;
    for (int pass = 0; pass < 2; ++pass) {
      for (int i = 0; i < 1024; ++i) {
        float value = 0;
        for (int h = 1; h <= 8; ++h) value += partials[shape][h - 1] * waves[0][i * h % 1024];
        if (!pass) peak = fmaxf(peak, fabsf(value));
        else waves[shape + 1][i] = lroundf(value * (32767 / peak));
      }
    }
  }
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
    kickLength = min(beat / 2, int(random(3500, 9001)));
    snareLength = min(beat / 2, int(random(2100, 5401)));
    hatLength = random(620, 2401);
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

  void shake() {
    hatLeft = hatLength;
    hatPeak = 76;
  }

  int sample() {
    int out = 0;
    if (kickLeft) {
      const int sweep = max(0, 1536 - (kickLength - kickLeft)) / 6;
      kick.step = baseStep + (baseStep / 32768) * sweep * sweep;
      const int level = kickLeft-- * 256 / kickLength;
      out = (kick.sample() * level / 256) * level * kickPeak / (8 * 65536);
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

  void process(int melody, int ambience, int &left, int &right) {
    const int early = echo[index < shortTap ? index + length - shortTap : index - shortTap];
    const int late = echo[index];
    filtered += (melody + late / 3 - filtered) / 3;
    echo[index] = filtered;
    if (++index == length) index = 0;
    const int l = (early * 4 + late) * mix / 64;
    const int r = (late * 4 + early) * mix / 64;
    left += l + (a.tone + c.tone) / 5;
    right += r + (b.tone + d.tone) / 5;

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
