#pragma once

#include <math.h>
#include <stdint.h>
#include "PicoLyrics.h"
#include "PicoSound.h"

namespace pocket_voice {
using pocket_lyrics::Kind;
using pocket_lyrics::Phone;

template<uint32_t sampleRate>
class Voice {
 public:
  bool active() const { return wordIndex < wordCount; }

  // Match randomSinger in public/synth.js. Build once per song, outside
  // the sample loop. The per-line seed in start() only changes the lyrics.
  void newSinger(int bpm, int octave, uint32_t seed) {
    wordCount = wordIndex = 0;
    randomState = seed ? seed : 1;
    const auto roll = [this]() { return (nextRandom() >> 8) * (1.0f / 16777216.0f); };
    const float speed = (bpm - 48) / 192.0f;
    const float range = roll() * 0.8f + (octave < 2 ? 0.2f : 0);
    const float formant = roll() * 0.75f + range * 0.25f;
    const float brightness = roll();
    const float hollow = roll();
    const float air = roll();
    const float breath = air * air;
    const float vibrato = roll();
    const float rate = roll() * 0.8f + speed * 0.2f;
    glideAmount = roll() * (1.0f - speed * 0.45f);
    softness = roll();

    registerThreshold = 38 + 12 * range;
    formantScale = 0.79f + 0.42f * formant;
    consonantScale = sqrtf(formantScale);
    breathPeak = 0.075f + 0.05f * breath;
    buzzLevel = 0.30f * (0.86f - 0.36f * softness);
    weights[0] = 1.05f - 0.20f * brightness;
    weights[1] = 0.62f + 0.52f * brightness;
    weights[2] = 0.20f + 0.46f * brightness;
    vibratoStep = phaseStep(4.1f + 2.3f * rate);
    vibratoDepth = (0.023f / 32768.0f) * vibrato * sqrtf(vibrato);
    toneLevel = (1 - 0.26f * breath) * (1 + 0.8f * fmaxf(0, brightness - 0.65f));
    airLevel = 0.76f * breath;
    // The voice stays below E4 plus vibrato, so even the 40th harmonic
    // fits below the 16 kHz Nyquist limit.
    float partials[40];
    for (int h = 1; h <= 40; ++h) {
      partials[h - 1] = (h % 2 ? 1 : 1 - 0.82f * hollow) * powf(h, 0.65f * brightness - 1.45f);
    }
    pocket_sound::buildWave(pocket_sound::CustomSinger, partials);
  }

  uint32_t start(uint32_t beatFrames, bool halfTime, int tonic, const uint8_t *scale,
                 const uint8_t *motif, uint8_t motifLength, uint32_t seed) {
    using namespace pocket_lyrics;
    randomState = seed ? seed : 1;
    if (pick(100) < 16) {
      wordCount = 1;
      lyric[0] = pick(soloCount);
    } else {
      const auto &line = templates[pick(sizeof(templates) / sizeof(templates[0]))];
      wordCount = line.length;
      for (uint8_t i = 0; i < wordCount; ++i) {
        const auto &slot = slots[line.firstSlot + i];
        lyric[i] = choices[slot.offset + pick(slot.count)];
      }
    }

    // Sing a contiguous fragment of the riff. Choose one register for the
    // whole line, so crossing a pitch threshold never flips a word an octave.
    const int starts = motifLength > wordCount ? motifLength - wordCount + 1 : 1;
    const int first = wordCount == 1 ? pick(motifLength) : pick(2) ? 0 : pick(starts);
    int low = 12, high = 0;
    uint8_t lineNotes[maxWords];
    for (int i = 0; i < wordCount; ++i) {
      int note = scale[motif[(first + i) % motifLength]];
      if (i > 0 && i == wordCount - 1) {
        const int previous = lineNotes[i - 1];
        const int end = scale[motif[motifLength - 1]];
        note = previous > 7 && abs(end - previous) < previous ? end : 0;
      }
      lineNotes[i] = note;
      if (note < low) low = note;
      if (note > high) high = note;
    }
    const float center = tonic + (low + high) * 0.5f;
    const int root = tonic < 40 || (center < registerThreshold && tonic + high <= 52) ? tonic + 12 : tonic;
    for (int i = 0; i < wordCount; ++i) {
      const float pitch = 440.0f * exp2f((root + lineNotes[i] - 69) / 12.0f);
      wordSteps[i] = phaseStep(pitch);
      wordLevels[i] = sqrtf(145 * formantScale / pitch);
    }

    tickFrames = beatFrames * (halfTime ? 2 : 1) / (wordCount >= 4 ? 12 : 8);
    uint32_t ticks = (wordCount - 1) * 2;
    for (uint8_t i = 0; i < wordCount; ++i) {
      const auto &word = words[lyric[i]];
      for (uint8_t j = 0; j < word.length; ++j) {
        const auto kind = formants[pronunciations[word.offset + j]].kind;
        ticks += phoneTicks(kind, j == word.stress, word.stress < 0, i == wordCount - 1);
      }
    }
    wordIndex = phoneIndex = 0;
    frames = position = phase = vibratoPhase = 0;
    return ticks * tickFrames;
  }

