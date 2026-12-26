// Build with c++ -std=c++17 -O2 -pthread -I. scripts/check-mini-pcm.cpp -o /tmp/check-mini-pcm
#include "MiniPcm.h"
#include <array>
#include <cassert>
#include <cstdio>
#include <thread>

using pocket_mini::Pcm;

struct Stereo { int16_t l, r; };
static_assert(sizeof(Stereo) == 4);

static Stereo sample(uint32_t i) {
  return {int16_t((i * 7919u) & 65535u), int16_t((i * 3433u) & 65535u)};
}

static Stereo expected(uint32_t index) {
  const uint64_t pos = uint64_t(index) * Pcm::sourceRate;
  const auto i = uint32_t(pos / Pcm::outputRate);
  const int64_t f = pos % Pcm::outputRate;
  const auto a = sample(i), b = sample(i + 1);
  return {int16_t(a.l + (b.l - a.l) * f / Pcm::outputRate),
          int16_t(a.r + (b.r - a.r) * f / Pcm::outputRate)};
}

int main() {
  Pcm q;
  constexpr uint32_t seconds = 60, frames = Pcm::sourceRate * seconds;
  std::array<Stereo, 1103> out;
  uint32_t played = 0;
  auto consume = [&](uint32_t length) {
    auto n = int32_t(length * sizeof(Stereo));
    assert(q.supply(reinterpret_cast<uint8_t *>(out.data()), n) == n);
    for (uint32_t i = 0; i < length; ++i) {
      const Stereo ref = expected(played++);
      assert(ref.l == out[i].l && ref.r == out[i].r);
    }
  };

  // Different request sizes force arbitrary splits across the end of the ring.
  for (uint32_t i = 0; i < frames; i += Pcm::blockSize) {
    if (!q.hasRoom()) consume(1 + (played * 17u + 72u) % out.size());
    while (!q.hasRoom()) consume(512);
    for (uint32_t j = i; j < i + Pcm::blockSize; ++j) q.write16(sample(j).l, sample(j).r);
    q.publish();
    assert(q.queued() <= Pcm::capacity);
  }
  // Linear interpolation needs the first sample of the following second.
  if (!q.hasRoom()) consume(512);
  q.write16(sample(frames).l, sample(frames).r);
  q.publish();
  while (q.queued()) consume(std::min(q.queued(), uint32_t(out.size())));
  assert(played == seconds * Pcm::outputRate && q.underruns() == 0);

  q.write16(-3, 42);
  q.publish();
  assert(q.supply(nullptr, -1) == 0 && !q.queued());
  std::array<uint8_t, 8> silence;
  silence.fill(42);
  assert(q.supply(silence.data(), 8) == 8 && q.underruns() == 1);
  for (auto one : silence) assert(one == 0);

  // Exercise both cores' access patterns. A silent frame during an intentional
  // underrun is okay, a duplicate, missing or torn music frame is not.
  Pcm s;
  constexpr int blocks = 12000;
  std::thread producer([&] {
    for (int i = 0; i < blocks; ++i) {
      while (!s.hasRoom()) std::this_thread::yield();
      for (uint32_t j = 0; j < Pcm::blockSize; ++j) s.write16(i + 1, -i - 1);
      s.publish();
    }
  });
  uint32_t checked = 0;
  constexpr uint32_t expectedCount = ((blocks * Pcm::blockSize - 1) * 441 + 319) / 320;
  while (checked < expectedCount) {
    s.supply(reinterpret_cast<uint8_t *>(out.data()), sizeof(out));
    for (auto v : out) {
      assert(v.l == -v.r);
      if (v.l) {
        assert(v.l == 1 + (uint64_t(checked) * 320 / 441) / Pcm::blockSize);
        ++checked;
      }
    }
    std::this_thread::yield();
  }
  producer.join();
  assert(checked == expectedCount && s.queued() == 0);
  std::printf("Passed %u interpolated and %u concurrent stereo frames, flush and silence.\n", played, checked);
}
