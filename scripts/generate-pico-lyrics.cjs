const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root, 'public/synth.js'), 'utf8'), context);
const { wordBank, sentenceWords, lyricTemplates, vowelFormants, consonantFormants, stopFrequencies } =
  vm.runInContext('({ wordBank, sentenceWords, lyricTemplates, vowelFormants, consonantFormants, stopFrequencies })', context);

const phones = [
  ...Object.entries(vowelFormants).map(([name, centers]) => [name, 'Vowel', centers]),
  ...Object.entries(consonantFormants).map(([name, centers]) => [name, 'Sonorant', centers]),
  ...Object.entries(stopFrequencies).map(([name, center]) => [name, 'Stop', [center]]),
  ...[['f', 3900], ['s', 5350], ['sh', 3020], ['th', 4050]].map(([name, center]) => [name, 'Fricative', [center]]),
  ['dh', 'Buzz', [1900]], ['z', 'Buzz', [4250]], ['h', 'Breath', [1400]]
];
const phoneIds = new Map(phones.map(([name], index) => [name, index]));
const words = [...sentenceWords.values()];
const wordIds = new Map(words.map(({ word }, index) => [word, index]));
const phonemes = [];
const wordRows = words.map(({ word, phonemes: pronunciation, light, stressedVowel }) => {
  const offset = phonemes.length;
  const stress = light ? -1 : stressedVowel ?? pronunciation.findIndex(phone => Object.hasOwn(vowelFormants, phone));
  for (const phone of pronunciation) {
    if (!phoneIds.has(phone)) throw new Error(`Unsupported phoneme "${phone}" in "${word}"`);
    phonemes.push(phoneIds.get(phone));
  }
  if (!light && !Object.hasOwn(vowelFormants, pronunciation[stress])) throw new Error(`Missing stress in "${word}"`);
  return `  {${offset}, ${pronunciation.length}, ${stress}}, // ${word}`;
});

const choices = [];
const slots = [];
const templates = lyricTemplates.map(template => {
  const first = slots.length;
  for (const slot of template) {
    const names = Array.isArray(slot) ? slot : [slot];
    slots.push([choices.length, names.length]);
    for (const name of names) {
      if (!wordIds.has(name)) throw new Error(`Unknown lyric word "${name}"`);
      choices.push(wordIds.get(name));
    }
  }
  return [first, template.length];
});
if (words.length > 256 || phonemes.length > 65535 || choices.length > 65535 || slots.length > 255) {
  throw new Error('Pico lyric table exceeds its index sizes');
}
if (!wordBank.every(({ word }, index) => wordIds.get(word) === index)) {
  throw new Error('Pico solo words must be first in the vocabulary');
}
const rows = (values, length = 18) => Array.from({ length: Math.ceil(values.length / length) }, (_, index) =>
  '  ' + values.slice(index * length, (index + 1) * length).join(', ') + ',').join('\n');
const recordRows = values => rows(values.map(value => '{' + value.join(', ') + '}'), 6);

const header = `#pragma once

// Generated from public/synth.js by scripts/generate-pico-lyrics.cjs.
#include <stdint.h>

namespace pocket_lyrics {
enum class Kind : uint8_t { Vowel, Sonorant, Stop, Fricative, Buzz, Breath };
enum class Phone : uint8_t { ${phones.map(([name]) => name).join(', ')} };
struct Formants { Kind kind; uint16_t center[3]; };
inline constexpr Formants formants[] = {
${phones.map(([name, kind, centers]) =>
  `  {Kind::${kind}, {${centers.join(', ')}}}, // ${name}`).join('\n')}
};

struct Word { uint16_t offset; uint8_t length; int8_t stress; };
inline constexpr uint8_t pronunciations[] = {
${rows(phonemes)}
};
inline constexpr Word words[] = {
${wordRows.join('\n')}
};
inline constexpr uint16_t soloCount = ${wordBank.length};
inline constexpr uint8_t maxWords = ${Math.max(...lyricTemplates.map(template => template.length))};

struct Slot { uint16_t offset; uint8_t count; };
struct LyricTemplate { uint8_t firstSlot, length; };
inline constexpr uint8_t choices[] = {
${rows(choices)}
};
inline constexpr Slot slots[] = {
${recordRows(slots)}
};
inline constexpr LyricTemplate templates[] = {
${recordRows(templates)}
};
}  // namespace pocket_lyrics
`;
fs.writeFileSync(path.join(root, 'PicoLyrics.h'), header);