  int sample() {
    if (!active()) return 0;
    if (position == frames) nextPhone();
    if (!active()) return 0;
    const uint32_t age = position++;
    if (gap || age < onset || age >= soundEnd) return 0;

    uint32_t step = wordSteps[wordIndex];
    if (stressedVowel) {
      const float glide = fmaxf(0.0f, 1.0f - age * glideSlope);
      const float vibrato = pocket_sound::waves[pocket_sound::Sine][vibratoPhase >> 22] * vibratoDepth;
      vibratoPhase += vibratoStep;
      const float depth = fminf(1.0f, fmaxf(0.0f, age * vibratoAttack - 0.45f));
      step = uint32_t((step + (previousStep - float(step)) * glide * glide) *
                      (1.0f + vibrato * depth));
    }
    phase += step;
    const float tone = pocket_sound::waves[pocket_sound::CustomSinger][phase >> 22] * (1.0f / 32768.0f);
    const float noise = (nextRandom() >> 16) * (1.0f / 32768.0f) - 1.0f;
    const bool voiced = kind == Kind::Vowel || kind == Kind::Sonorant;
    const float input = voiced ? 0.59f * (tone * toneLevel + noise * airLevel) : noise;
    if (glideBands && (age & 31) == 0) {
      const float progress = age * segmentSlope;
      const float amount = fminf(1.0f, fmaxf(0.0f, (progress - glideFrom) * glideRate));
      for (uint8_t band = 0; band < bandCount; ++band) filters[band].interpolate(amount);
    }
    float voice = 0;
    for (uint8_t band = 0; band < bandCount; ++band) {
      voice += filters[band].sample(input) * (voiced ? weights[band] : 1.0f);
    }
    if (kind == Kind::Buzz) voice += tone * buzzLevel;

    const float envelope = age < attackEnd ? (age - onset) * attackSlope :
        age >= releaseStart ? (soundEnd - age - 1) * releaseSlope : peak - (age - attackEnd) * decaySlope;
    return int(8200.0f * envelope * voice);
  }

 private:
  struct Coefficients {
    float b, a1, a2;
  };

  struct Bandpass {
    Coefficients from, to, current;
    float z1 = 0, z2 = 0;

    static Coefficients coefficients(uint16_t frequency, float q) {
      const float angle = 6.28318530718f * frequency / sampleRate;
      const float alpha = sinf(angle) / (2.0f * q);
      const float normalize = 1.0f / (1.0f + alpha);
      return {alpha * normalize, -2.0f * cosf(angle) * normalize, (1.0f - alpha) * normalize};
    }

    void configure(uint16_t frequency, uint16_t target, float q) {
      current = from = coefficients(frequency, q);
      to = target ? coefficients(target, q) : from;
      z1 = z2 = 0;
    }

    void interpolate(float amount) {
      current = {
        from.b + (to.b - from.b) * amount,
        from.a1 + (to.a1 - from.a1) * amount,
        from.a2 + (to.a2 - from.a2) * amount
      };
    }

    float sample(float input) {
      const float scaled = input * current.b;
      const float output = scaled + z1;
      z1 = z2 - current.a1 * output;
      z2 = -scaled - current.a2 * output;
      return output;
    }
  };

  static constexpr uint32_t phaseStep(float hz) { return uint32_t(hz * (4294967296.0f / sampleRate)); }
  static constexpr float vibratoAttack = 10.0f / sampleRate;

  static uint8_t phoneTicks(Kind kind, bool stress, bool light, bool closing) {
    if (kind == Kind::Vowel) {
      if (stress) return closing ? 12 : 8;
      return light ? 2 : 4;
    }
    if (kind == Kind::Stop) return 1;
    return kind == Kind::Breath ? 2 : 3;
  }

  uint32_t nextRandom() {
    randomState ^= randomState << 13;
    randomState ^= randomState >> 17;
    randomState ^= randomState << 5;
    return randomState;
  }

  uint32_t pick(uint32_t count) { return nextRandom() % count; }

