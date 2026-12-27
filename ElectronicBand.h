#pragma once

#include "ElectronicScore.h"
#include "ElectronicKit.h"

namespace electronic {
using pocket_sound::rate;

inline float roll() { return random(65536) * (1.0f / 65536); }

// The same instrument picks as voices.contrast. A different family is
// preferred, but two similar sounds are OK if the pool is very small.
inline int selectPatch(const Pool &pool, int a = -1, int b = -1) {
  uint8_t options[sizeof(pool.ids)];
  int count = 0;
  for (int i = 0; i < pool.count; ++i) {
    const auto id = pool.ids[i];
    if ((a < 0 || patches[a].family != patches[id].family) &&
        (b < 0 || patches[b].family != patches[id].family)) options[count++] = id;
  }
  if (!count) {
    for (int i = 0; i < pool.count; ++i) {
      const auto id = pool.ids[i];
      if (id != a && id != b) options[count++] = id;
    }
  }
  return count ? options[random(count)] : pool.ids[0];
}

struct Instrument {
  Patch p;
  uint8_t shape;
  float tint, damping, cycle;

  // An independent slow cycle colours each part's attack as riffs return.
  void evolve(uint32_t clock) {
    const uint32_t period = (tint < .5f ? 16 : 32) * stepsPerBar;
    const int phase = int(tint * 1024) + (clock % period) * 1024 / period;
    cycle = pocket_sound::waves[0][phase & 1023] / 32768.0f;
  }

  // Compile the two oscillators once at song start. The upper layer has
  // fewer partials at high ratios so it stays below Nyquist at MIDI 84.
  void build(int id, int slot, bool generated, bool low = false) {
    p = patches[id];
    shape = slot;
    tint = roll();
    cycle = 0;
    const float tilt = .6f * roll() - .3f, parity = .56f * roll() - .28f;
    const float size = .70f + .68f * roll(), motion = roll();
    p.mix *= .67f + .64f * motion;
    p.drift *= .56f + tint * .87f;
    p.cutoff *= 1 + tilt;
    p.attack *= size;
    p.decay *= size;
    p.ring *= .75f + .57f * motion;
    p.vibrato *= .5f + tint;
    damping = powf(10, -.05f * p.resonance);
    float weights[16];
    for (int i = 0; i < 16; ++i)
      weights[i] = powf(i + 1, tilt) * (i % 2 ? 1 + parity : 1);
    for (int layer = 0; layer < 2; ++layer) {
      float extra[8]{}, partials[16]{};
      const int limit = low ? 16 : int(14 / (layer ? p.ratio : 1));
      const float blend = layer ? .12f + .37f * (1 - tint) : (low ? .18f : .32f) * tint;
      if (generated) pocket_sound::randomPartials(extra, random(pocket_sound::styleCount), low);
      const auto &source = spectra[layer ? p.color : p.body];
      const auto &accent = spectra[random(sizeof(spectra) / sizeof(spectra[0]))];
      for (int i = 0; i < limit; ++i) {
        const float input = generated ? (i < 8 ? extra[i] : 0) : accent[i];
        partials[i] = source[i] * weights[i] + input * blend * (i ? 1 : .25f);
      }
      pocket_sound::buildWave(shape + layer, partials);
    }
  }
};

// Independent short-lived partial and sustained body. Keep all powers and
// exponentials out of the sample loop. A voice is released to the pool once
// its tail has decayed, even if the next key is already down.
struct Layer {
  pocket_sound::Osc osc;
  float gain, rise, decay, release, step;
  int attack;

  void start(uint8_t shape, float frequency, float volume, float seconds, float life, float tail) {
    osc.phase = 0;
    osc.shape = shape;
    osc.tune(frequency);
    step = float(osc.step);
    attack = (std::max)(1, int(seconds * rate));
    gain = 0;
    rise = volume / attack;
    decay = expf(-1.0f / (life * rate));
    release = expf(-8.4f / (rate * tail));
  }
  float sample(bool held) {
    if (attack) {
      gain += rise;
      --attack;
    } else gain *= held ? decay : release;
    return gain * osc.sample();
  }
};

struct Key {
  Layer body, color;
  int delay, age, hold, length;
  float bend, vibrato, slide, slideStep;
  uint32_t phase, vibratoStep;
  float low, band, cutoff, sweep, damping, a1, a2, a3;
  int bendFrames, glideFrames, sweepFrames;
  bool solo;
  int pan;

