#pragma once
#include <stdint.h>

struct TimeSignature {
  uint8_t numerator, denominator;
  uint16_t pulses;
  int8_t firstSnare, secondSnare, secondaryKick;
};
// Each bit marks a pulse on the eighth-note grid, starting at the downbeat.
constexpr TimeSignature timeSignatures[] = {
  {3, 4, (1 << 0) | (1 << 2) | (1 << 4), 2, -1, -1},
  {4, 4, (1 << 0) | (1 << 2) | (1 << 4) | (1 << 6), 2, 6, -1},
  {5, 4, (1 << 0) | (1 << 2) | (1 << 4) | (1 << 6) | (1 << 8), 2, 8, 6},
  {6, 8, (1 << 0) | (1 << 3), 3, -1, -1},
  {7, 8, (1 << 0) | (1 << 2) | (1 << 4), 2, -1, 4}
};
const TimeSignature *meter;
uint8_t stepsPerBar;
int tonic, bpm;
struct Scale {
  uint8_t size;
  uint8_t notes[7];
  uint8_t support = 7;
};
constexpr Scale scales[] = {
  {5, {0, 2, 4, 7, 9}},         // Major pentatonic
  {5, {0, 3, 5, 7, 10}},        // Minor pentatonic
  {7, {0, 2, 4, 5, 7, 9, 11}},   // Major
  {7, {0, 2, 3, 5, 7, 8, 10}},   // Natural minor
  {7, {0, 2, 3, 5, 7, 9, 10}},   // Dorian
  {7, {0, 1, 3, 5, 7, 8, 10}},   // Phrygian
  {7, {0, 2, 4, 6, 7, 9, 11}},   // Lydian
  {7, {0, 2, 4, 5, 7, 9, 10}},   // Mixolydian
  {7, {0, 2, 3, 5, 7, 8, 11}},   // Harmonic minor
  {7, {0, 2, 3, 5, 7, 9, 11}},   // Melodic minor
  {6, {0, 3, 5, 6, 7, 10}},      // Minor blues
  {5, {0, 2, 3, 7, 8}},         // Hirajoshi
  {5, {0, 1, 5, 7, 10}},        // In Sen
  {5, {0, 1, 5, 6, 10}, 5},     // Iwato
  {6, {0, 2, 4, 6, 8, 10}, 8},  // Whole tone
  {7, {0, 2, 3, 6, 7, 8, 11}},  // Hungarian minor
  {7, {0, 1, 4, 5, 7, 8, 11}}   // Double harmonic
};
const Scale *scale;
