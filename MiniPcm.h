#pragma once

#include <algorithm>
#include <atomic>
#include <cstdint>
#include <cstring>

namespace pocket_mini {
// One writer (the synth) and one reader (Bluetooth). The radio never waits
// for the music thread, allocates memory, or calls the synth from its callback.
class Pcm {
 public:
  static constexpr int sourceRate = 32000, outputRate = 44100;
  static constexpr uint32_t blockSize = 64;
  static constexpr uint32_t capacity = 4096;
  static constexpr uint32_t maxOutput = (blockSize * 441 + 319) / 320;

  // Producer only. Publish a complete block with a single release store.
  uint32_t queued() const { return next - read.load(std::memory_order_acquire); }
  bool hasRoom() const { return queued() <= capacity - maxOutput; }
  void write16(int16_t left, int16_t right) {
    // ESP-IDF 5.5's internal SBC encoder expects 44.1 kHz stereo. Keep the
    // 32 kHz composition clock and carry the exact 320/441 phase across blocks.
    if (primed) {
      while (phase < 441) {
        frames[next++ & (capacity - 1)] = {
          interpolate(previous.left, left), interpolate(previous.right, right)
        };
        phase += 320;
      }
      phase -= 441;
    }
    primed = true;
    previous = {left, right};
  }
  void publish() { written.store(next, std::memory_order_release); }
  uint32_t underruns() const { return misses.load(std::memory_order_relaxed); }

  // Consumer only. A request for -1 is Bluedroid's flush indication.
  int32_t supply(uint8_t *out, int32_t bytes) {
    const uint32_t end = written.load(std::memory_order_acquire);
    if (bytes == -1) read.store(end, std::memory_order_release);
    if (!out || bytes <= 0) return 0;
    const uint32_t start = read.load(std::memory_order_relaxed);
    const uint32_t offset = start & (capacity - 1);
    const uint32_t count = std::min(uint32_t(bytes / sizeof(Frame)), end - start);
    const uint32_t first = std::min(count, capacity - offset);
    std::memcpy(out, frames + offset, first * sizeof(Frame));
    if (count > first) std::memcpy(out + first * sizeof(Frame), frames, (count - first) * sizeof(Frame));
    read.store(start + count, std::memory_order_release);
    if (count * sizeof(Frame) < uint32_t(bytes)) {
      std::memset(out + count * sizeof(Frame), 0, bytes - count * sizeof(Frame));
      misses.store(misses.load(std::memory_order_relaxed) + 1, std::memory_order_relaxed);
    }
    return bytes;
  }

 private:
  struct Frame { int16_t left, right; };
  static_assert(sizeof(Frame) == 4 && (capacity & (capacity - 1)) == 0);
  Frame frames[capacity], previous{};
  bool primed = false;
  int phase = 0;
  int16_t interpolate(int a, int b) const { return int16_t(a + (b - a) * phase / 441); }
  uint32_t next = 0;
  std::atomic<uint32_t> written{0}, read{0}, misses{0};
};
}  // namespace pocket_mini