  void start(const Instrument &voice, const Note &n, int eighth, int duration,
             float motion, int from, bool foreground, int side) {
    const Patch &p = voice.p;
    solo = foreground;
    pan = side;
    delay = int(n.delay * duration);
    age = 0;
    const float touch = .86f + .39f * roll();
    const float level = n.level * n.accent * p.level * (.92f + .145f * roll());
    const float cents = (roll() + roll() - 1) * (n.midi <= 51 ? 1 : 3);
    const float pitch = 440 * exp2f((n.midi - 69 + cents / 100) / 12);
    const float seconds = n.length * eighth / rate * (solo && p.decay >= .84f ? 1.11f : 1);
    const float tail = p.release * (solo ? 1.48f : 1);
    hold = int(seconds * rate);
    length = hold + int(tail * rate);
    const float shade = voice.cycle;
    const float brightness = (.42f + 1.06f * motion) * n.accent * (1 + .24f * shade);
    const float mix = p.mix * (.25f + .68f * fminf(1.42f, brightness));
    body.start(voice.shape, pitch, level, fminf(seconds * .32f, p.attack * touch), p.decay, tail);
    color.start(voice.shape + 1, pitch * p.ratio * exp2f(p.drift / 1200), level * mix,
                fminf(seconds * .55f, p.rise * touch), p.ring * (.70f + motion * .58f + .30f * shade), tail);
    bend = p.bend * n.accent * .00057762f;
    bendFrames = (std::max)(1, (std::min)(hold * 3 / 5, n.midi <= 51 ? 1024 : 2688));
    phase = 0;
    vibrato = p.vibrato * (.00057762f / 32768);
    vibratoStep = uint32_t(4294967296.0f / ((.055f - .014f * voice.tint) * 4 * rate));
    glideFrames = from ? (std::min)(2976, hold * 57 / 100) : 0;
    slide = from ? exp2f((from - n.midi) / 12.0f) : 1;
    slideStep = glideFrames ? powf(1 / slide, 32.0f / glideFrames) : 1;

    // State variable low-pass with resonance. Sweep geometrically to the
    // body frequency and refresh coefficients every millisecond.
    const float bottom = pitch * p.floor;
    const float top = fminf(8500, fmaxf(bottom, pitch * p.cutoff * brightness));
    cutoff = tanf(3.14159265f * top / rate);
    const float end = tanf(3.14159265f * bottom / rate);
    sweepFrames = (std::max)(1, (std::min)(hold, int(p.decay * rate * .87f)));
    sweep = powf(end / cutoff, 32.0f / sweepFrames);
    damping = voice.damping;
    low = band = 0;
  }

  void control() {
    if (age <= sweepFrames) {
      const float g = cutoff;
      a1 = 1 / (1 + g * (g + damping));
      a2 = g * a1;
      a3 = g * a2;
      cutoff *= sweep;
    }
    float tune = age < bendFrames ? 1 + bend * (1 - float(age) / bendFrames) : 1;
    if (age < glideFrames) {
      tune *= slide;
      slide *= slideStep;
    }
    if (vibrato && age > 3200) {
      phase += vibratoStep * 32;
      tune += vibrato * pocket_sound::waves[0][phase >> 22] * fminf(1, (age - 3200) / 6800.0f);
    }
    body.osc.step = uint32_t(body.step * tune);
    color.osc.step = uint32_t(color.step * tune);
  }

  int sample() {
    if (delay) { --delay; return 0; }
    if (!(age & 31)) control();
    const float first = body.sample(age < hold), second = color.sample(age < hold);
    const float delta = first + (solo ? 0 : second) - low;
    const float b = a1 * band + a2 * delta;
    const float y = low + a2 * band + a3 * delta;
    band = 2 * b - band;
    low = 2 * y - low;
    ++age;
    return int(y + (solo ? second : 0));
  }
};

// Fixed polyphony. On a fast run, recycle the note nearest the end of
// its release instead of cutting off the most recent attack.
template<int capacity>
struct Part {
  Key notes[capacity];
  Key &allocate() {
    Key *soonest = notes;
    for (auto &key : notes) {
      if (key.age == key.length) return key;
      if (key.length + key.delay - key.age < soonest->length + soonest->delay - soonest->age)
        soonest = &key;
    }
    return *soonest;
  }
  void reset() {
    for (auto &key : notes) key.age = key.length = 0;
  }
  int sample(int &side) {
    int sum = 0;
    for (auto &key : notes) {
      if (key.age == key.length) continue;
      const int value = key.sample();
      sum += value;
      side += key.pan * value;
    }
    return sum;
  }
};

struct Band {
  Instrument lead, answer, bass, chords;
  Part<4> melody;
  Part<2> low;
  Part<7> keys;
  int previous, duckDepth, duckFrame, duckLength, duckFall, duckRise, master;
  int keyFilterL, keyFilterR, bassFilter, leadFilter;
  int keyCutoff, leadCutoff, bassCutoff;
  uint8_t style;
  uint32_t clock;

