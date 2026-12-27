#pragma once

// Dry percussion for the web score. Timing and instrument parameters mirror
// style-drums.js and performance.js. Only note setup uses floating point.
namespace electronic {
// Shape the existing pattern before the band ducks its chords on the kick.
// Keep the same backbeat, pickups and space as style-drums.js.
inline void relaxDrums(Step &e, int id) {
  if (!e.chill || e.intro) return;
  // Introduce the bass line first, then open the beat for the middle
  // two bars. The band has already composed its notes at full energy.
  if (e.energy == 2 && (!e.bar || e.bar == 3)) e.energy = 1;
  if (e.energy == 1) {
    const bool early = (id == Garage || id == Breaks || id == Dnb) && e.pos > 1 && e.pos == e.middle - 1;
    e.kick &= !e.pos || (e.bar % 2 ? e.pos > e.middle && e.pos <= e.middle + 2 : early);
    e.snare = e.pos == e.middle;
    e.hat &= e.pos == e.middle - 1 || e.pos == stepsPerBar - 1 || (e.bar == 3 && e.pos == e.middle + 1);
    e.clap = false;
  } else if (e.energy >= 2) {
    e.hat &= !e.pulse;
  }
  e.hat &= !e.kick && !e.snare && !e.clap;
  e.accent = e.open = false;
}

struct Kit {
 private:
  static constexpr int rate = pocket_sound::rate;
  enum SnareVoice : uint8_t { Stick, Hand, Brush, Snare };
  struct Profile {
    float strength, pitch, decay;
    SnareVoice first, second;
  };
  struct Kick { float pitch, sweep, decay, click; };
  struct Head { float tone, cutoff, resonance, decay, body, noise; };
  struct Hat { float cutoff, resonance, decay, splash, metal; };
  Profile profile;
  Kick kick;
  Head head;
  Hat hat;
  SnareVoice voice;
  uint8_t style;
  bool slow;
  float tone, late, brush;
  uint32_t noiseState;

  static float roll(float low, float high) {
    return low + (high - low) * (random(65536) * (1.0f / 65536));
  }

  // Q8 sample levels include the web drum bus gain. The linear attack and
  // exponential tail run until the contribution falls below one PCM unit.
  struct Envelope {
    int gain, rise;
    uint16_t wait, attack, drop;
    void set(float delay, float length, float peak, float start) {
      gain = 0;
      wait = uint16_t(delay * rate + 0.5f);
      attack = uint16_t(start * rate + 0.5f);
      rise = int(peak * (32767 * 0.72f * 256) / attack + 0.5f);
      drop = uint16_t(65536 * logf(peak / 0.00001f) / (length * rate - attack) + 0.5f);
    }
    int next() {
      if (attack) {
        --attack;
        gain += rise;
      } else {
        gain -= (gain * drop + 65535) >> 16;
      }
      return gain >> 8;
    }
  };

  // Each pitched skin has its own starting phase and exponential pitch
  // ramp. A second mode can ring over the kick, wire snare or cymbal.
  struct Skin {
    Envelope env;
    pocket_sound::Osc osc;
    uint32_t target, fall;
    int next() {
      const int value = osc.sample();
      if (osc.step > target) {
        const uint32_t delta = uint32_t((uint64_t(osc.step) * fall) >> 22);
        osc.step = osc.step - delta < target ? target : osc.step - delta;
      }
      return value;
    }
  };

  // Constant-peak bandpass biquad. Q14 coefficients, two bits of headroom
  // on the white-noise input and a wider accumulator for the output mix.
  struct Burst {
    Envelope env;
    int b0, c1, c2, x1, x2, y1, y2;
    int next(uint32_t &seed) {
      seed = seed * 1664525u + 1013904223u;
      const int x = int(seed >> 18) - 8192;
      const int y = (b0 * (x - x2) + c1 * y1 + c2 * y2 + 8192) >> 14;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      return y;
    }
  };

  // Pack live voices at the front. No heap or per-frame scan of silent
  // channels. Under extreme overlap, replace the quietest decaying voice.
  template<class T, int Capacity>
  struct Pool {
    T items[Capacity];
    int count;
    T &add() {
      if (count < Capacity) return items[count++];
      int pick = 0;
      for (int i = 1; i < count; ++i) {
        if (!items[i].env.attack && (items[pick].env.attack || items[i].env.gain < items[pick].env.gain)) pick = i;
      }
      return items[pick];
    }
    void remove(int i) {
      --count;
      if (i < count) items[i] = items[count];
    }
  };
  Pool<Skin, 8> skins;
  Pool<Burst, 10> bursts;

