#include <Arduino.h>
#if defined(ARDUINO_ARCH_ESP32)
#include "MiniAudio.h"
#else
#include <I2S.h>
#include <pico/rand.h>
#endif
#include <math.h>
#include <algorithm>
#include "PicoVoice.h"
#include "PicoSound.h"
#include "SongSettings.h"
#include "ElectronicBand.h"

using pocket_sound::rate;
using pocket_sound::Osc;
constexpr int framesPerBlock = 64;

#if defined(ARDUINO_ARCH_ESP32)
pocket_mini::Bluetooth audio;
constexpr int button = pocket_mini::buttonPin;
static_assert(rate == pocket_mini::Pcm::sourceRate && framesPerBlock == pocket_mini::Pcm::blockSize);
pocket_sound::Space *space = nullptr;
#else
I2S audio(OUTPUT);
constexpr int button = 15;
pocket_sound::Space room;
constexpr auto space = &room;
#endif
pocket_voice::Voice<rate> singer;
electronic::Kit kit;
electronic::Score score;
electronic::Band band;
pocket_sound::BarEffects effects;

uint32_t hardwareSeed() {
#if defined(ARDUINO_ARCH_ESP32)
  return esp_random();
#else
  return get_rand_32();
#endif
}

uint32_t voiceSeed() {
#if defined(ARDUINO_ARCH_ESP32)
  // Replaying a song also reproduces the singer and lyric choices.
  return random(1, 0x7fffffffL);
#else
  return hardwareSeed();
#endif
}

// Each part rolls independently. Set to 100 for new spectra on every song.
constexpr int generatedVoicePercent = 50;
constexpr int maxDroneLayers = 4;
// Count whole frames so modulation stays on the music clock through pauses.
struct Swell {
  uint32_t index, remainder, length;
  Swell(uint32_t start = 0, uint32_t frames = 1) : length(frames) {
    const uint64_t phase = uint64_t(start) << 10;
    index = phase / length;
    remainder = phase % length;
  }
  int sample(unsigned offset) {
    // Periods are at least one beat. Carry the fractional table position
    // exactly, with no per-sample division even on minute-long cycles.
    const auto value = pocket_sound::waves[0][(index + offset) & 1023];
    remainder += 1024;
    if (remainder >= length) {
      remainder -= length;
      index = (index + 1) & 1023;
    }
    return value;
  }
};
Osc droneTones[maxDroneLayers];
uint8_t droneShadows[maxDroneLayers];
Swell droneSwells[maxDroneLayers], droneEnvelope, dronePulse;
int droneCount, droneOctave = -1, droneLevels[maxDroneLayers], droneTargets[maxDroneLayers];
uint32_t beat, beatRemaining = 0;
uint32_t framesPerBar, framesUntilSongChange, framesUntilLyric;
int swing, droneFilter, droneCutoff;

struct SongChoices {
  int8_t style = -1, scale = -1, droneOctave = -1, drone = -1;
};
SongChoices lastSong;
float hz(int midi) { return 440 * exp2f((midi - 69) / 12.0f); }

// Uniformly skip the previous choice without retrying.
int chooseOther(int count, int previous) {
  if (previous < 0) return random(count);
  const int index = random(count - 1);
  return index + (index >= previous);
}

// Keep common tones and move the other layers to the nearest free chord notes.
void tuneDrone(int root, int third, int fifth) {
  const int chord[] = {root, third, fifth};
  int pitches[maxDroneLayers];
  std::copy_n(droneTargets, droneCount, pitches);
  for (int i = 0; i < droneCount; ++i) {
    const int target = droneTargets[i];
    int distance = 36;
    for (int octave = 0; octave <= 24; octave += 12) {
      for (int note : chord) {
        const int candidate = octave + note;
        const int delta = abs(candidate - target);
        if (delta >= distance) continue;
        // A layer can keep its own note, but cannot take another layer's.
        if (delta && std::find(pitches, pitches + droneCount, candidate) != pitches + droneCount) continue;
        distance = delta;
        pitches[i] = candidate;
      }
    }
    droneTones[i].tune(hz(tonic + pitches[i]));
  }
}