  void start(int id, int variation, bool chill) {
    const Profile &profile = profiles[id];
    style = id;
    clock = 0;
    const int main = selectPatch(chill && roll() < .72f ? mellowLead : profile.lead);
    const int reply = selectPatch(chill && roll() < .72f ? mellowAnswer : profile.answer, main);
    const bool custom = random(100) < variation;
    lead.build(main, pocket_sound::CustomLead, custom);
    answer.build(reply, pocket_sound::CustomAnswer, custom);
    bass.build(selectPatch(chill && roll() < .72f ? mellowBass : profile.bass), pocket_sound::CustomBass, random(100) < variation, true);
    chords.build(selectPatch(chill ? mellowChords : profile.chords, main, reply), pocket_sound::CustomKeys, false);
    melody.reset();
    low.reset();
    keys.reset();
    previous = duckFrame = duckLength = 0;
    duckDepth = id == House ? 0 : id == Trance ? 189 : id == Deep || id == Synthwave ? 133 : 72;
    keyFilterL = keyFilterR = bassFilter = leadFilter = 0;
    keyCutoff = id == Down || id == Deep ? 68 : 118;
    leadCutoff = id == Down || id == Deep ? 92 : 179;
    bassCutoff = id == Acid ? 122 : id == Dnb || id == Breaks ? 64 : 52;
    if (chill) {
      for (auto *v : {&lead, &answer, &chords, &bass}) {
        Patch &p = v->p;
        p.attack += v == &bass ? .009f : .018f;
        p.rise += .025f;
        p.bend *= .42f;
        p.mix *= .79f;
        p.cutoff *= .72f;
        p.decay *= 1.32f;
        p.release *= 1.22f;
      }
      duckDepth = int(duckDepth * .38f);
      keyCutoff = 68;
      leadCutoff = 92;
      if (id == Acid) bassCutoff = 52;
    }
    master = int(2.15f * profile.gain * 256);
  }

  void play(const Step &e, int eighth, int duration) {
    lead.evolve(clock);
    answer.evolve(clock);
    bass.evolve(clock);
    chords.evolve(clock++);
    if (e.kick && duckDepth) {
      duckFrame = 0;
      duckLength = duration * 94 / 100;
      duckFall = duckDepth * 65536 / 288;
      duckRise = duckDepth * 65536 / (duckLength - 288);
    }
    if (e.bass.midi) {
      low.allocate().start(bass, e.bass, eighth, duration, e.motion, e.slide ? previous : 0, false, 0);
      previous = e.bass.midi;
      if (e.repeat) {
        const Note extra{e.bass.midi, .52f, .33f * duration / eighth, e.bass.level, .62f};
        low.allocate().start(bass, extra, eighth, duration, e.motion, 0, false, 0);
      }
    }
    if (e.counter.midi) {
      const auto &voice = e.answer ? lead : answer;
      melody.allocate().start(voice, e.counter, eighth, duration, e.motion, 0, true, e.answer ? -43 : 52);
    }
    if (e.lead.midi) {
      const auto &voice = e.answer ? answer : lead;
      const int pan = e.answer ? 36 : -23;
      if (e.grace.midi) melody.allocate().start(voice, e.grace, eighth, duration, e.motion, 0, true, pan);
      melody.allocate().start(voice, e.lead, eighth, duration, e.motion, 0, true, pan);
    }
    for (int i = 0; i < 3; ++i) {
      if (!e.keys[i].midi) continue;
      const bool right = (i + ((style == Trance || style == Techno) ? e.pos : 0)) % 2;
      keys.allocate().start(chords, e.keys[i], eighth, duration, e.motion, 0, false, right ? 89 : -89);
    }
  }

  void mix(int drone, int vocal, int percussion, int &left, int &right,
           pocket_sound::Space &space, pocket_sound::BarEffects &effects) {
    int side = 0;
    const int chord = keys.sample(side);
    int duck = 256;
    if (duckFrame < duckLength) {
      const int drop = duckFrame < 288 ? duckFrame * duckFall : (duckLength - duckFrame) * duckRise;
      duck -= drop >> 16;
      ++duckFrame;
    }
    const int keyL = (chord - side / 256) * duck / 384;
    const int keyR = (chord + side / 256) * duck / 384;
    keyFilterL += (keyL - keyFilterL) * keyCutoff / 256;
    keyFilterR += (keyR - keyFilterR) * keyCutoff / 256;
    side = 0;
    const int line = melody.sample(side);
    leadFilter += (line - leadFilter) * leadCutoff / 256;
    const int leadPan = side / 384;
    const int tune = leadFilter * 181 / 256;
    int unused = 0;
    bassFilter += (low.sample(unused) - bassFilter) * bassCutoff / 256;
    const int backing = (keyFilterL + keyFilterR) / 2;
    const int dry = tune + drone + bassFilter + vocal;
    left = dry + keyFilterL - leadPan;
    right = dry + keyFilterR + leadPan;
    pocket_sound::Sends sends;
    effects.process(tune, backing, drone, left, right, sends);
    space.process(tune, backing + vocal + drone / 3, left, right, sends);
    // Even the claps and fill notes bypass the room and bar effects.
    left = (left + percussion) * master / 256;
    right = (right + percussion) * master / 256;
  }
};
}  // namespace electronic