  void skin(float delay, float from, float to, float pitchTime, float length, float peak) {
    // The secondary kick mode can approach zero just above its threshold.
    // Skip inaudible peaks before taking the decay logarithm.
    if (peak <= .00001f) return;
    Skin &s = skins.add();
    s.env.set(delay, length, peak, 0.002f);
    s.osc.phase = 0;
    s.osc.tune(to);
    s.target = s.osc.step;
    s.osc.tune(from);
    const float exponent = logf(from / to) / (pitchTime * rate);
    s.fall = uint32_t(4194304.0f * exponent * (1 - 0.5f * exponent) + 0.5f);
  }

  void noise(float delay, float hz, float q, float length, float peak, float rise = 0.0025f) {
    Burst &b = bursts.add();
    b.env.set(delay, length, peak, rise);
    const float omega = hz * (float(TWO_PI) / rate);
    const float alpha = sinf(omega) / (2 * q);
    const float scale = 16384 / (1 + alpha);
    b.b0 = int(alpha * scale + 0.5f);
    b.c1 = int(2 * cosf(omega) * scale);
    b.c2 = 2 * b.b0 - 16384;
    b.x1 = b.x2 = b.y1 = b.y2 = 0;
  }

  void bassDrum(bool pulse, float duration, float level, bool chill) {
    const bool hard = style == Techno || style == Breaks || style == Dnb;
    const bool soft = style == Deep || style == Down;
    const float low = profile.pitch + kick.pitch * 0.24f;
    const float bite = (0.5f + 28 * kick.click + 0.23f * tone) * (chill ? 0.5f : 1);
    const float drop = (!chill && hard ? 0.029f : 0.045f) * (1.28f - 0.28f * bite);
    const float length = fminf(duration * 2.45f, profile.decay * (0.49f + 3.4f * kick.decay));
    const float strength = profile.strength * (pulse ? 1.0f : roll(0.63f, 0.82f)) * level;
    skin(0, low * (chill ? 2.35f : hard ? 4.6f : 3.7f) * (0.44f + 0.28f * kick.sweep), low, drop,
         length, (0.21f - bite * 0.014f) * strength);
    if (bite > 0.85f) {
      skin(0, low * 5.3f, low * 2.17f, drop * 0.49f, 0.091f, (bite - 0.85f) * 0.052f * strength);
    }
    noise(0, (chill || soft ? 1150 : 2400) * bite, 0.8f, 0.038f,
          (chill ? 0.024f : soft ? 0.054f : 0.097f) * (0.41f + 0.55f * bite) * strength);
  }

  void snare(float delay, float level) {
    const float at = delay + late + roll(-0.002f, 0.002f) + roll(-0.002f, 0.002f);
    const float hz = (90 + head.tone * 0.37f) * roll(0.97f, 1.03f);
    switch (voice) {
      case Hand:
        skin(at, hz * 1.46f, hz * 1.18f, 0.022f, 0.295f, level * 0.083f);
        skin(at, hz * 2.26f, hz * 2.05f, 0.012f, 0.137f, level * 0.041f);
        noise(at, 1220, 1.4f, 0.107f, level * 0.12f);
        noise(at, 2900, 1, 0.067f, level * 0.068f);
        break;
      case Brush:
        skin(at, hz * 1.23f, hz, 0.025f, 0.179f, level * 0.052f);
        noise(at, 1460, 0.85f, 0.16f, level * 0.134f, 0.006f);
        noise(at, 3200, 1.1f, 0.37f, level * 0.042f, 0.032f);
        break;
      case Stick:
        skin(at, hz * 2.42f, hz * 2.15f, 0.018f, 0.095f, level * 0.063f);
        skin(at, hz * 4.12f, hz * 3.92f, 0.012f, 0.059f, level * 0.031f);
        noise(at, 2350, 1.1f, 0.096f, level * 0.08f);
        break;
      case Snare:
        skin(at, hz * 1.25f, hz, 0.033f, 0.209f, level * (0.052f + head.body * 0.57f));
        skin(at, hz * 1.79f, hz * 1.63f, 0.024f, 0.113f, level * 0.029f);
        noise(at, 980 + head.cutoff * 0.32f, 0.72f, 0.166f, level * 0.082f);
        noise(at + 0.004f, 3390, 0.74f, head.decay + 0.197f, head.noise * 0.81f * level, 0.009f);
        break;
    }
  }