void playSongStep(bool allowLyrics) {
  const int eighth = beat / 2;
  const bool lyricDue = allowLyrics && !framesUntilLyric && framesUntilSongChange > 12 * rate
      && !singer.active() && (score.clock / stepsPerBar) % 2;
  auto e = score.next((framesUntilSongChange + eighth / 2) / eighth, lyricDue || singer.active());
  electronic::relaxDrums(e, lastSong.style);
  beatRemaining = eighth + (e.pos % 2 ? -swing : swing);
  if (e.pulse) {
    int next = e.pos + 1;
    while (next < stepsPerBar && !(meter->pulses & (1u << next))) ++next;
    dronePulse = {0, uint32_t((next - e.pos) * eighth)};
  }
  if (!e.pos) {
    effects.downbeat((score.clock - 1) / stepsPerBar, framesPerBar, __builtin_popcount(meter->pulses));
    tuneDrone(scale->notes[e.chord[0]], scale->notes[e.chord[1]], scale->notes[e.chord[2]]);
    if (lyricDue && e.count) {
      const uint32_t duration = singer.start(beat, bpm >= 168, tonic, scale->notes, e.degrees, e.count, voiceSeed());
      framesUntilLyric = max(uint32_t(random(18, 31) * rate), duration + rate * 13 / 2);
    }
  }
  // Some kits add an implicit offbeat fill even when all hit flags are off.
  if (!e.rest) kit.trigger(e, beatRemaining);
  band.play(e, eighth, beatRemaining);
}

void randomizeDrone() {
  const int primary = pocket_sound::chooseTone(false, lastSong.drone);
  lastSong.drone = primary;
  const int secondary = pocket_sound::chooseTone(false, primary);
  droneOctave = chooseOther(3, lastSong.droneOctave);
  const int root = 12 * droneOctave;
  const int support = scale->support;
  int colors[7], colorCount = 0;
  for (int i = 1; i < scale->size; ++i) {
    const int n = scale->notes[i];
    if (n >= 2 && n <= 10 && n != 6 && n != support) colors[colorCount++] = n;
  }
  // Give high drones a lower anchor, and spread close seconds across registers.
  const int companions[] = {support, root == 24 ? 0 : 12 + support, root == 12 ? 0 : 12};
  const int companion = companions[random(3)];
  int upper = colors[random(colorCount)] + (random(2) ? 12 : 24);
  if (min(abs(upper - root), abs(upper - companion)) <= 2) upper += upper < 24 ? 12 : -12;
  const int intervals[] = {root, companion, upper, root < 24 ? 24 : companion == 0 ? 12 : 0};
  constexpr int levels[][maxDroneLayers] = {{33, 24}, {28, 20, 15}, {25, 18, 14, 11}};
  const float tempoBias = 1.0f + (bpm - 48) / 46.0f;
  const float phase = random(65536) / 65536.0f;
  droneCount = random(2, maxDroneLayers + 1);
  droneCutoff = int(28 + 44 * phase);
  droneFilter = 0;
  const bool custom = random(100) < generatedVoicePercent;
  if (custom) {
    pocket_sound::generateWave(pocket_sound::CustomDrone);
    pocket_sound::generateWave(pocket_sound::CustomShadow);
  }
  for (int i = 0; i < droneCount; ++i) {
    const int midi = tonic + intervals[i];
    const int level = levels[droneCount - 2][i];
    droneLevels[i] = midi >= 60 ? level * 5 / 8 : level;
    droneTargets[i] = intervals[i];
    droneTones[i].phase = 0;
    droneTones[i].shape = custom ? uint8_t(pocket_sound::CustomDrone) : i ? pocket_sound::related(primary) : primary;
    droneShadows[i] = custom ? uint8_t(pocket_sound::CustomShadow) : i ? pocket_sound::related(secondary) : secondary;
    const float seconds = 24 - i * 4 + 54 * powf(random(1000) / 1000.0f, tempoBias);
    const int bars = 2 * max(2, int(roundf(seconds * rate / (2 * framesPerBar))));
    const int offset = int((phase + float(i) / droneCount) * bars) % bars;
    droneSwells[i] = {offset * framesPerBar, bars * framesPerBar};
    if (i == 0) {
      const int fadeBars = 4 * max(1, int(roundf(bars * 1.25f / 4)));
      droneEnvelope = {0, fadeBars * framesPerBar};
    }
  }
}

