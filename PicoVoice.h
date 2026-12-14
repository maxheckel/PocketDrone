#pragma once

#include <math.h>
#include <stdint.h>
#include "PicoLyrics.h"

namespace pocket_voice {
using pocket_lyrics::Kind;
using pocket_lyrics::Phone;

template<uint32_t sampleRate>
class Voice {
 public:
  explicit Voice(const int16_t *sineTable) : sineTable(sineTable) {}

  bool active() const { return wordIndex < wordCount; }
  void stop() { wordCount = wordIndex = 0; }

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
    const int root = tonic < 42 || 2 * tonic + low + high < 92 ? tonic + 12 : tonic;
    for (int i = 0; i < wordCount; ++i) {
      wordSteps[i] = phaseStep(440.0f * exp2f((root + lineNotes[i] - 69) / 12.0f));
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
      const float vibrato = sineTable[vibratoPhase >> 22] * (0.012f / 32768.0f);
      vibratoPhase += phaseStep(5.2f);
      step = uint32_t((step + (previousStep - float(step)) * glide * glide) *
                      (1.0f + vibrato * fminf(1.0f, age * vibratoAttack)));
    }
    phase += step;
    const float sine = sineTable[phase >> 22] * (1.0f / 32768.0f);
    const float saw = (phase >> 16) * (1.0f / 32768.0f) - 1.0f;
    const bool voiced = kind == Kind::Vowel || kind == Kind::Sonorant;
    // The rising saw and sine have opposite fundamentals. Trim the
    // upper harmonics while keeping the sung note at nearly the same level.
    const float input = voiced ? saw * 0.59f + sine * 0.03f : (nextRandom() >> 16) * (1.0f / 32768.0f) - 1.0f;
    if (glideBands && (age & 31) == 0) {
      const float progress = age * segmentSlope;
      const float amount = fminf(1.0f, fmaxf(0.0f, (progress - glideFrom) * glideRate));
      for (uint8_t band = 0; band < bandCount; ++band) filters[band].interpolate(amount);
    }
    constexpr float weights[] = {1.0f, 0.85f, 0.35f};
    float voice = 0;
    for (uint8_t band = 0; band < bandCount; ++band) voice += filters[band].sample(input) * weights[band];
    if (kind == Kind::Buzz) voice += sine * 0.30f;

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
      previousStep = wordIndex ? wordSteps[wordIndex - 1] : wordSteps[wordIndex] * 0.986f;
      glideSlope = 1.0f / fmaxf(1.0f, fminf(sampleRate * 0.09f, frames * 0.33f));
      vibratoPhase = 0;
    }

    peak = 0.095f;
    float q = 1.3f;
    switch (kind) {
      case Kind::Vowel: peak = stress ? 0.35f : 0.32f; q = 4.0f; break;
      case Kind::Sonorant: peak = 0.23f; q = 2.5f; break;
      case Kind::Fricative: peak = 0.075f; q = 0.9f; break;
      case Kind::Buzz: peak = 0.07f; q = 0.8f; break;
      case Kind::Breath: peak = 0.10f; q = 0.6f; break;
      case Kind::Stop: break;
    }
    if (light) peak *= 0.67f;
    const uint32_t attack = uint32_t(fmaxf(1, fminf(sampleRate * (stress ? 0.035f : 0.014f), sounding * 0.15f)));
    const uint32_t release = uint32_t(fmaxf(1, fminf(sampleRate * (stress ? 0.05f : 0.022f), sounding * 0.25f)));
    attackEnd = onset + attack;
    releaseStart = soundEnd - release;
    attackSlope = peak / attack;
    releaseSlope = peak * 0.72f / release;
    decaySlope = peak * 0.28f / (releaseStart - attackEnd);

    const bool diphthong = phone == Phone::eye;
    const bool vowelTransition = (phone == Phone::w || phone == Phone::y) && nextIsVowel;
    glideBands = diphthong || vowelTransition;
    glideFrom = diphthong ? 0.35f : 0.0f;
    glideRate = diphthong ? 1.0f / 0.55f : 1.0f;
    bandCount = 0;
    for (uint8_t i = 0; i < 3 && formant.center[i]; ++i) {
      uint16_t frequency = formant.center[i];
      if (kind == Kind::Breath && nextIsVowel) frequency = next->center[1];
      uint16_t target = 0;
      if (diphthong) target = formants[uint8_t(Phone::ih)].center[i];
      else if (vowelTransition) target = (frequency + next->center[i]) / 2;
      filters[bandCount++].configure(frequency, target, kind == Kind::Vowel && i == 1 ? 5.0f : q);
    }
  }

  const int16_t *sineTable;
  Bandpass filters[3];
  uint32_t randomState = 1;
  uint8_t lyric[pocket_lyrics::maxWords];
  uint32_t wordSteps[pocket_lyrics::maxWords];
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