  void cymbal(const Step &e, float at, float duration, float touch) {
    if (style == Down) {
      noise(at + 0.009f, 3680, 1.1f, e.accent ? 0.21f : 0.10f, 0.052f * touch);
      return;
    }
    const float level = touch * (e.pulse ? 0.51f : 0.84f);
    const float delay = at + roll(0.002f, 0.011f);
    const float hz = hat.cutoff * roll(0.91f, 1.07f);
    const float length = fminf(duration * 1.08f, e.open ? 0.32f : hat.decay * roll(3.1f, 5.2f));
    noise(delay, hz, 1.1f, length, 0.052f * brush * level, 0.005f);
    noise(delay + 0.012f, hz * 0.85f, 0.57f, length, 0.029f * level, 0.015f);
    if (hat.metal > 0.012f) {
      const float ring = hat.metal * level * (0.52f + 0.23f * tone);
      const float end = e.open ? hat.splash : 0.046f;
      skin(at + 0.005f, hat.cutoff * 1.05f, hat.cutoff, 0.009f, end, ring);
      skin(at + 0.005f, hat.cutoff * 1.26f, hat.cutoff * 1.21f, 0.009f, end * 0.71f, ring * 0.66f);
    }
    if (style == Techno && !e.pulse) {
      noise(0, 2600 + hat.cutoff * 0.54f, hat.resonance, hat.splash * 2.6f, 0.064f * touch);
    }
    if (e.open && (style == House || style == Trance)) {
      noise(0, 3100 + hat.cutoff * 0.54f, hat.resonance, hat.splash * 3.5f, 0.062f * touch);
    }
  }

 public:
  void reset(uint8_t id, int beatFrames) {
    // Same order as the score's styles. A drum set is chosen once per song.
    static constexpr Profile profiles[] = {
      {1.06f, 32, 0.60f, Stick, Hand}, {1.07f, 39, 0.38f, Stick, Snare},
      {1.14f, 37, 0.55f, Snare, Snare}, {1.15f, 43, 0.39f, Snare, Snare},
      {0.86f, 31, 0.66f, Brush, Stick}, {1.10f, 42, 0.42f, Snare, Snare},
      {0.99f, 44, 0.42f, Snare, Snare}, {1.18f, 40, 0.53f, Snare, Snare},
      {1.06f, 43, 0.30f, Snare, Snare}, {1.11f, 38, 0.47f, Snare, Stick}
    };
    static_assert(sizeof(profiles) / sizeof(profiles[0]) == styleCount);
    static constexpr Kick kicks[] = {
      {46, 1.8f, 0.18f, 0.012f}, {59, 2.6f, 0.135f, 0.030f},
      {73, 1.5f, 0.105f, 0.022f}, {51, 2.3f, 0.19f, 0.008f}
    };
    static constexpr Head heads[] = {
      {166, 1800, 0.65f, 0.095f, 0.055f, 0.11f}, {215, 3100, 0.75f, 0.072f, 0.024f, 0.13f},
      {143, 1200, 1.15f, 0.085f, 0.080f, 0.070f}, {254, 3900, 0.55f, 0.06f, 0.045f, 0.105f}
    };
    static constexpr Hat hats[] = {
      {6800, 0.75f, 0.030f, 0.075f, 0.010f}, {4900, 1.20f, 0.043f, 0.095f, 0.016f},
      {8900, 0.65f, 0.021f, 0.062f, 0.005f}, {5800, 1.7f, 0.034f, 0.084f, 0.022f}
    };
    style = id;
    slow = beatFrames > rate / 3;
    profile = profiles[id];
    voice = random(2) ? profile.first : profile.second;
    kick = kicks[random(4)];
    head = heads[random(4)];
    hat = hats[random(4)];
    kick.pitch *= roll(0.92f, 1.08f);
    head.tone *= roll(0.90f, 1.10f);
    hat.cutoff *= roll(0.90f, 1.10f);
    tone = roll(-1, 1);
    late = roll(0.005f, 0.020f);
    brush = roll(0.71f, 1.08f);
    noiseState = uint32_t(random(1, 0x7fffffffL));
    skins.count = bursts.count = 0;
  }