void newScene() {
  const int id = chooseOther(electronic::styleCount, lastSong.style);
  lastSong.style = id;
  const auto &profile = electronic::profiles[id];
  tonic = 36 + random(12);
  bpm = random(profile.lo, profile.hi + 1);
  int roll = random(100), meterIndex = 0;
  while (roll >= profile.meters[meterIndex]) {
    roll -= profile.meters[meterIndex];
    ++meterIndex;
  }
  meter = &timeSignatures[meterIndex];
  stepsPerBar = meter->numerator * 8 / meter->denominator;
  constexpr int scaleCount = sizeof(scales) / sizeof(scales[0]);
  uint8_t choices[scaleCount];
  int count = 0;
  if (random(100) >= 13) {
    for (int i = 0; i < profile.scaleCount; ++i) {
      if (profile.scales[i] != lastSong.scale) choices[count++] = profile.scales[i];
    }
  }
  lastSong.scale = count ? choices[random(count)] : chooseOther(scaleCount, lastSong.scale);
  scale = &scales[lastSong.scale];
  beat = rate * 60 / bpm;
  framesPerBar = stepsPerBar * (beat / 2);
  space->reset(beat);
  randomizeDrone();
  lastSong.droneOctave = droneOctave;
  score.start(id, profile.center, profile.color, profile.vamp);
  band.start(id, generatedVoicePercent, score.chill);
  kit.reset(id, beat);
  effects.reset(score.chill);
  swing = int(beat / 2 * score.swing);
  singer.newSinger(bpm, score.leadOctave, voiceSeed());
  framesUntilLyric = random(6 * rate, 20 * rate + 1);
  const uint32_t phrase = 4 * framesPerBar;
  const uint32_t first = max(uint32_t(score.sectionCount), (300 * rate + phrase - 1) / phrase);
  framesUntilSongChange = random(first, 900 * rate / phrase + 1) * phrase;
  beatRemaining = 0;
}

#if defined(ARDUINO_ARCH_ESP32)
// Only retain the inputs to the generator. History lasts until sleep/reset
// and never writes to flash. Next always starts a fresh branch.
struct SongHistory {
  struct Entry { uint32_t seed; SongChoices avoid; };
  static constexpr int capacity = 16;
  Entry songs[capacity];
  int current = 0, count = 0;

  void start(bool previous) {
    if (previous && count) {
      if (count > 1) {
        current = (current + capacity - 1) % capacity;
        --count;
      }
    } else {
      current = (current + 1) % capacity;
      songs[current] = {hardwareSeed() | 1u, lastSong};
      if (count < capacity) ++count;
    }
    const auto &song = songs[current];
    lastSong = song.avoid;
    randomSeed(song.seed);
    newScene();
    Serial.printf("Song %08lx, %s%s, %d BPM, %d/%d\n", (unsigned long)song.seed,
                  electronic::profiles[lastSong.style].name, score.chill ? " (chill)" : "", bpm,
                  meter->numerator, meter->denominator);
  }
};
SongHistory history;
#endif

enum class ButtonEvent { None, Tap, Pause, Resume, Pair, Sleep };

