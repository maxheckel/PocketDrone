#pragma once

#include <Arduino.h>
#include <algorithm>
#include <math.h>

namespace pocket_sound {
constexpr int rate = 32000;
inline int16_t waves[5][1024];

inline void buildWaves() {
  // Keep a pure sine for tuning, the singer, volume cues and slow modulation.
  for (int i = 0; i < 1024; ++i) waves[0][i] = lroundf(32767 * sinf(i * TWO_PI / 1024));
  constexpr float partials[][5] = {
    {1, 0.15f, 0, 0.07f, 0},
    {1, 0, -0.19f, 0, 0.04f},
    {1, 0.31f, 0.14f, 0.06f, 0},
    {1, 0, 0.30f, 0, 0.08f}
  };
  for (int shape = 0; shape < 4; ++shape) {
    float peak = 0;
    for (int pass = 0; pass < 2; ++pass) {
      for (int i = 0; i < 1024; ++i) {
        float value = 0;
        for (int h = 1; h <= 5; ++h) value += partials[shape][h - 1] * waves[0][i * h % 1024];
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
    kick.tune(random(46, 69));
    snare.tune(random(145, 221));
    baseStep = kick.step;
    kickLength = min(beat / 2, int(random(5200, 7601)));
    snareLength = min(beat / 2, int(random(3200, 4901)));
    hatLength = random(900, 1801);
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
        const int body = snare.sample() / 32 + (mid - low) / 12;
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
  int kickLength, snareLength, hatLength;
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
    shortTap = beat * 3 / 4;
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
    const int l = (early * 4 + late) / 16;
    const int r = (late * 4 + early) / 16;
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
  int index, filtered, shortTap, length;
  Reflection<1153> a;
  Reflection<1451> b;
  Reflection<1789> c;
  Reflection<2137> d;
};
}  // namespace pocket_sound
