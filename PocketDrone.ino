#include <Arduino.h>
#include <I2S.h>
#include <pico/rand.h>
#include <math.h>

I2S audio(OUTPUT);
constexpr int rate = 32000;
constexpr int button = 15;
int16_t waves[4][1024];
struct Osc {
  uint32_t phase = 0, step = 0;
  uint8_t shape = 0;
  void tune(float hz) { step = uint32_t(hz * (4294967296.0 / rate)); }
  int sample() { phase += step; return waves[shape][phase >> 22]; }
};
Osc root, fifth, color, lead, swell;
uint32_t beat, remaining, duration;
int tonic, mode, leadShape;
const int scales[2][5] = {{0,2,4,7,9},{0,3,5,7,10}};
float hz(int midi) { return 440 * exp2f((midi - 69) / 12.0f); }

void newScene() {
  tonic = 36 + random(12);
  mode = random(2);
  beat = rate * 60 / random(48, 93);
  root.tune(hz(tonic));
  fifth.tune(hz(tonic + 7));
  color.tune(hz(tonic + (mode ? 3 : 4) + 12));
  root.shape = random(4);
  fifth.shape = random(4);
  color.shape = random(4);
  leadShape = random(4);
  swell.tune(1.0f / random(24, 76));
  swell.phase = 0xc0000000u;
  remaining = 0;
}

bool pressed() {
  static bool previous = HIGH, stable = HIGH;
  static uint32_t changed;
  bool reading = digitalRead(button);
  if (previous != reading) { previous = reading; changed = millis(); }
  if (stable == reading || millis() - changed < 25) return false;
  stable = reading;
  return stable == LOW;
}

void setup() {
  pinMode(button, INPUT_PULLUP);
  pinMode(22, OUTPUT);
  digitalWrite(22, LOW);
  for (int i = 0; i < 1024; i++) {
    float phase = float(i) / 1024.0f;
    float sine = sinf(phase * TWO_PI);
    float triangle = 1.0f - 4.0f * fabsf(phase - 0.5f);
    float saw = 2.0f * phase - 1.0f;
    float square = phase < 0.5f ? 1.0f : -1.0f;
    waves[0][i] = lroundf(32767 * sine);
    waves[1][i] = lroundf(32767 * triangle);
    waves[2][i] = lroundf(32767 * saw);
    waves[3][i] = lroundf(32767 * square);
  }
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
  static bool changing = false;
  if (pressed()) changing = true;
  for (int i = 0; i < 64; i++) {
    if (changing && --gain <= 0) { gain = 0; newScene(); changing = false; }
    else if (!changing && gain < 2048) ++gain;
    if (!remaining) {
      duration = beat * random(4, 13) / 2;
      lead.tune(hz(tonic + 24 + 12 * random(2) + scales[mode][random(5)]));
      lead.shape = leadShape;
      remaining = duration;
    }
    // Short attack, then a plucked decay and a little space before the next note.
    int attack = min(uint32_t(256), duration - remaining);
    int decay = int(remaining * 256 / duration);
    int melody = lead.sample() * attack / 256 * decay / 256 * decay / 256;
    int breath = (32768 + swell.sample()) / 256;
    int drone = (root.sample() / 3 + fifth.sample() / 5 + color.sample() / 6) * breath / 256;
    int16_t out = (drone / 12 + melody / 16) * gain / 2048;
    audio.write16(out, out);
    --remaining;
  }
}