  void trigger(const Step &e, int stepFrames) {
    const float duration = stepFrames * (1.0f / rate);
    const float level = e.energy == 3 ? 1.0f : e.energy == 2 ? 0.92f : e.energy == 1 ? 0.80f : 0.52f;
    const float touch = level * roll(0.78f, 0.94f);
    const float at = style == Down ? 0.013f + roll(-0.004f, 0.004f) + roll(-0.004f, 0.004f) : 0;
    if (e.kick) bassDrum(e.pulse, duration, e.chill ? 0.84f * level : e.energy ? 1 : level, e.chill);
    if (e.chill) {
      // Use a single damped rim on either snare or clap hits.
      if (e.snare || e.clap) {
        const float t = at + 0.015f + roll(-0.002f, 0.002f) + roll(-0.002f, 0.002f);
        const float hz = 100 + head.tone * 0.38f;
        skin(t, hz * 1.27f, hz, 0.021f, 0.172f, touch * 0.053f);
        skin(t, hz * 2.72f, hz * 2.48f, 0.015f, 0.082f, touch * 0.026f);
        noise(t, 930 + head.cutoff * 0.28f, 0.87f, head.decay + 0.09f, touch * head.noise, 0.006f);
      }
      if (e.hat)
        noise(at + 0.008f, 1250 + hat.cutoff * 0.52f, 1.1f, 2.9f * hat.decay, 0.039f * touch, 0.007f);
      return;
    }
    if (e.snare) {
      const float backbeat = style == Dnb || style == Breaks ? 1.22f :
                             style == Acid || style == Techno ? 0.54f : 1;
      snare(at, touch * backbeat);
    }
    if (e.hat) cymbal(e, at, duration, touch);
    if (e.clap) {
      const float volume = (style == Deep || style == Garage ? 0.076f : 0.113f) * touch;
      const float center = 940 + head.cutoff * 0.24f + tone * 310;
      const float q = head.resonance + 0.18f;
      noise(0, center * 1.18f, q, 0.03f, volume);
      noise(0.009f, center * 1.18f, q, 0.03f, volume);
      noise(0.021f, center * 0.89f, q, 2.32f * head.decay, volume);
    }
    if (style == Techno && e.accent) {
      const float hz = 380 + head.tone;
      skin(0, hz * 1.26f, hz, 0.016f, 0.13f, 0.022f * touch);
      skin(0, hz * 2.31f, hz * 2.25f, 0.01f, 0.082f, 0.012f * touch);
    } else if (style == Synthwave) {
      if (e.snare) {
        const float hz = 80 + head.tone * 0.36f;
        skin(0, hz * 1.85f, hz, 0.051f, 0.23f, 0.055f * touch);
        noise(0.018f, 1940 + tone * 520, 0.8f, 0.177f, 0.11f * touch, 0.038f);
      }
      if (e.accent && e.energy >= 2) {
        const float hz = e.open ? 102 : 168;
        skin(duration * 0.5f, hz * 1.86f, hz, 0.086f, 0.29f, 0.111f * touch);
      }
    } else if ((style == Breaks || style == Dnb) && e.accent && e.energy >= 2) {
      snare(duration * 0.5f, 0.29f * touch);
    } else if (style == Garage && e.accent) {
      noise(duration * 0.59f, 6900, 1.4f, 0.08f, 0.052f * touch);
    } else if (e.energy >= 2 && slow && (style == Trance || (style == Acid && !e.pulse))) {
      noise(duration * 0.5f, style == Acid ? 5200 : 7800, 1.19f, 0.085f, 0.038f * touch);
    }
  }

  int sample() {
    int sum = 0;
    for (int i = skins.count - 1; i >= 0; --i) {
      Skin &s = skins.items[i];
      if (s.env.wait) { --s.env.wait; continue; }
      const int gain = s.env.next();
      sum += (gain * s.next()) >> 15;
      if (!gain && !s.env.attack) skins.remove(i);
    }
    for (int i = bursts.count - 1; i >= 0; --i) {
      Burst &b = bursts.items[i];
      if (b.env.wait) { --b.env.wait; continue; }
      const int gain = b.env.next();
      sum += (gain * b.next(noiseState)) >> 13;
      if (!gain && !b.env.attack) bursts.remove(i);
    }
    return sum;
  }
};
}  // namespace electronic