struct PlaybackButton {
  ButtonEvent update(uint32_t now, bool paused) {
    constexpr uint32_t debounceMs = 25;
    constexpr uint32_t holdMs = 700;
    // Poll outside the sample loop. On Pico, BOOTSEL briefly pauses flash access.
    if (now - lastPoll >= 8) {
      lastPoll = now;
#if defined(ARDUINO_ARCH_ESP32)
      const bool down = digitalRead(button) == LOW;
#else
      const bool down = digitalRead(button) == LOW || BOOTSEL;
#endif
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
        } else {
          // Resolve extended holds on release, so going to sleep never scans.
#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
          if (now - holdStarted >= pocket_mini::sleepMs) return ButtonEvent::Sleep;
#endif
#if defined(ARDUINO_ARCH_ESP32)
          if (now - holdStarted >= pocket_mini::pairMs) return ButtonEvent::Pair;
#endif
          if (!consumed) return ButtonEvent::Tap;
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
  uint32_t heldFor(uint32_t now) const { return pressed ? now - holdStarted : 0; }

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
#if defined(ARDUINO_ARCH_ESP32)
  Serial.begin(115200);
  pocket_mini::setupControls();
  // ESP32 limits static DRAM separately from available heap. Reserve the
  // entire echo and room buffer once, before starting Bluetooth.
  space = new (std::nothrow) pocket_sound::Space{};
  if (!space || !audio.begin()) {
    Serial.printf("Mini startup failed. Largest free block %u bytes.\n", ESP.getMaxAllocHeap());
    while (true) delay(1000);
  }
#else
  pinMode(button, INPUT_PULLUP);
  pinMode(22, OUTPUT);
  digitalWrite(22, LOW);
#endif
  pocket_sound::buildWaves();
#if defined(ARDUINO_ARCH_ESP32)
  history.start(false);
#else
  randomSeed(hardwareSeed() | 1u);
  newScene();
  audio.setBCLK(10);  // Word select follows on GP11.
  audio.setDATA(9);
  audio.setBitsPerSample(16);
  audio.setBuffers(8, 128);  // Headroom for composing the next phrase.
  if (!audio.begin(rate)) while (true) delay(100);
  digitalWrite(22, HIGH);
#endif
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
#if defined(ARDUINO_ARCH_ESP32)
  static bool previous = false;
  using Key = pocket_mini::Bluetooth::Key;
  const Key key = audio.poll(now);
  if (key != Key::None) {
    taps = {};  // A pending single tap must not trigger a second switch.
    if (key == Key::Play || key == Key::Pause) {
      paused = key == Key::Pause;
      Serial.println(paused ? "Remote pause." : "Remote play.");
    } else {
      previous = key == Key::Previous;
      Serial.println(previous ? "Remote previous." : "Remote next.");
      fadeInterval = 6;  // 384 ms per side, with no tap recognition delay.
      changing = true;
    }
  }
#endif
  const auto event = playbackButton.update(now, paused);
#if defined(ARDUINO_ADAFRUIT_FEATHER_ESP32_V2)
  audio.indicator(now, playbackButton.heldFor(now));
  if (event == ButtonEvent::Sleep) {
    audio.sleep();
    return;
  }
#endif
#if defined(ARDUINO_ARCH_ESP32)
  if (event == ButtonEvent::Pair) {
    taps = {};
    paused = false;
    audio.pair();
  }
#endif
  if (event == ButtonEvent::Pause || event == ButtonEvent::Resume) {
    paused = event == ButtonEvent::Pause;
    taps = {};
  }
  // Let an in-progress press resolve before committing a pending single tap.
  const auto action = !paused && !playbackButton.isDown()
      ? taps.update(event == ButtonEvent::Tap, now) : TapAction::None;
  if (action == TapAction::Randomize) {
#if defined(ARDUINO_ARCH_ESP32)
    previous = false;
#endif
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
#if defined(ARDUINO_ARCH_ESP32)
  // A skip while paused selects the song silently, ready for PLAY.
  if (changing && paused && outputGain == 0) {
    history.start(previous);
    gain = gainDivider = 0;
    changing = previous = false;
  }
  if (!audio.beginBlock(now, paused)) {
    delay(1);
    return;
  }
#endif
  const int wantedGain = paused ? 0 : targetGain;
  for (int i = 0; i < framesPerBlock; i++) {
    if (outputGain != wantedGain) outputGain += outputGain < wantedGain ? 1 : -1;
    if (paused && outputGain == 0) {
      audio.write16(0, 0);
      continue;
    }
    if (!paused && ++gainDivider >= fadeInterval) {
      gainDivider = 0;
      if (changing && --gain <= 0) {
        gain = 0;
#if defined(ARDUINO_ARCH_ESP32)
        history.start(previous);
        previous = false;
#else
        newScene();
#endif
        changing = false;
      } else if (!changing && gain < 2048) ++gain;
    }
    // Fade the final phrase so the first kick of the new track is on
    // its own downbeat. Only one synth bank is needed during a transition.
    if (!paused && !changing && framesUntilSongChange <= 56 * 2048) {
      fadeInterval = 56;
      gainDivider = 0;
      changing = true;
    }
    if (framesUntilSongChange) --framesUntilSongChange;
    if (framesUntilLyric) --framesUntilLyric;
    if (!beatRemaining) {
      playSongStep(!changing && !paused);
    }
    int drone = 0;
    for (int layer = 0; layer < droneCount; ++layer) {
      const int amount = (32768 + droneSwells[layer].sample(256)) >> 8;
      Osc &tone = droneTones[layer];
      const int primary = tone.sample();
      const int shadow = pocket_sound::waves[droneShadows[layer]][tone.phase >> 22];
      const int value = primary * (amount * 7 / 8) + shadow * ((256 - amount) / 2);
      drone += value * droneLevels[layer] / (256 * 1024);
    }
    // Shared 0–80% swell over whole bars, with a smaller accent on each pulse.
    const int dip = (32768 - droneEnvelope.sample(0) + 128) >> 8;
    const int accent = 232 + ((24 * dronePulse.sample(256) + 16384) >> 15);
    drone = drone * (65536 - dip * dip) / 81920 * accent / 256;
    droneFilter += (drone - droneFilter) * droneCutoff / 256;
    int left, right;
    band.mix(droneFilter * 181 / 256, singer.sample() * 3 / 8, kit.sample(), left, right, *space, effects);
    const int combinedGain = gain * outputGain / volumeScale;
    const int cue = volumeBeep.sample();
    audio.write16(constrain(left * combinedGain / 2048 + cue, -32768, 32767),
                  constrain(right * combinedGain / 2048 + cue, -32768, 32767));
    --beatRemaining;
  }
#if defined(ARDUINO_ARCH_ESP32)
  audio.endBlock();
#endif
}