  void nextPhone() {
    using namespace pocket_lyrics;
    const auto &word = words[lyric[wordIndex]];
    position = 0;
    if (phoneIndex == word.length) {
      ++wordIndex;
      phoneIndex = 0;
      gap = true;
      frames = 2 * tickFrames;
      return;
    }
    gap = false;
    const auto phone = Phone(pronunciations[word.offset + phoneIndex]);
    const auto &formant = formants[uint8_t(phone)];
    const auto *next = phoneIndex + 1 < word.length ? &formants[pronunciations[word.offset + phoneIndex + 1]] : nullptr;
    const bool nextIsVowel = next && next->kind == Kind::Vowel;
    kind = formant.kind;
    const bool stress = phoneIndex == word.stress;
    const bool light = word.stress < 0;
    stressedVowel = stress && kind == Kind::Vowel;
    frames = tickFrames * phoneTicks(kind, stress, light, wordIndex == wordCount - 1);
    segmentSlope = 1.0f / frames;
    // Trim the noisy part of each consonant while keeping the lyric grid intact.
    const bool voiced = kind == Kind::Vowel || kind == Kind::Sonorant;
    const uint32_t limit = sampleRate * (kind == Kind::Stop ? 55 : 125) / 1000;
    const uint32_t sounding = voiced || frames < limit ? frames : limit;
    onset = phoneIndex == 0 || nextIsVowel ? frames - sounding : 0;
    soundEnd = onset + sounding;
    ++phoneIndex;
    if (stressedVowel) {
      previousStep = wordIndex ? wordSteps[wordIndex - 1] : wordSteps[wordIndex] * (1 - 0.042f * glideAmount);
      const float slide = sampleRate * (0.015f + 0.19f * glideAmount);
      glideSlope = 1.0f / fmaxf(1.0f, fminf(slide, frames * 0.4f));
      vibratoPhase = 0;
    }

    peak = 0.095f;
    float q = 1.3f;
    switch (kind) {
      case Kind::Vowel: peak = stress ? 0.35f : 0.32f; q = 4.0f; break;
      case Kind::Sonorant: peak = 0.135f; q = 2.5f; break;
      case Kind::Fricative: peak = 0.075f; q = 0.9f; break;
      case Kind::Buzz: peak = 0.07f; q = 0.8f; break;
      case Kind::Breath: peak = breathPeak; q = 0.6f; break;
      case Kind::Stop: break;
    }
    if (light) peak *= 0.67f;
    if (voiced) peak *= wordLevels[wordIndex];
    else if (kind != Kind::Breath) peak *= 1.05f - 0.32f * softness;
    const float rise = stress ? 0.012f + 0.060f * softness : 0.008f + 0.016f * softness;
    const float fall = stress ? 0.024f + 0.070f * softness : 0.022f;
    const uint32_t attack = uint32_t(fmaxf(1, fminf(sampleRate * rise, sounding * 0.2f)));
    const uint32_t release = uint32_t(fmaxf(1, fminf(sampleRate * fall, sounding * 0.25f)));
    attackEnd = onset + attack;
    releaseStart = soundEnd - release;
    attackSlope = peak / attack;
    releaseSlope = peak * 0.72f / release;
    decaySlope = peak * 0.28f / (releaseStart - attackEnd);

    const bool diphthong = phone == Phone::eye;
    const bool vowelTransition = kind == Kind::Sonorant && nextIsVowel;
    glideBands = diphthong || vowelTransition;
    glideFrom = diphthong ? 0.35f : 0.0f;
    glideRate = diphthong ? 1.0f / 0.55f : 1.0f;
    bandCount = 0;
    for (uint8_t i = 0; i < 3 && formant.center[i]; ++i) {
      uint16_t frequency = formant.center[i];
      if (kind == Kind::Breath && nextIsVowel) frequency = next->center[1];
      uint16_t target = 0;
      if (diphthong) target = formants[uint8_t(Phone::ih)].center[i];
      else if (vowelTransition) target = frequency + (next->center[i] - frequency) * (0.45f + softness * 0.4f);
      frequency *= (voiced || kind == Kind::Breath) ? formantScale : consonantScale;
      target *= formantScale;
      filters[bandCount++].configure(frequency, target, kind == Kind::Vowel && i == 1 ? 5.0f : q);
    }
  }

  float registerThreshold, formantScale, consonantScale, weights[3], toneLevel, airLevel, breathPeak, buzzLevel;
  float vibratoDepth, glideAmount, softness;
  uint32_t vibratoStep;
  Bandpass filters[3];
  uint32_t randomState = 1;
  uint8_t lyric[pocket_lyrics::maxWords];
  uint32_t wordSteps[pocket_lyrics::maxWords];
  float wordLevels[pocket_lyrics::maxWords];
  uint8_t wordCount = 0, wordIndex = 0, phoneIndex = 0, bandCount = 0;
  uint32_t tickFrames = 0, frames = 0, position = 0, onset = 0, soundEnd = 0;
  uint32_t attackEnd = 0, releaseStart = 0;
  uint32_t phase = 0, vibratoPhase = 0;
  float peak = 0, attackSlope = 0, decaySlope = 0, releaseSlope = 0, segmentSlope = 0;
  float previousStep = 0, glideSlope = 0, glideFrom = 0, glideRate = 0;
  bool gap = false, stressedVowel = false, glideBands = false;
  Kind kind = Kind::Vowel;
};
}  // namespace pocket_voice
