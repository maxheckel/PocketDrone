const minBpm = 48, maxBpm = 240;
const scaleOptions = [
  { name: 'Major pentatonic', notes: [0, 2, 4, 7, 9] },
  { name: 'Minor pentatonic', notes: [0, 3, 5, 7, 10] },
  { name: 'Major', notes: [0, 2, 4, 5, 7, 9, 11] },
  { name: 'Natural minor', notes: [0, 2, 3, 5, 7, 8, 10] },
  { name: 'Dorian', notes: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'Phrygian', notes: [0, 1, 3, 5, 7, 8, 10] },
  { name: 'Lydian', notes: [0, 2, 4, 6, 7, 9, 11] },
  { name: 'Mixolydian', notes: [0, 2, 4, 5, 7, 9, 10] },
  { name: 'Harmonic minor', notes: [0, 2, 3, 5, 7, 8, 11] },
  { name: 'Melodic minor', notes: [0, 2, 3, 5, 7, 9, 11] },
  { name: 'Minor blues', notes: [0, 3, 5, 6, 7, 10] },
  { name: 'Hirajoshi', notes: [0, 2, 3, 7, 8] },
  { name: 'In Sen', notes: [0, 1, 5, 7, 10] },
  { name: 'Iwato', notes: [0, 1, 5, 6, 10] },
  { name: 'Whole tone', notes: [0, 2, 4, 6, 8, 10] },
  { name: 'Hungarian minor', notes: [0, 2, 3, 6, 7, 8, 11] },
  { name: 'Double harmonic', notes: [0, 1, 4, 5, 7, 8, 11] }
];
const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const timeSignatures = [
  { numerator: 3, denominator: 4, pulses: [0, 2, 4], backbeats: [2] },
  { numerator: 4, denominator: 4, pulses: [0, 2, 4, 6], backbeats: [2, 6] },
  { numerator: 5, denominator: 4, pulses: [0, 2, 4, 6, 8], backbeats: [2, 8], secondaryKick: 6 },
  { numerator: 6, denominator: 8, pulses: [0, 3], backbeats: [3] },
  { numerator: 7, denominator: 8, pulses: [0, 2, 4], backbeats: [2], secondaryKick: 4 }
];
// At most eight harmonics so these shapes also fit the Pico's 32 kHz tables.
const harmonics = {
  sine: [1],
  triangle: [1, 0, -0.18, 0, 0.05, 0, -0.02],
  flute: [1, 0.23, 0.04, 0, -0.05],
  square: [1, 0, 0.42, 0, 0.22, 0, 0.12],
  clarinet: [1, 0.035, 0.86, 0, -0.26, 0, 0.12],
  pipe: [1, 0, -0.56, 0, 0.28, 0, -0.14],
  sawtooth: [1, 0.54, 0.32, 0.22, 0.16, 0.11, 0.08, 0.05],
  pulse: [1, 0.72, 0.19, -0.21, -0.24, -0.11, 0.04, 0.1],
  brass: [1, 0.84, 0.65, 0.55, 0.4, 0.28, 0.18, 0.12],
  drawbar: [1, 0.82, 0, -0.28, 0, 0.16],
  organ: [0.66, 1, 0, 0.45, 0, 0, 0, 0.1],
  choir: [0.74, 1, -0.14, 0, 0, 0.32, 0, -0.21],
  reed: [0.8, -0.24, 0.73, 0.21, 0, -0.12],
  string: [1, -0.53, 0.08, 0.33, -0.24, 0.19, 0.22, -0.13],
  vowel: [0.88, 0.14, -0.21, 0.92, 0.46, 0, -0.14],
  glass: [1, 0.08, 0, 0, 0.42, 0, 0, 0.19],
  tine: [1, 0, 0, -0.11, 0, 0.12, 0.58],
  chime: [0.82, 0, -0.16, 0.53, 0, -0.09, 0, 0.51]
};
const waveformNames = Object.keys(harmonics);
const families = [
  ['sine', 'triangle', 'flute'],
  ['square', 'clarinet', 'pipe'],
  ['sawtooth', 'pulse', 'brass'],
  ['drawbar', 'organ', 'choir'],
  ['reed', 'string', 'vowel'],
  ['glass', 'tine', 'chime']
];
const family = Object.fromEntries(families.flatMap(group => group.map(name => [name, group])));
const bassShapes = ['sine', 'triangle', 'square', 'clarinet', 'sawtooth', 'pulse', 'brass',
  'drawbar', 'reed', 'string', 'glass', 'tine'];
const padShapes = ['sine', 'triangle', 'sawtooth', 'square', 'organ', 'glass', 'reed', 'pulse'];
const choose = (random, list) => list[Math.floor(random() * list.length)];

function chooseTone(random, pool, ...avoid) {
  const excluded = avoid.map(shape => family[shape]);
  return choose(random, pool.filter(shape => !excluded.includes(family[shape])));
}

const wordBank = [
  { word: 'horizon', phonemes: ['h', 'schwa', 'r', 'eye', 'z', 'schwa', 'n'], stressedVowel: 3 },
  { word: 'interplay', phonemes: ['ih', 'n', 't', 'er', 'p', 'l', 'ay'] },
  { word: 'becoming', phonemes: ['b', 'ih', 'k', 'uh', 'm', 'ih', 'ng'] },
  { word: 'silence', phonemes: ['s', 'eye', 'l', 'uh', 'n', 's'] },
  { word: 'wonder', phonemes: ['w', 'uh', 'n', 'd', 'er'], stressedVowel: 1 },
  { word: 'luminous', phonemes: ['l', 'oo', 'm', 'ih', 'n', 'uh', 's'] },
  { word: 'threshold', phonemes: ['th', 'r', 'eh', 'sh', 'oh', 'l', 'd'] },
  { word: 'elsewhere', phonemes: ['eh', 'l', 's', 'w', 'eh', 'r'] },
  { word: 'resonance', phonemes: ['r', 'eh', 'z', 'uh', 'n', 'uh', 'n', 's'] },
  { word: 'infinity', phonemes: ['ih', 'n', 'f', 'ih', 'n', 'ih', 't', 'ee'] },
  { word: 'ephemeral', phonemes: ['eh', 'f', 'uh', 'm', 'er', 'uh', 'l'] },
  { word: 'remember', phonemes: ['r', 'ih', 'm', 'eh', 'm', 'b', 'er'] },
  { word: 'stillness', phonemes: ['s', 't', 'ih', 'l', 'n', 'eh', 's'] },
  { word: 'transcendence', phonemes: ['t', 'r', 'ae', 'n', 's', 'eh', 'n', 's'] },
  { word: 'tenderness', phonemes: ['t', 'eh', 'n', 'd', 'er', 'n', 'eh', 's'] },
  { word: 'possibility', phonemes: ['p', 'uh', 's', 'ih', 'b', 'ih', 'l', 'ih', 't', 'ee'] },
  { word: 'dawn', phonemes: ['d', 'ah', 'n'] },
  { word: 'dusk', phonemes: ['d', 'uh', 's', 'k'] },
  { word: 'mist', phonemes: ['m', 'ih', 's', 't'] },
  { word: 'rain', phonemes: ['r', 'ay', 'n'] },
  { word: 'snow', phonemes: ['s', 'n', 'oh'] },
  { word: 'frost', phonemes: ['f', 'r', 'ah', 's', 't'] },
  { word: 'thunder', phonemes: ['th', 'uh', 'n', 'd', 'er'], stressedVowel: 1 },
  { word: 'storm', phonemes: ['s', 't', 'oh', 'r', 'm'] },
  { word: 'wind', phonemes: ['w', 'ih', 'n', 'd'] },
  { word: 'haze', phonemes: ['h', 'ay', 'z'] },
  { word: 'moon', phonemes: ['m', 'oo', 'n'] },
  { word: 'starlight', phonemes: ['s', 't', 'ah', 'r', 'l', 'eye', 't'], stressedVowel: 2 },
  { word: 'sunlight', phonemes: ['s', 'uh', 'n', 'l', 'eye', 't'], stressedVowel: 1 },
  { word: 'twilight', phonemes: ['t', 'w', 'eye', 'l', 'eye', 't'], stressedVowel: 2 },
  { word: 'moonlight', phonemes: ['m', 'oo', 'n', 'l', 'eye', 't'], stressedVowel: 1 },
  { word: 'night', phonemes: ['n', 'eye', 't'] },
  { word: 'star', phonemes: ['s', 't', 'ah', 'r'] },
  { word: 'sky', phonemes: ['s', 'k', 'eye'] },
  { word: 'eclipse', phonemes: ['ih', 'k', 'l', 'ih', 'p', 's'], stressedVowel: 3 },
  { word: 'comet', phonemes: ['k', 'ah', 'm', 'ih', 't'], stressedVowel: 1 },
  { word: 'brook', phonemes: ['b', 'r', 'oo', 'k'] },
  { word: 'stream', phonemes: ['s', 't', 'r', 'ee', 'm'] },
  { word: 'lake', phonemes: ['l', 'ay', 'k'] },
  { word: 'sea', phonemes: ['s', 'ee'] },
  { word: 'tide', phonemes: ['t', 'eye', 'd'] },
  { word: 'reef', phonemes: ['r', 'ee', 'f'] },
  { word: 'sand', phonemes: ['s', 'ae', 'n', 'd'] },
  { word: 'shore', phonemes: ['sh', 'oh', 'r'] },
  { word: 'delta', phonemes: ['d', 'eh', 'l', 't', 'schwa'], stressedVowel: 1 },
  { word: 'ripple', phonemes: ['r', 'ih', 'p', 'schwa', 'l'], stressedVowel: 1 },
  { word: 'pine', phonemes: ['p', 'eye', 'n'] },
  { word: 'fern', phonemes: ['f', 'er', 'n'] },
  { word: 'moss', phonemes: ['m', 'ah', 's'] },
  { word: 'elm', phonemes: ['eh', 'l', 'm'] },
  { word: 'cedar', phonemes: ['s', 'ee', 'd', 'er'], stressedVowel: 1 },
  { word: 'bark', phonemes: ['b', 'ah', 'r', 'k'] },
  { word: 'glade', phonemes: ['g', 'l', 'ay', 'd'] },
  { word: 'meadow', phonemes: ['m', 'eh', 'd', 'oh'], stressedVowel: 1 },
  { word: 'stone', phonemes: ['s', 't', 'oh', 'n'] },
  { word: 'earth', phonemes: ['er', 'th'] },
  { word: 'bloom', phonemes: ['b', 'l', 'oo', 'm'] },
  { word: 'petal', phonemes: ['p', 'eh', 't', 'schwa', 'l'], stressedVowel: 1 },
  { word: 'root', phonemes: ['r', 'oo', 't'] },
  { word: 'seed', phonemes: ['s', 'ee', 'd'] },
  { word: 'garden', phonemes: ['g', 'ah', 'r', 'd', 'schwa', 'n'], stressedVowel: 1 },
  { word: 'pollen', phonemes: ['p', 'ah', 'l', 'schwa', 'n'], stressedVowel: 1 },
  { word: 'leaf', phonemes: ['l', 'ee', 'f'] },
  { word: 'thorn', phonemes: ['th', 'oh', 'r', 'n'] },
  { word: 'green', phonemes: ['g', 'r', 'ee', 'n'] },
  { word: 'honey', phonemes: ['h', 'uh', 'n', 'ee'], stressedVowel: 1 },
  { word: 'ember', phonemes: ['eh', 'm', 'b', 'er'], stressedVowel: 0 },
  { word: 'flare', phonemes: ['f', 'l', 'eh', 'r'] },
  { word: 'spark', phonemes: ['s', 'p', 'ah', 'r', 'k'] },
  { word: 'flame', phonemes: ['f', 'l', 'ay', 'm'] },
  { word: 'ash', phonemes: ['ae', 'sh'] },
  { word: 'cinder', phonemes: ['s', 'ih', 'n', 'd', 'er'], stressedVowel: 1 },
  { word: 'glow', phonemes: ['g', 'l', 'oh'] },
  { word: 'heat', phonemes: ['h', 'ee', 't'] },
  { word: 'candle', phonemes: ['k', 'ae', 'n', 'd', 'schwa', 'l'], stressedVowel: 1 },
  { word: 'lantern', phonemes: ['l', 'ae', 'n', 't', 'er', 'n'], stressedVowel: 1 },
  { word: 'echo', phonemes: ['eh', 'k', 'oh'], stressedVowel: 0 },
  { word: 'pulse', phonemes: ['p', 'uh', 'l', 's'] },
  { word: 'tempo', phonemes: ['t', 'eh', 'm', 'p', 'oh'], stressedVowel: 1 },
  { word: 'tone', phonemes: ['t', 'oh', 'n'] },
  { word: 'note', phonemes: ['n', 'oh', 't'] },
  { word: 'chord', phonemes: ['k', 'oh', 'r', 'd'] },
  { word: 'drone', phonemes: ['d', 'r', 'oh', 'n'] },
  { word: 'hum', phonemes: ['h', 'uh', 'm'] },
  { word: 'shimmer', phonemes: ['sh', 'ih', 'm', 'er'], stressedVowel: 1 },
  { word: 'signal', phonemes: ['s', 'ih', 'g', 'n', 'schwa', 'l'], stressedVowel: 1 },
  { word: 'dream', phonemes: ['d', 'r', 'ee', 'm'] },
  { word: 'sleep', phonemes: ['s', 'l', 'ee', 'p'] },
  { word: 'rest', phonemes: ['r', 'eh', 's', 't'] },
  { word: 'breath', phonemes: ['b', 'r', 'eh', 'th'] },
  { word: 'peace', phonemes: ['p', 'ee', 's'] },
  { word: 'calm', phonemes: ['k', 'ah', 'm'] },
  { word: 'hope', phonemes: ['h', 'oh', 'p'] },
  { word: 'trust', phonemes: ['t', 'r', 'uh', 's', 't'] },
  { word: 'grace', phonemes: ['g', 'r', 'ay', 's'] },
  { word: 'solace', phonemes: ['s', 'ah', 'l', 'ih', 's'], stressedVowel: 1 },
  { word: 'depth', phonemes: ['d', 'eh', 'p', 'th'] },
  { word: 'distance', phonemes: ['d', 'ih', 's', 't', 'schwa', 'n', 's'], stressedVowel: 1 },
  { word: 'drift', phonemes: ['d', 'r', 'ih', 'f', 't'] },
  { word: 'memory', phonemes: ['m', 'eh', 'm', 'er', 'ee'], stressedVowel: 1 },
  { word: 'time', phonemes: ['t', 'eye', 'm'] },
  { word: 'space', phonemes: ['s', 'p', 'ay', 's'] },
  { word: 'form', phonemes: ['f', 'oh', 'r', 'm'] },
  { word: 'shadow', phonemes: ['sh', 'ae', 'd', 'oh'], stressedVowel: 1 },
  { word: 'spirit', phonemes: ['s', 'p', 'ih', 'r', 'ih', 't'], stressedVowel: 2 },
  { word: 'soul', phonemes: ['s', 'oh', 'l'] },
  { word: 'clarity', phonemes: ['k', 'l', 'eh', 'r', 'ih', 't', 'ee'], stressedVowel: 2 },
  { word: 'kinship', phonemes: ['k', 'ih', 'n', 'sh', 'ih', 'p'], stressedVowel: 1 },
  { word: 'meaning', phonemes: ['m', 'ee', 'n', 'ih', 'ng'], stressedVowel: 1 },
  { word: 'patience', phonemes: ['p', 'ay', 'sh', 'schwa', 'n', 's'], stressedVowel: 1 },
  { word: 'kindness', phonemes: ['k', 'eye', 'n', 'd', 'n', 'schwa', 's'], stressedVowel: 1 },
  { word: 'strength', phonemes: ['s', 't', 'r', 'eh', 'ng', 'th'] },
  { word: 'unknown', phonemes: ['uh', 'n', 'n', 'oh', 'n'], stressedVowel: 3 },
  { word: 'renewal', phonemes: ['r', 'ih', 'n', 'oo', 'schwa', 'l'], stressedVowel: 3 },
  { word: 'awakening', phonemes: ['schwa', 'w', 'ay', 'k', 'schwa', 'n', 'ih', 'ng'], stressedVowel: 2 },
  { word: 'freedom', phonemes: ['f', 'r', 'ee', 'd', 'schwa', 'm'], stressedVowel: 2 },
  ...[
    ['harbor', 'h ah r b er'],
    ['forest', 'f oh r ih s t'],
    ['coastline', 'k oh s t l eye n'],
    ['canyon', 'k ae n y schwa n'],
    ['hollow', 'h ah l oh'],
    ['desert', 'd eh z er t'],
    ['marsh', 'm ah r sh'],
    ['island', 'eye l schwa n d'],
    ['woodland', 'w oo d l ae n d'],
    ['headland', 'h eh d l schwa n d'],
    ['summit', 's uh m ih t'],
    ['estuary', 'eh s t y oo eh r ee'],
    ['midnight', 'm ih d n eye t'],
    ['nightfall', 'n eye t f ah l'],
    ['sunset', 's uh n s eh t'],
    ['moonrise', 'm oo n r eye z'],
    ['daybreak', 'd ay b r ay k'],
    ['darkness', 'd ah r k n schwa s'],
    ['heartbeat', 'h ah r t b ee t'],
    ['whisper', 'w ih s p er'],
    ['footfall', 'f oo t f ah l'],
    ['melody', 'm eh l schwa d ee'],
    ['murmur', 'm er m er'],
    ['hush', 'h uh sh'],
    ['rhythm', 'r ih dh schwa m'],
    ['birdsong', 'b er d s ah ng'],
    ['undertow', 'uh n d er t oh'],
    ['pilgrim', 'p ih l g r ih m'],
    ['omen', 'oh m schwa n'],
    ['promise', 'p r ah m ih s'],
    ['yearning', 'y er n ih ng'],
    ['belonging', 'b ih l ah ng ih ng', 3],
    ['solitude', 's ah l ih t oo d'],
    ['surrender', 's schwa r eh n d er', 3],
    ['absence', 'ae b s schwa n s'],
    ['tomorrow', 't schwa m ah r oh', 3],
    ['returning', 'r ih t er n ih ng', 3],
    ['afterglow', 'ae f t er g l oh'],
    ['song', 's ah ng'],
    ['light', 'l eye t'],
    ['fog', 'f ah g']
  ].map(([word, phonemes, stressedVowel]) => ({ word, phonemes: phonemes.split(' '), stressedVowel }))
];
const sentenceWords = new Map([
  ...wordBank.map(entry => [entry.word, entry]),
  ['the', { word: 'the', phonemes: ['dh', 'schwa'], light: true }],
  ['with', { word: 'with', phonemes: ['w', 'ih', 'th'], light: true }],
  ['past', { word: 'past', phonemes: ['p', 'ae', 's', 't'], light: true }],
  ['follow', { word: 'follow', phonemes: ['f', 'ah', 'l', 'oh'], stressedVowel: 1 }],
  ['seek', { word: 'seek', phonemes: ['s', 'ee', 'k'] }],
  ['hear', { word: 'hear', phonemes: ['h', 'ee', 'r'] }],
  ['hold', { word: 'hold', phonemes: ['h', 'oh', 'l', 'd'] }],
  ['here', { word: 'here', phonemes: ['h', 'ee', 'r'] }],
  ['again', { word: 'again', phonemes: ['schwa', 'g', 'eh', 'n'], stressedVowel: 2 }],
  ['slowly', { word: 'slowly', phonemes: ['s', 'l', 'oh', 'l', 'ee'], stressedVowel: 2 }],
  ['softly', { word: 'softly', phonemes: ['s', 'ah', 'f', 't', 'l', 'ee'], stressedVowel: 1 }],
  ['drifts', { word: 'drifts', phonemes: ['d', 'r', 'ih', 'f', 't', 's'] }],
  ['rises', { word: 'rises', phonemes: ['r', 'eye', 'z', 'ih', 'z'], stressedVowel: 1 }],
  ['falls', { word: 'falls', phonemes: ['f', 'ah', 'l', 'z'] }],
  ['stays', { word: 'stays', phonemes: ['s', 't', 'ay', 'z'] }],
  ['returns', { word: 'returns', phonemes: ['r', 'ih', 't', 'er', 'n', 'z'], stressedVowel: 3 }],
  ['glows', { word: 'glows', phonemes: ['g', 'l', 'oh', 'z'] }],
  ...[
    ['a', 'schwa', true],
    ['after', 'ae f t er', true],
    ['all', 'ah l', true],
    ['at', 'ae t', true],
    ['beneath', 'b ih n ee th', true],
    ['beyond', 'b ih y ah n d', true],
    ['for', 'f er', true],
    ['in', 'ih n', true],
    ['is', 'ih z', true],
    ['let', 'l eh t', true],
    ['we', 'w ee', true],
    ['sleeps', 's l ee p s'],
    ['waits', 'w ay t s'],
    ['listens', 'l ih s schwa n z'],
    ['breathes', 'b r ee dh z'],
    ['remembers', 'r ih m eh m b er z', false, 3],
    ['listen', 'l ih s schwa n'],
    ['wait', 'w ay t'],
    ['keep', 'k ee p'],
    ['close', 'k l oh s'],
    ['safe', 's ay f'],
    ['stars', 's t ah r z'],
    ['embers', 'eh m b er z'],
    ['sparks', 's p ah r k s'],
    ['shadows', 'sh ae d oh z'],
    ['lanterns', 'l ae n t er n z'],
    ['linger', 'l ih ng g er'],
    ['fade', 'f ay d'],
    ['gather', 'g ae dh er'],
    ['lingers', 'l ih ng g er z'],
    ['faint', 'f ay n t'],
    ['distant', 'd ih s t schwa n t'],
    ['hidden', 'h ih d schwa n'],
    ['quiet', 'k w eye schwa t'],
    ['settle', 's eh t schwa l'],
    ['pass', 'p ae s'],
    ['tonight', 't schwa n eye t', false, 3],
    ['somewhere', 's uh m w eh r'],
    ['nothing', 'n uh th ih ng'],
    ['same', 's ay m'],
    ['still', 's t ih l'],
    ['know', 'n oh'],
    ['together', 't schwa g eh dh er', false, 3]
  ].map(([word, phonemes, light, stressedVowel]) => [
    word, { word, phonemes: phonemes.split(' '), light, stressedVowel }
  ])
]);

const lyricSubjects = ['mist', 'rain', 'snow', 'dawn', 'twilight', 'starlight', 'moonlight', 'silence', 'time'];
const lyricObjects = ['horizon', 'tide', 'stream', 'lake', 'night', 'sky', 'moon', 'shore', 'shadow', 'dream'];
const lyricVerbs = ['drifts', 'rises', 'falls', 'stays', 'returns', 'glows'];
const lyricLights = ['stars', 'embers', 'sparks', 'shadows', 'lanterns'];
const lyricLightVerbs = ['linger', 'fade', 'gather'];
const lyricSounds = ['heartbeat', 'whisper', 'footfall', 'echo', 'pulse', 'melody', 'murmur', 'rhythm', 'birdsong', 'song'];

// Each slot holds either a fixed word or interchangeable words that fit that line.
const lyricTemplates = [
  [lyricSubjects, lyricVerbs],
  [['follow', 'remember', 'seek', 'hear', 'hold', 'trust'], 'the', lyricObjects],
  ['the', lyricSubjects, lyricVerbs, ['softly', 'slowly', 'here', 'again']],
  ['the', [...lyricSubjects.slice(0, -1), ...lyricObjects], lyricVerbs, 'with', 'time'],
  ['the', lyricSubjects, lyricVerbs, 'past', 'the', lyricObjects],
  [lyricLights, lyricLightVerbs],
  [lyricLights, lyricLightVerbs, ['softly', 'slowly', 'tonight', 'again']],
  ['the', ['harbor', 'forest', 'coastline', 'canyon', 'hollow', 'desert', 'marsh', 'island', 'woodland', 'headland', 'summit', 'estuary'],
    ['sleeps', 'waits', 'listens', 'breathes', 'remembers'], 'after',
    ['dusk', 'dawn', 'midnight', 'twilight', 'sunset', 'nightfall', 'moonrise', 'daybreak']],
  [['listen', 'wait'], 'for', 'the', lyricSounds, ['beneath', 'beyond', 'in'],
    ['mist', 'silence', 'moonlight', 'darkness', 'fog', 'rain', 'starlight', 'snow', 'twilight', 'solitude']],
  ['keep', 'the', ['dream', 'light', 'memory', 'promise', 'ember', 'song', 'hope', 'wonder'], ['close', 'safe']],
  ['a', ['faint', 'distant', 'hidden', 'quiet'], lyricSounds, ['lingers', 'returns'], ['here', 'tonight']],
  ['let', 'the', ['mist', 'storm', 'rain', 'snow', 'haze', 'darkness', 'silence'], ['settle', 'pass', 'drift']],
  [['somewhere', 'here'], 'the', ['rain', 'haze', 'silence', 'light', 'tide', 'undertow'], ['waits', 'rises', 'returns']],
  ['all', 'we', ['hear', 'know', 'keep'], 'is', ['silence', 'light', 'breath', 'stillness', 'time', 'yearning', 'afterglow']],
  ['nothing', 'stays', 'still'],
  ['nothing', 'stays', 'the', 'same'],
  ['we', ['follow', 'hear', 'seek'], 'the', lyricSounds, ['together', 'again']],
  ['the', ['sky', 'shore', 'lake', 'horizon'], 'is', 'still', 'at', ['dusk', 'midnight', 'moonrise', 'daybreak']]
];

function randomLyric(random = Math.random, recent) {
  const pick = list => list[Math.floor(random() * list.length)];
  if (random() < 0.16) return [pick(wordBank)];
  const line = pick(recent ? lyricTemplates.filter(template => !recent.includes(template)) : lyricTemplates);
  if (recent) {
    recent.push(line);
    if (recent.length > 6) recent.shift();
  }
  return line.map(slot => sentenceWords.get(Array.isArray(slot) ? pick(slot) : slot));
}

const vowelFormants = {
  ee: [300, 2200, 3000], ih: [400, 1900, 2600], eh: [530, 1750, 2500],
  ae: [700, 1500, 2500], uh: [600, 1200, 2400], er: [450, 1250, 1550],
  ah: [800, 1200, 2600], oh: [500, 900, 2500], oo: [350, 800, 2200],
  schwa: [470, 1420, 2440], eye: [800, 1200, 2600], ay: [550, 1800, 2700]
};
const consonantFormants = {
  w: [280, 650, 2200], y: [280, 2150, 2900], l: [360, 1250, 2650], r: [330, 1150, 1550],
  m: [250, 1000], n: [280, 1600], ng: [250, 2000]
};
const stopFrequencies = { b: 800, d: 2300, g: 1500, k: 1700, p: 950, t: 2900 };

// One singer for the whole song. Keep each control in [0, 1]. Leave a
// little more room above low leads, and give slow tunes longer slides.
function randomSinger(random, bpm, octave) {
  const register = random() * 0.8 + (octave < 2 ? 0.2 : 0);
  const speed = (bpm - 48) / 192;
  return {
    register,
    formant: random() * 0.75 + register * 0.25,
    brightness: random(),
    hollow: random(),
    breath: random() ** 2,
    vibrato: random() ** 1.5,
    rate: random() * 0.8 + speed * 0.2,
    glide: random() * (1 - speed * 0.45),
    softness: random()
  };
}

// Roll off the upper harmonics and vary how much of the even series
// survives, from a soft hollow tone to a bright, full buzz.
function singerPartials({ brightness, hollow }) {
  const slope = 1.45 - 0.65 * brightness;
  return Array.from({ length: 40 }, (_, i) => (i % 2 ? 1 - 0.82 * hollow : 1) / (i + 1) ** slope);
}

function supportTone(scale) {
  return [7, 8, 5, 6].find(interval => scale.notes.includes(interval)) ?? scale.notes[scale.notes.length - 1];
}

function harmony(scale, degree) {
  const intervals = scale.notes.map(note => (note + 12 - scale.notes[degree]) % 12);
  function closest(target, avoid = -12) {
    let best = Infinity;
    let selected = 0;
    intervals.forEach((interval, index) => {
      const distance = Math.abs(interval - target);
      if (Math.abs(interval - avoid) >= 2 && distance < best) {
        best = distance;
        selected = index;
      }
    });
    return selected;
  }
  const third = closest(3.5);
  return [third, closest(7, intervals[third])];
}

function phraseNotes(positions, degrees, length) {
  const notes = new Array(length);
  positions.forEach((step, index) => {
    notes[step] = { degree: degrees[index], spacing: (positions[index + 1] ?? length) - step };
  });
  return notes;
}

// The bass and kick share a syncopated pickup. One guitar plays between
// the strong beats, the other answers halfway through selected eighths.
function randomGroove(random, meter, n, bpm) {
  const steps = Array.from({ length: n }, (_, i) => i);
  const offbeats = steps.filter(i => !meter.pulses.includes(i));
  const pickup = choose(random, offbeats.filter(i => i < n - 2));
  const tail = choose(random, [n - 2, n - 1]);
  const bass = { 0: 0, [pickup]: choose(random, [0, 2]), [tail]: choose(random, [1, 2]) };
  if (bpm < 175 && random() < 0.7) bass[choose(random, meter.pulses.slice(1))] ??= 2;
  const turnaround = choose(random, [0, 1, 2].filter(role => role !== bass[tail]));
  const density = (0.24 + random() * 0.30) * (bpm >= 168 ? 0.75 : 1);
  const drums = Array.from({ length: 2 }, () => randomDrumBar(random, meter, n, density));
  for (const part of drums) {
    part.kicks[pickup] = part.hats[pickup] = true;
    part.snares[pickup] = false;
  }
  drums[1].kicks[tail] = !drums[0].kicks[tail];
  const chops = new Array(n);
  function placeChops(slots, count, late) {
    for (let i = 0; i < count && slots.length; i++) {
      const [slot] = slots.splice(Math.floor(random() * slots.length), 1);
      chops[slot] = { late, role: choose(random, [0, 1, 2]) };
    }
  }
  placeChops(offbeats.filter(i => i !== pickup), 2, false);
  placeChops(steps.filter(i => !chops[i] && i !== tail), bpm > 170 ? 1 : 2, true);
  // The percussion walks across bar lines and eventually comes back around.
  const bellCycle = choose(random, [3, 5].filter(k => n % k !== 0));
  return {
    bass, tail, turnaround, drums, chops, bellCycle,
    bellOffset: Math.floor(random() * bellCycle),
    turnBars: choose(random, [2, 3, 4]), direction: choose(random, [1, 2]), reply: choose(random, [0, 1, 2])
  };
}

// Choose between fresh little phrases, never a stored melody. Keep the
// number of attempts bounded so the same search fits the Pico.
function bestOf(choices, score) {
  let best, high = -Infinity;
  for (const phrase of choices) {
    const value = score(phrase);
    if (value > high) {
      best = phrase;
      high = value;
    }
  }
  return best;
}

function hookRhythm(random, meter, n, groove, bpm) {
  const count = n >= 8 && random() < (bpm < 160 ? 0.75 : 0.35) ? 4 : 3;
  return bestOf(Array.from({ length: 8 }, () => {
    // Leave the last eighth free for the horns to answer.
    const first = random() < 0.35 ? 1 : 0;
    const slots = Array.from({ length: n - first - 2 }, (_, i) => first + 1 + i);
    const steps = [first];
    while (steps.length < count) steps.push(slots.splice(Math.floor(random() * slots.length), 1)[0]);
    return steps.sort((a, b) => a - b);
  }), steps => {
    const gaps = steps.map((step, i) => (steps[i + 1] ?? n) - step);
    const short = gaps.filter(gap => gap === 1).length;
    const weak = steps.filter(step => !meter.pulses.includes(step));
    const pickup = weak.some(i => groove.bass[i] !== undefined);
    return random() * 3 + (short > 0) + (new Set(gaps).size > 1)
      + 2 * (weak.length > 0 && weak.length < count) + pickup
      - 2 * (short > 2) - 0.35 * Math.max(...gaps);
  });
}

function companion(random, scale, root) {
  // Prefer a change of bass that lets part of the melody stand still.
  const chord = [root, ...harmony(scale, root)];
  const others = scale.notes.map((_, i) => i).filter(i => i !== root);
  return bestOf(others, i => {
    const common = [i, ...harmony(scale, i)].filter(d => chord.includes(d)).length;
    const distance = Math.abs(scale.notes[i] - scale.notes[root]);
    const consonant = distance >= 3 && distance <= 9 && distance !== 6;
    return random() * 4 + 1.6 * (common + consonant) + (i === 0);
  });
}

function hookNotes(random, scale, meter, steps, chord, other) {
  const anchors = chord.filter(d => other.includes(d));
  const pool = scale.notes.map((_, i) => i);
  return bestOf(Array.from({ length: 12 }, () => {
    const first = choose(random, anchors.length ? anchors : chord);
    const degrees = [first, choose(random, pool.filter(d => d !== first))];
    while (degrees.length < steps.length) {
      degrees.push(choose(random, pool.filter(d => d !== degrees.at(-1) || d !== degrees.at(-2))));
    }
    return degrees;
  }), degrees => {
    // Favor a compact, singable contour, with chord tones on strong beats.
    const jumps = degrees.slice(1).map((d, i) => scale.notes[d] - scale.notes[degrees[i]]);
    const stable = steps.filter((step, i) => meter.pulses.includes(step) && chord.includes(degrees[i])).length;
    return random() * 5 + stable + 1.5 * chord.includes(degrees.at(-1))
      + 2 * (new Set(degrees).size >= 3) + 2 * jumps.some((d, i) => i && d * jumps[i - 1] < 0)
      + jumps.reduce((sum, d) => sum + (d !== 0 && Math.abs(d) <= 3) - 2 * Math.max(0, Math.abs(d) - 5), 0);
  });
}

// Approach a new root from a chord tone, or step through the scale
// on the last offbeat. Keep the longer and brass-accented notes consonant.
function walkInto(scale, chord, previous, target, passing) {
  const choices = chord.slice();
  if (passing && Math.abs(target - previous) > 1) choices.push(target + Math.sign(previous - target));
  return bestOf(choices, d => {
    const gap = Math.abs(scale.notes[d] - scale.notes[target]);
    return -3 * Math.abs(gap - 2) - Math.abs(scale.notes[d] - scale.notes[previous])
      - 5 * (d === previous) - 2 * !chord.includes(d);
  });
}

function randomMotif(random, start, scale, meter, n, bpm, groove, shape, rhythm) {
  const bars = (bpm >= 152 ? 3 : 2) + Number(random() < 0.42);
  const length = bars * n;
  const other = companion(random, scale, start);
  const change = bars > 2 && (bpm >= 168 || random() < 0.45) ? 2 : 1;
  const roots = Array.from({ length: bars }, (_, bar) => bar < change ? start : other);
  if (bars > change + 1 && random() < 0.6) roots[bars - 1] = start;
  const chords = roots.map(root => harmony(scale, root));
  const triads = roots.map((root, i) => [root, ...chords[i]]);
  const call = hookNotes(random, scale, meter, rhythm, triads[0], triads[change]);
  const lead = new Array(length);
  const bassPositions = [], bassDegrees = [];

  for (let bar = 0; bar < bars; bar++) {
    const last = bar === bars - 1;
    const chord = triads[bar];
    let beats = rhythm.slice(), notes = call.slice();
    if (last) {
      // Bring back the opening interval and rhythm over a new chord.
      const previous = scale.notes[notes.at(-2)];
      const options = chord.filter(d => d !== notes.at(-2));
      notes[notes.length - 1] = bestOf(options, d => random() * 3
        - Math.abs(Math.abs(scale.notes[d] - previous) - 2) - 3 * (d === call.at(-1)));
      beats[beats.length - 1] = beats.at(-2) < n - 3 && random() < 0.5 ? n - 3 : n - 2;
    } else if (bar) {
      beats = hookRhythm(random, meter, n, groove, bpm);
      if (bar === change) beats.shift();
      notes = hookNotes(random, scale, meter, beats, chord, triads.at(-1));
    }
    beats.forEach((step, i) => {
      lead[bar * n + step] = { degree: notes[i], spacing: (beats[i + 1] ?? n - 1) - step };
    });

    for (let pos = 0; pos < n; pos++) {
      const role = groove.bass[pos];
      if (role === undefined) continue;
      let degree = chord[role];
      if (pos === groove.tail && !last && roots[bar + 1] !== roots[bar]) {
        degree = walkInto(scale, chord, bassDegrees.at(-1), roots[bar + 1], pos === n - 1);
      }
      bassPositions.push(bar * n + pos);
      bassDegrees.push(degree);
    }
  }
  // Move one busy attack a sixteenth behind the bass or snare. Repeat
  // that timing in the reply, unless the landing moved to another beat.
  const lateStep = rhythm.slice(1).find(step => {
    const conflict = groove.bass[step] !== undefined || groove.drums[0].snares[step];
    const ending = lead[length - n + step];
    const room = lead[step].spacing > 1 && (!ending || ending.spacing > 1);
    return conflict && (bpm < 144 || room);
  }) ?? -1;
  return {
    length, shape, lead, chords, lateStep,
    bass: phraseNotes(bassPositions, bassDegrees, length),
    replyStep: change * n - 1,
    returns: 0
  };
}

// Approach the returning theme in one-octave steps. Choose a fresh span on
// each pass, but always start and end at home to keep the loop connected.
function registerArc(random, octave, highBass, reprise, length) {
  const direction = octave === 0 || (octave < 3 && random() < 0.5) ? 1 : -1;
  const target = octave + 2 * direction;
  const reach = target >= 0 && target <= 3 && random() < 0.58 ? 2 : 1;
  const depart = 1 + Math.floor(random() * (reprise - reach + 1));
  const home = reprise + reach + Math.floor(random() * (length - reprise - reach));
  const answerBass = random() < 0.7;
  return index => {
    const distance = Math.max(0, Math.min(reach, index - depart + 1, home - index));
    const register = octave + direction * distance;
    const lift = distance && answerBass ? !highBass : highBass;
    const bassShift = Number(lift && register > 0) - Number(highBass);
    return { octave: register, bassShift };
  };
}

function arrangeMotifs(motifs, octave, scale, groove, random = Math.random) {
  const [theme, ...remaining] = motifs;
  const middle = [];
  while (remaining.length) {
    const [motif] = remaining.splice(Math.floor(random() * remaining.length), 1);
    middle.push(motif);
    if (random() < 0.35) middle.push(motif);
  }
  const reprise = 2 + Math.floor(random() * (middle.length - 1));
  middle.splice(reprise - 1, 0, theme);
  const order = [theme, ...middle, theme];
  const arc = registerArc(random, octave, groove.highBass, reprise, order.length);
  return order.map((motif, index) => {
    // Move the answer away and back over four statements of this particular riff.
    const distance = [0, 1, 2, 1][motif.returns++ % 4];
    const peak = index === reprise - 1 || index === order.length - 1;
    // The final bar depends on the *next* riff, which changes on each pass.
    const next = order[(index + 1) % order.length];
    const n = motif.length / motif.chords.length;
    const lastBar = motif.bass.slice(-n);
    const root = lastBar[0].degree;
    const target = next.bass[0].degree;
    const chord = [root, ...motif.chords.at(-1)];
    const previous = lastBar.slice(0, groove.tail).filter(Boolean).at(-1).degree;
    const bassTurn = target === root ? chord[groove.turnaround]
      : walkInto(scale, chord, previous, target, groove.tail === n - 1 && !peak);
    return {
      motif, bassTurn,
      answerShift: groove.direction === 1 ? distance : -distance,
      energy: index === reprise ? 0 : index === 0 ? 1 : peak ? 3 : 2,
      ...arc(index),
      // Pass the response to a horn before a break or on a repeated riff.
      trade: motif !== theme && (index === reprise - 1 || motif === order[index - 1]),
      fillStep: random() < 0.55 ? motif.length - 1 : -1,
      fillDegree: next.lead.find(Boolean).degree
    };
  });
}

function randomDrone(random, bpm, scale, tonic, previous, barSeconds) {
  const root = choose(random, [0, 12, 24].filter(interval => interval !== previous?.interval));
  const support = supportTone(scale);
  const color = choose(random, scale.notes.filter(n => n >= 2 && n <= 10 && n !== 6 && n !== support));
  // Give high drones a lower anchor, and keep close seconds an octave apart.
  const companion = root === 24 ? choose(random, [0, support, 12]) : choose(random, [support, 12 + support, root === 12 ? 0 : 12]);
  let upper = color + choose(random, [12, 24]);
  if (Math.min(Math.abs(upper - root), Math.abs(upper - companion)) <= 2) upper += upper < 24 ? 12 : -12;
  const intervals = [root, companion, upper, root === 24 ? (companion === 0 ? 12 : 0) : 24];
  const levels = choose(random, [[33, 24], [28, 20, 15], [25, 18, 14, 11]]);
  const tempoBias = 1 + (bpm - 48) / 46;
  const phase = random();
  // Related layers give each song a clear drone timbre even with four voices.
  const primary = chooseTone(random, waveformNames, previous?.shape);
  const secondary = chooseTone(random, waveformNames, primary);
  return levels.map((level, index) => {
    const shape = index ? choose(random, family[primary]) : primary;
    const interval = intervals[index];
    const seconds = 24 - 4 * index + 54 * random() ** tempoBias;
    const bars = 2 * Math.max(2, Math.round(seconds / (2 * barSeconds)));
    return {
      interval, shape, shadow: index ? choose(random, family[secondary]) : secondary,
      bars, phase: 0.25 + Math.floor((phase + index / levels.length) * bars) / bars,
      level: level * (tonic + interval >= 60 ? 0.62 : 1) / 1024
    };
  });
}

// Keep common tones. Move other voices to the nearest free notes of the bar's
// chord, reserving the pitches already held by the other layers.
function droneVoicing(layers, chord) {
  const notes = layers.map(layer => layer.interval);
  for (const [i, target] of notes.entries()) {
    if (chord.includes(target % 12)) continue;
    let distance = Infinity;
    for (let octave = 0; octave <= 24; octave += 12) {
      for (const pitch of chord) {
        const candidate = octave + pitch;
        const delta = Math.abs(candidate - target);
        if (delta < distance && !notes.includes(candidate)) {
          notes[i] = candidate;
          distance = delta;
        }
      }
    }
  }
  return notes;
}

// Build new instruments directly from signed harmonic strengths. A prominent
// partial and the even/odd balance give each spectrum its own character.
function randomPartials(random, style, bass = false) {
  const first = style && !bass ? 3 : 2;
  const focus = first + Math.floor(random() * ((bass ? 6 : 9) - first));
  const brightness = 0.32 + random() * 0.68;
  const rolloff = 0.35 + random() * 1.35;
  const even = random();
  const base = style ? 0.55 : 0.72;
  const partials = [bass ? 1 : base + random() * (1 - base)];
  for (let h = 2; h <= 8; ++h) {
    const roll = random();
    let weight;
    if (style === 'snap') weight = (0.18 + 0.27 * roll) * (2 / h) ** 2.6;
    else if (style === 'reed') weight = h % 2 ? (0.58 + 0.52 * roll) * (3 / h) ** rolloff : 0.08 * roll;
    else if (style === 'swell') weight = (0.49 + 0.46 * roll) * (2 / h) ** (0.45 + 0.6 * even);
    else if (style === 'ring') weight = h === focus ? 0.7 + 0.45 * roll : 0.13 * roll;
    else {
      // The drone blends freely across the harmonic series.
      weight = brightness * (0.65 * roll * (2 / h) ** rolloff * (h % 2 ? 1 - even : even) + (h === focus ? 0.8 : 0));
    }
    partials.push((random() < 0.5 ? -1 : 1) * weight * (bass ? 0.82 : 1));
  }
  return partials;
}

function chooseStyle(random, ...avoid) {
  return choose(random, articulations.filter(style => !avoid.includes(style)));
}

function generatedVoices(mode, random = Math.random, leadStyle = chooseStyle(random), bassStyle = chooseStyle(random, leadStyle)) {
  const use = () => mode === 'generated' || (mode !== 'presets' && random() < 0.5);
  function voice(style, bass, count) {
    if (!use()) return null;
    return Array.from({ length: count }, (_, i) => randomPartials(random, i ? chooseStyle(random, style) : style, bass));
  }
  return {
    lead: voice(leadStyle, false, 3),
    bass: voice(bassStyle, true, 2),
    drone: use() ? [randomPartials(random), randomPartials(random)] : null
  };
}

// Times in milliseconds. Short attacks can hit a little harder than held notes.
const envelopes = {
  snap:  { attack: [2, 6], sweep: [23, 62], depth: [0.50, 0.85], sustain: [0.15, 0.30], level: 1.14, cutoff: [7400, 1200] },
  reed:  { attack: [8, 21], sweep: [70, 137], depth: [0.11, 0.34], sustain: [0.71, 0.86], level: 0.735, cutoff: [5900, 4200] },
  swell: { attack: [42, 95], bassAttack: [18, 40], sweep: [105, 232], depth: [0.57, 0.86], sustain: [0.57, 0.75], level: 0.88, cutoff: [1100, 5200] },
  ring:  { attack: [3, 11], sweep: [14, 34], depth: [0.25, 0.54], sustain: [0.32, 0.45], level: 0.97, cutoff: [8300, 3100] }
};
const articulations = Object.keys(envelopes);

function articulation(random, style, bass) {
  const range = ([low, high]) => low + random() * (high - low);
  const envelope = envelopes[style];
  const gate = style === 'snap' ? [bass ? 7 : 6, 11] : [bass ? 11 : 12, bass ? 16 : 17];
  return {
    style,
    attack: range(bass && envelope.bassAttack ? envelope.bassAttack : envelope.attack) / 1000,
    sweep: range(envelope.sweep) / 1000,
    depth: range(envelope.depth), sustain: range(envelope.sustain),
    cutoff: envelope.cutoff, peak: envelope.level / (bass ? 15 : 20),
    gate: Math.floor(range(gate)) / 16
  };
}

// Always draw all four defaults, even when some are fixed. Editing one field
// then leaves the other choices and the starting point of the score intact.
function randomSongSettings(previous, random) {
  const pick = (options, last) => options.indexOf(choose(random, options.filter(option => option !== last)));
  return {
    bpm: minBpm + Math.floor(random() * (maxBpm - minBpm + 1)),
    key: Math.floor(random() * names.length),
    scale: pick(scaleOptions, previous?.scale),
    meter: pick(timeSignatures, previous?.meter)
  };
}

function writeMotifs(random, { scale, meter, bpm, stepsPerBar, groove, count, rhythm, leadShape, answer }) {
  const starts = scale.notes.map((_, degree) => degree).slice(1);
  return Array.from({ length: count }, (_, index) => {
    const start = index === 0 ? 0 : starts.splice(Math.floor(random() * starts.length), 1)[0];
    const shape = index === 1 || (index > 0 && random() < 0.4) ? answer : leadShape;
    // A second instrument learns the theme's rhythm with a new set of pitches.
    const beats = index < 2 || random() < 0.35 ? rhythm : hookRhythm(random, meter, stepsPerBar, groove, bpm);
    return randomMotif(random, start, scale, meter, stepsPerBar, bpm, groove, shape, beats);
  });
}

function randomScene(previous, nextBeatAt, voiceMode = 'mixed', random = Math.random, fixed, score) {
  const settings = { ...(score?.settings ?? randomSongSettings)(previous, random, fixed), ...fixed };
  const bpm = settings.bpm;
  const tonic = 36 + settings.key;
  const scale = scaleOptions[settings.scale];
  const meter = timeSignatures[settings.meter];
  const stepsPerBar = meter.numerator * 8 / meter.denominator;
  const drone = randomDrone(random, bpm, scale, tonic, previous?.drone[0], stepsPerBar * 30 / bpm);
  const leadShape = chooseTone(random, waveformNames, previous?.leadShape, drone[0].shape);
  const answer = chooseTone(random, waveformNames, leadShape, drone[0].shape);
  const bassShape = chooseTone(random, bassShapes, previous?.bass.shape, leadShape, answer, drone[0].shape);
  const groove = randomGroove(random, meter, stepsPerBar, bpm);
  const count = 3 + Math.floor(random() * 3);
  const rhythm = hookRhythm(random, meter, stepsPerBar, groove, bpm);
  const motifs = (score?.write ?? writeMotifs)(random,
    { tonic, scale, meter, bpm, stepsPerBar, groove, count, rhythm, leadShape, answer, style: settings.style });
  const octave = choose(random, [0, 1, 1, 2, 2, 3].filter(value => value !== previous?.song.octave));
  const padShape = choose(random, padShapes);
  groove.highBass = octave > 0 && random() < 0.5;
  const leadStyle = chooseStyle(random, previous?.lead?.style);
  const bassStyle = chooseStyle(random, leadStyle, previous?.bass.style);
  const lead = { rootNote: tonic, shape: leadShape, edge: chooseTone(random, waveformNames, leadShape, answer),
    ...articulation(random, leadStyle, false) };
  const bass = { rootNote: groove.highBass ? tonic : tonic - 12, shape: bassShape,
    edge: chooseTone(random, waveformNames, bassShape), ...articulation(random, bassStyle, true) };
  return {
    tonic, scale, bpm, leadShape, meter, stepsPerBar,
    ...(score && { style: settings.style }),
    drone, lead, bass,
    pad: { shapes: [padShape, choose(random, padShapes.filter(shape => shape !== padShape))], octave: choose(random, [0, 12, 12, 24]),
      chance: 0.20 + random() * 0.45 },
    echo: { time: choose(random, [0.5, 0.75, 1]), level: 0.075 + random() * 0.10 },
    song: { groove, clock: 0, motifs, octave, sections: (score?.arrange ?? arrangeMotifs)(motifs, octave, scale, groove, random), section: 0, step: 0 },
    drumSet: randomDrumSet(random),
    swing: groove.swing ?? (meter.denominator === 4 ? 0.05 + random() * 0.06 : 0),
    nextBeatAt,
    nextWordAt: nextBeatAt + 6 + random() * 14,
    generated: generatedVoices(voiceMode, random, lead.style, bass.style),
    // Draw the length in its original slot so existing links end on the same bar.
    lengthRoll: random(),
    singer: randomSinger(random, bpm, octave)
  };
}

function frequency(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

function leadDegree(section, step, size) {
  const { motif, answerShift } = section;
  const degree = motif.lead[step].degree;
  if (step <= motif.replyStep || step >= motif.length - 3) return degree;
  // Reflect at the scale boundaries to stay in the lead's register.
  const shifted = Math.abs(degree + answerShift);
  return shifted < size ? shifted : 2 * (size - 1) - shifted;
}

function lyricPitches(scene, count, random = Math.random) {
  const { tonic, scale, song } = scene;
  const section = song.sections[song.section];
  const notes = section.motif.lead.flatMap((note, step) => note ? [leadDegree(section, step, scale.notes.length)] : []);
  // A line usually sings the head of the riff. Sometimes enter partway
  // through, but keep neighboring notes together, including across C.
  const roll = random();
  const start = count === 1 ? Math.floor(roll * notes.length)
    : Math.floor(Math.max(0, roll * 2 - 1) * Math.max(1, notes.length - count + 1));
  const line = Array.from({ length: count }, (_, i) => scale.notes[notes[(start + i) % notes.length]]);
  if (count > 1) {
    const before = line[count - 2];
    const end = scale.notes[notes.at(-1)];
    line[count - 1] = before > 7 && Math.abs(end - before) < before ? end : 0;
  }
  const top = tonic + Math.max(...line);
  const center = (tonic + Math.min(...line) + top) / 2;
  // Choose the octave once per line, keeping the whole riff between E2 and E4.
  const base = tonic < 40 || (center < 38 + 12 * scene.singer.register && top <= 52) ? tonic + 12 : tonic;
  return line.map(interval => frequency(base + interval));
}

function randomDrumSet(random) {
  const pick = voices => voices[Math.floor(random() * voices.length)];
  const kick = pick([
    { pitch: 46, sweep: 1.8, decay: 0.18, click: 0.012 },
    { pitch: 59, sweep: 2.6, decay: 0.135, click: 0.030 },
    { pitch: 73, sweep: 1.5, decay: 0.105, click: 0.022 },
    { pitch: 51, sweep: 2.3, decay: 0.19, click: 0.008 }
  ]);
  const snare = pick([
    { tone: 166, cutoff: 1800, resonance: 0.65, decay: 0.095, body: 0.055, noise: 0.11 },
    { tone: 215, cutoff: 3100, resonance: 0.75, decay: 0.072, body: 0.024, noise: 0.13 },
    { tone: 143, cutoff: 1200, resonance: 1.15, decay: 0.085, body: 0.080, noise: 0.070 },
    { tone: 254, cutoff: 3900, resonance: 0.55, decay: 0.06, body: 0.045, noise: 0.105 }
  ]);
  const hat = pick([
    { cutoff: 6800, resonance: 0.75, decay: 0.030, splash: 0.075, metal: 0.010 },
    { cutoff: 4900, resonance: 1.20, decay: 0.043, splash: 0.095, metal: 0.016 },
    { cutoff: 8900, resonance: 0.65, decay: 0.021, splash: 0.062, metal: 0.005 },
    { cutoff: 5800, resonance: 1.7, decay: 0.034, splash: 0.084, metal: 0.022 }
  ]);
  return {
    kick: { ...kick, pitch: kick.pitch * (0.92 + random() * 0.16) },
    snare: { ...snare, tone: snare.tone * (0.9 + random() * 0.2) },
    hat: { ...hat, cutoff: hat.cutoff * (0.9 + random() * 0.2) }
  };
}

function randomDrumBar(random, meter, stepsPerBar, density) {
  const kicks = [], snares = [], hats = [];
  for (let step = 0; step < stepsPerBar; step++) {
    const pulse = meter.pulses.includes(step);
    kicks.push(step === 0 || step === meter.secondaryKick || random() < (pulse ? density : density / 3));
    snares.push(step === meter.backbeats[0] || (step === meter.backbeats[1] ? random() < 0.82 :
      !pulse && random() < density / 4));
    hats.push(random() < (pulse ? density + 0.32 : density));
  }
  return { kicks, snares, hats };
}

const sourcesWaitingToEnd = new WeakMap();

function whenSourceEnds(source, cleanup) {
  const audio = source.context;
  let sources = sourcesWaitingToEnd.get(audio);
  if (!sources) {
    sources = new Set();
    sourcesWaitingToEnd.set(audio, sources);
  }
  // Node's audio binding only keeps a weak reference to the source for the ended event.
  sources.add(source);
  source.onended = () => {
    source.onended = null;
    sources.delete(source);
    cleanup();
  };
}

// Keep the cost independent of the length of the tail, including during crossfades.
function createSpace(audio, output, diffuse) {
  const input = audio.createGain();
  const feedback = [];
  const delay = audio.createGain(), room = audio.createGain();
  function reflection(extra, delayTime, pan, level, decay, cutoff) {
    const line = audio.createDelay(1);
    const filter = audio.createBiquadFilter();
    const repeat = audio.createGain();
    const wet = audio.createGain();
    const stereo = audio.createStereoPanner();
    line.delayTime.value = delayTime;
    filter.frequency.value = cutoff;
    filter.Q.value = -3;
    repeat.gain.value = decay;
    wet.gain.value = level;
    stereo.pan.value = pan;
    input.connect(line);
    extra.connect(line);
    line.connect(filter);
    filter.connect(repeat);
    repeat.connect(line);
    feedback.push(repeat);
    filter.connect(wet);
    wet.connect(stereo);
    stereo.connect(output);
  }
  // Four unequal delays exchange energy instead of repeating one short echo.
  // This orthogonal mix needs only adds and a half-scale shift on a device.
  function chamber() {
    const lines = [0.0271, 0.0347, 0.0421, 0.0509].map((seconds, i) => {
      const line = audio.createDelay(0.06);
      const damp = audio.createBiquadFilter();
      const out = audio.createStereoPanner();
      const level = audio.createGain();
      line.delayTime.value = seconds;
      damp.frequency.value = 3800 - 310 * i;
      damp.Q.value = -4;
      out.pan.value = [-0.88, 0.74, 0.32, -0.41][i];
      level.gain.value = 0.135;
      input.connect(line);
      room.connect(line);
      line.connect(damp);
      damp.connect(level);
      level.connect(out);
      out.connect(output);
      return { line, damp };
    });
    lines.forEach(({ damp }, i) => {
      const distribute = audio.createGain();
      distribute.gain.value = 0.40;
      damp.connect(distribute);
      feedback.push(distribute);
      lines.forEach(({ line }, j) => {
        if (i !== j) distribute.connect(line);
        else {
          const invert = audio.createGain();
          invert.gain.value = -1;
          distribute.connect(invert);
          invert.connect(line);
        }
      });
    });
  }
  return {
    input, delay, room,
    start(bpm, echo) {
      const beat = (bpm < 80 ? 30 : 60) / bpm;
      reflection(delay, beat * echo.time, -0.69, echo.level, 0.20, 2400);
      reflection(delay, beat * 1.25, 0.69, echo.level, 0.20, 2100);
      if (diffuse) chamber();
      else {
        reflection(room, 0.043, -0.46, 0.105, 0.40, 3100);
        reflection(room, 0.067, 0.46, 0.105, 0.38, 2700);
      }
    },
    stop() {
      input.disconnect();
      delay.disconnect();
      room.disconnect();
      for (const repeat of feedback) repeat.disconnect();
    }
  };
}

// One rack per song. Schedule whole phrases on the music clock so pause and
// crossfades work without a wall-clock timer or a new graph for every bar.
function createBarEffects(audio, output, space, random, web) {
  const input = audio.createGain();
  const dry = audio.createGain();
  input.connect(dry);
  dry.connect(output);
  function filter(source, type, q) {
    const node = audio.createBiquadFilter();
    node.type = type;
    node.Q.value = q;
    source.connect(node);
    return node;
  }
  const wah = filter(input, 'bandpass', 1.92);
  const phaseA = filter(input, 'allpass', 0.5);
  const phaseB = filter(phaseA, 'allpass', 0.5);
  function send(source, target) {
    const level = audio.createGain();
    level.gain.value = 0;
    source.connect(level);
    level.connect(target);
    return level.gain;
  }
  const wet = {
    phaser: send(phaseB, output), wah: send(wah, output),
    delay: send(input, space.delay), reverb: send(input, space.room)
  };
  const motion = web ? createWebEffects(audio, input, output) : null;
  const base = Object.keys(wet);
  const extended = ['chorus', 'dotted', 'tremolo'];
  const palette = web ? [...base, ...extended] : base;
  const mellow = [...palette, 'chorus', 'chorus', 'dotted', 'tremolo', 'reverb'];
  const choose = list => list[Math.floor(random() * list.length)];
  let nextBar = choose([2, 3]);
  let kind;
  function downbeat(when, scene) {
    const bar = scene.song.clock / scene.stepsPerBar;
    if (bar !== nextBar) return;
    const options = web && scene.song.groove.chill ? mellow : palette;
    kind = choose(options.filter(name => name !== kind));
    const long = extended.includes(kind);
    const bars = choose(long ? [2, 4] : [1, 2]);
    nextBar += bars + 2 + Math.floor(random() * 4);
    const duration = bars * scene.stepsPerBar * 30 / scene.bpm;
    const depth = (0.45 + 0.25 * random()) * (web && !long ? .35 : 1);
    const cycles = kind === 'wah' ? bars * choose([1, 2, scene.meter.pulses.length]) : 1;
    const reverse = random() < 0.5;
    function ramp(param, base, amount) {
      const edge = duration / 8;
      param.setValueAtTime(base, when);
      param.linearRampToValueAtTime(base + depth * amount, when + edge);
      param.setValueAtTime(base + depth * amount, when + duration - edge);
      param.linearRampToValueAtTime(base, when + duration);
    }
    if (long) {
      motion.play(kind, when, duration, depth, reverse, scene.bpm, ramp);
      return;
    }
    if (kind === 'delay' || kind === 'reverb') {
      // Fade the sends, leaving existing echoes and room reflections to decay.
      ramp(wet[kind], 0, kind === 'delay' ? 0.21 / scene.echo.level : 1.7);
      return;
    }
    const phaser = kind === 'phaser';
    ramp(dry.gain, 1, phaser ? -0.5 : -0.62);
    ramp(wet[kind], 0, phaser ? 0.5 : 1.65);
    const curve = Float32Array.from({ length: cycles * 64 + 1 }, (_, i) => {
      const sweep = 0.5 + (reverse ? 0.5 : -0.5) * Math.cos(2 * Math.PI * i / 64);
      return phaser ? 210 + 2650 * sweep : 330 + 1940 * sweep;
    });
    for (const node of phaser ? [phaseA, phaseB] : [wah]) {
      node.frequency.setValueCurveAtTime(curve, when, duration);
    }
  }
  return { input, downbeat, music: motion?.music, dotted: motion?.dotted };
}

// Presets can be reused across randomizations in the same AudioContext.
const presetBanks = new WeakMap();

function createSynth(audio, mixOutput, monitor, random = Math.random, makeBand) {
  const wave = partials => audio.createPeriodicWave(new Float32Array(partials.length + 1), new Float32Array([0, ...partials]));
  if (!presetBanks.has(audio)) {
    presetBanks.set(audio, Object.fromEntries(Object.entries(harmonics).map(([name, partials]) => [name, wave(partials)])));
  }
  const timbres = presetBanks.get(audio);
  const custom = new Map();
  const space = createSpace(audio, mixOutput, Boolean(makeBand));
  const effects = createBarEffects(audio, mixOutput, space, random, Boolean(makeBand));
  // Below C2, bring out two quiet octaves for small speakers. Cosines keep
  // them audible even when a generated sine partial has the opposite sign.
  const bassSupport = audio.createPeriodicWave(new Float32Array([0, 0, 4, 0, 3]), new Float32Array(5));
  // The lead filter can open on a swell or soften after the attack.
  const leadColor = audio.createBiquadFilter();
  leadColor.type = 'lowpass';
  leadColor.Q.value = -5;
  leadColor.connect(effects.input);
  leadColor.connect(space.input);
  const ambience = audio.createGain();
  ambience.gain.value = 0.28;
  ambience.connect(space.input);
  // All percussion, including the bell, goes straight to the song gain. No effects sends.
  const drumOutput = audio.createGain();
  drumOutput.gain.value = 0.72;
  drumOutput.connect(mixOutput);
  let noiseBuffer;

  function noiseSource() {
    if (!noiseBuffer) {
      // Keep both the noise waveform and the next random draw identical at
      // every device sample rate. Web Audio resamples the one-second buffer.
      noiseBuffer = audio.createBuffer(1, 48000, 48000);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * random() - 1;
    }
    const source = audio.createBufferSource();
    source.buffer = noiseBuffer;
    return source;
  }

  // The web prototype supplies its own players. The Pi keeps its original
  // voices and score, with both versions sharing one transport and lyric clock.
  const band = makeBand?.(audio, { mixOutput, effects, space, drumOutput, random, noiseSource, wave });
  const recentLyrics = band ? [] : undefined;
  let singerWave;
  function singLyric(scene, when, beatLength) {
    const { singer } = scene;
    singerWave ??= wave(singerPartials(singer));
    const formantScale = band ? 0.90 + 0.24 * singer.formant : 0.79 + 0.42 * singer.formant;
    const bands = [1.05 - 0.20 * singer.brightness, 0.62 + 0.52 * singer.brightness, 0.20 + 0.46 * singer.brightness];
    // The brightest waves lose some low harmonics to peak normalization.
    const toneLevel = (1 - 0.26 * singer.breath) * (1 + 0.8 * Math.max(0, singer.brightness - 0.65));
    const vibratoHz = 4.1 + 2.3 * singer.rate;
    const slideSeconds = 0.015 + 0.19 * singer.glide;
    const words = randomLyric(random, recentLyrics);
    // Let short vocal phrases lock to the syncopated beat, preserving
    // the consonants that make each word recognizable.
    const spoken = band && scene.song.groove.id === 'breaks' && scene.bpm <= 145;
    const stepsPerBeat = spoken || words.length >= 4 ? 12 : 8;
    const stepLength = beatLength * (scene.bpm >= 168 ? 2 : 1) / stepsPerBeat;
    const offsets = [];
    let elapsedSteps = 0;
    const sounds = words.flatMap((entry, wordIndex) => {
      const stress = entry.light ? -1 : entry.stressedVowel ?? entry.phonemes.findIndex(phoneme => vowelFormants[phoneme]);
      const closing = wordIndex === words.length - 1;
      if (wordIndex && spoken) elapsedSteps = 3 * Math.ceil((elapsedSteps + 1) / 3);
      else if (wordIndex) elapsedSteps += band ? 1 : 2;
      const phonemes = entry.phonemes.map((phoneme, index) => {
        const stressed = stress === index;
        const held = spoken ? (closing ? 5 : 3) : (closing ? 12 : 8) + (band ? 2 : 0);
        const steps = vowelFormants[phoneme] ? (stressed ? held : entry.light || spoken ? 2 : 4)
          : stopFrequencies[phoneme] ? 1 : phoneme === 'h' || spoken ? 2 : 3;
        const offset = elapsedSteps * stepLength;
        const duration = steps * stepLength;
        if (stressed || index === 0) offsets[wordIndex] = offset + duration / 2;
        elapsedSteps += steps;
        return { phoneme, index, stressed, light: entry.light, wordIndex, offset, duration };
      });
      return wordIndex ? [{}, ...phonemes] : phonemes;
    });
    const pitches = band ? band.sing(scene, offsets) : lyricPitches(scene, words.length, random);
    const lyricGain = audio.createGain();
    lyricGain.gain.value = band ? 0.115 : 0.21;
    lyricGain.connect(band?.vocal ?? mixOutput);
    lyricGain.connect(ambience);
    const voicePresence = audio.createBiquadFilter();
    voicePresence.type = 'peaking';
    voicePresence.frequency.value = 1700;
    voicePresence.Q.value = 1;
    voicePresence.gain.value = band ? -1.5 : 1.5;
    voicePresence.connect(lyricGain);
    // Hold the important vowels while keeping the consonants on the beat grid.
    for (const [soundIndex, { phoneme, index, stressed, light, wordIndex, offset, duration }] of sounds.entries()) {
      if (!phoneme) continue;
      const pitch = pitches[wordIndex], previousPitch = pitches[wordIndex - 1];
      const vowel = vowelFormants[phoneme];
      const formants = vowel || consonantFormants[phoneme];
      const breath = phoneme === 'h';
      const buzz = phoneme === 'z' || phoneme === 'dh';
      const fricative = ['f', 's', 'sh', 'th', 'dh', 'z'].includes(phoneme);
      const stopFrequency = stopFrequencies[phoneme];
      const at = when + offset;

      const source = formants ? audio.createOscillator() : noiseSource();
      const envelope = audio.createGain();
      const nextVowel = vowelFormants[sounds[soundIndex + 1]?.phoneme];
      let consonantFrequency = stopFrequency || 1600;
      if (fricative) consonantFrequency = (phoneme === 'dh' ? 1900 : buzz ? 3100 : 4200) + random() * 650;
      if (formants) {
        source.setPeriodicWave(singerWave);
        source.frequency.value = pitch;
      }
      let peak = vowel ? 0.32 : formants ? 0.135 : fricative ? 0.075 : 0.095;
      if (breath) peak = 0.075 + 0.05 * singer.breath;
      if (fricative || stopFrequency) peak *= 1.05 - 0.32 * singer.softness;
      if (stressed) peak = 0.35;
      // High fundamentals tend to hit the vowel resonances harder.
      if (formants) peak *= Math.sqrt(145 * formantScale / pitch);
      if (light) peak *= 0.67;
      // Keep the vowel on the grid and place a short burst of air against it.
      const burst = stopFrequency ? 0.055 : 0.125;
      const initial = index === 0 || nextVowel;
      const skip = formants ? 0 : Math.max(0, duration - burst);
      const onsetAt = at + (initial ? skip : 0);
      const endAt = at + duration - (initial ? 0 : skip);
      const sounding = endAt - onsetAt;
      if (vowel && stressed) {
        let start = previousPitch ?? pitch * (1 - 0.042 * singer.glide);
        if (band) start = pitch + 0.38 * (start - pitch);
        const points = Math.ceil(duration * 100);
        const curve = Float32Array.from({ length: points + 1 }, (_, sample) => {
          const time = sample * duration / points;
          const glide = Math.max(0, 1 - time / Math.min(slideSeconds, duration * 0.4)) ** 2;
          const center = pitch + (start - pitch) * glide;
          const vibrato = Math.min(1, Math.max(0, (time - 0.045) / 0.1)) * Math.sin(time * vibratoHz * Math.PI * 2);
          if (spoken) return center * (1.025 - 0.064 * sample / points);
          return center * (1 + (band ? 0.012 : 0.023) * singer.vibrato * vibrato);
        });
        source.frequency.setValueCurveAtTime(curve, at, duration);
      }
      envelope.gain.setValueAtTime(0, onsetAt);
      const attack = stressed ? 0.012 + 0.060 * singer.softness : 0.008 + 0.016 * singer.softness;
      const release = stressed ? 0.024 + 0.070 * singer.softness : 0.022;
      envelope.gain.linearRampToValueAtTime(peak, onsetAt + Math.min(attack, sounding * 0.2));
      envelope.gain.linearRampToValueAtTime(peak * 0.72, endAt - Math.min(release, sounding * 0.25));
      envelope.gain.linearRampToValueAtTime(0, endAt);
      if (formants) {
        // Air passes through the same mouth as the pitched source. Keep
        // the noise inside the vowel envelope, including on long notes.
        const air = audio.createGain();
        air.gain.value = band ? 0.16 + 0.29 * singer.breath : 0.76 * singer.breath;
        const tone = audio.createGain();
        tone.gain.value = toneLevel;
        source.connect(tone);
        if (band && vowel) {
          // Keep some fundamental under the narrow vowel resonances.
          const chest = audio.createBiquadFilter();
          chest.frequency.value = 330;
          chest.Q.value = -6;
          const level = audio.createGain();
          level.gain.value = 0.33;
          source.connect(chest);
          chest.connect(level);
          level.connect(envelope);
        }
        const noise = noiseSource();
        noise.loop = true;
        noise.connect(air);
        noise.start(onsetAt, (onsetAt - when) % 1);
        noise.stop(endAt);
        formants.forEach((center, formant) => {
          const filter = audio.createBiquadFilter();
          const bandGain = audio.createGain();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(center * formantScale, at);
          if (!vowel && nextVowel) {
            const blend = 0.45 + singer.softness * 0.4;
            filter.frequency.linearRampToValueAtTime((center + (nextVowel[formant] - center) * blend) * formantScale, endAt);
          }
          if (phoneme === 'eye') {
            filter.frequency.setValueAtTime(center * formantScale, at + duration * 0.35);
            filter.frequency.linearRampToValueAtTime(vowelFormants.ih[formant] * formantScale, at + duration * 0.9);
          }
          filter.Q.value = vowel ? [4, 5, 4][formant] : 2.5;
          bandGain.gain.value = bands[formant];
          tone.connect(filter);
          air.connect(filter);
          filter.connect(bandGain);
          bandGain.connect(envelope);
        });
      } else {
        const filter = audio.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = breath ? (nextVowel?.[1] ?? 1400) * formantScale : consonantFrequency * Math.sqrt(formantScale);
        filter.Q.value = breath ? 0.6 : fricative ? 0.8 : 1.3;
        source.connect(filter);
        filter.connect(envelope);
        if (buzz) {
          const voicing = audio.createOscillator();
          const voicingFilter = audio.createBiquadFilter();
          voicing.setPeriodicWave(singerWave);
          voicing.frequency.value = pitch;
          voicingFilter.type = 'lowpass';
          voicingFilter.frequency.value = 720 * formantScale;
          const buzzLevel = audio.createGain();
          buzzLevel.gain.value = 0.86 - 0.36 * singer.softness;
          voicing.connect(voicingFilter);
          voicingFilter.connect(buzzLevel);
          buzzLevel.connect(envelope);
          voicing.start(onsetAt);
          voicing.stop(endAt);
        }
      }
      envelope.connect(voicePresence);
      source.start(onsetAt);
      source.stop(endAt);
      if (soundIndex === sounds.length - 1) whenSourceEnds(source, () => lyricGain.disconnect());
    }
    const text = words.map(({ word }) => word).join(' ');
    const duration = elapsedSteps * stepLength;
    monitor.setWord(text, when, when + duration);
    return duration;
  }

  let drone;
  function startDrone(scene, now) {
    // Compile each spectrum once per track. Other instruments can use the same
    // preset names without inheriting a lead or bass override.
    const { lead, bass, generated } = scene;
    band?.start(scene);
    if (!band && generated.lead) {
      const [theme, answer, edge] = generated.lead.map(wave);
      custom.set(lead, { [lead.shape]: theme, [scene.song.motifs[1].shape]: answer, [lead.edge]: edge });
    }
    if (!band && generated.bass) {
      const [body, edge] = generated.bass.map(wave);
      custom.set(bass, { [bass.shape]: body, [bass.edge]: edge });
    }
    const droneWaves = generated.drone?.map(wave);
    space.start(scene.bpm, scene.echo);
    const output = audio.createGain();
    output.connect(band?.drone ?? effects.input);
    const bed = audio.createGain();
    bed.gain.value = 0;
    bed.connect(output);
    const downbeat = Math.max(now, scene.nextBeatAt);
    const layers = scene.drone.map(settings => {
      const swell = audio.createOscillator();
      const phase = 2 * Math.PI * settings.phase;
      swell.setPeriodicWave(audio.createPeriodicWave(
        new Float32Array([0, Math.sin(phase)]), new Float32Array([0, Math.cos(phase)])
      ));
      swell.frequency.value = scene.bpm / (settings.bars * scene.stepsPerBar * 30);
      swell.start(downbeat);
      // A second, softer waveform comes forward in the trough of each swell.
      function layer(shape, level, direction) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        const depth = audio.createGain();
        gain.gain.value = level / 2;
        depth.gain.value = direction * level / 2;
        swell.connect(depth);
        depth.connect(gain.gain);
        osc.setPeriodicWave(droneWaves ? droneWaves[direction > 0 ? 0 : 1] : timbres[shape]);
        osc.frequency.value = frequency(scene.tonic + settings.interval);
        osc.connect(gain);
        gain.connect(bed);
        osc.start(downbeat);
        return osc;
      }
      return [swell, layer(settings.shape, settings.level * 7 / 8, 1), layer(settings.shadow, settings.level / 2, -1)];
    });
    // Quarter-cycle points always fall on a downbeat.
    const fadeBars = 4 * Math.max(1, Math.round(scene.drone[0].bars * 1.25 / 4));
    drone = { bed, layers, bar: -1, fadeBars };
    return { output, sources: layers.flat(), finished: false };
  }

  function pulseDrone(scene, section, when, position, stepLength) {
    const { song, meter, stepsPerBar, scale } = scene;
    if (position === 0) {
      drone.bar = (drone.bar + 1) % drone.fadeBars;
      const motif = section.motif;
      const degrees = [motif.bass[song.step].degree, ...motif.chords[song.step / stepsPerBar]];
      const pitches = droneVoicing(scene.drone, degrees.map(d => scale.notes[d]));
      drone.layers.forEach(([, tone, shadow], i) => {
        const hz = frequency(scene.tonic + pitches[i]);
        tone.frequency.setValueAtTime(hz, when);
        shadow.frequency.setValueAtTime(hz, when);
      });
    }
    // The same meter pulses as the drums: e.g. 2+2+3 eighths in 7/8.
    const next = meter.pulses.find(step => step > position) ?? stepsPerBar;
    const steps = next - position;
    // Web Audio clamps late starts to the current time. Anchor each point to
    // the beat so a delayed frame cannot push a curve into the next pulse.
    const gain = drone.bed.gain;
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const bar = drone.bar + (position + t * steps) / stepsPerBar;
      const dip = (1 - Math.sin(2 * Math.PI * bar / drone.fadeBars)) / 2;
      const pulse = 1 - 0.1875 * Math.sin(Math.PI * t) ** 2;
      const level = 0.8 * (1 - dip * dip) * pulse;
      if (i === 0) gain.setValueAtTime(level, when);
      else gain.linearRampToValueAtTime(level, when + t * steps * stepLength * 0.9999);
    }
  }

  function fadeDrone(bank, now, fadeTime, onEnded) {
    if (bank.finished) return;
    bank.output.gain.setTargetAtTime(0, now, fadeTime);
    whenSourceEnds(bank.sources[0], () => {
      bank.finished = true;
      bank.output.disconnect();
      space.stop();
      onEnded?.();
    });
    for (const source of bank.sources) source.stop(now + 6 * fadeTime);
  }

  function pluck(midi, when, duration, voice, velocity, send, shape = voice.shape) {
    const env = audio.createGain();
    const hz = frequency(midi);
    const bank = custom.get(voice) ?? timbres;
    // Phase-locked oscillators crossfade from an attack color to the sustained note.
    function layer(timbre, start, end) {
      const osc = audio.createOscillator();
      osc.setPeriodicWave(timbre);
      osc.frequency.value = hz;
      if (start === 1 && end === 1) {
        osc.connect(env);
      } else {
        const blend = audio.createGain();
        blend.gain.setValueAtTime(start, when);
        if (end !== start) blend.gain.linearRampToValueAtTime(end, when + voice.sweep);
        osc.connect(blend);
        blend.connect(env);
      }
      osc.start(when);
      osc.stop(when + (end ? duration : Math.min(duration, voice.sweep)));
    }
    layer(bank[shape], 1 - (voice.depth ?? 0), 1);
    if (voice.edge) layer(bank[voice.edge], voice.depth, 0);
    if (midi < 36) {
      const support = (36 - midi) * 7 / 256;
      layer(bassSupport, support, support);
    }
    env.gain.setValueAtTime(0, when);
    const peak = voice.peak * velocity;
    const attack = Math.min(voice.attack, voice.style ? duration / 3 : duration * 0.2);
    env.gain.linearRampToValueAtTime(peak, when + attack);
    env.gain.linearRampToValueAtTime(peak * (voice.sustain ?? 0.375), when + duration / 2);
    env.gain.linearRampToValueAtTime(0, when + duration);
    if (send) {
      leadColor.frequency.setValueAtTime(voice.cutoff[0], when);
      leadColor.frequency.exponentialRampToValueAtTime(voice.cutoff[1], when + duration / 2);
      env.connect(leadColor);
    } else env.connect(voice.output ?? mixOutput);
  }

  function playChord(scene, chord, when, duration) {
    chord.forEach((degree, index) => {
      const osc = audio.createOscillator();
      const env = audio.createGain();
      const pan = audio.createStereoPanner();
      pan.pan.value = index ? 0.41 : -0.41;
      osc.setPeriodicWave(timbres[scene.pad.shapes[index]]);
      osc.frequency.value = frequency(scene.tonic + scene.pad.octave + scene.scale.notes[degree]);
      env.gain.setValueCurveAtTime(chordEnvelope, when, duration);
      osc.connect(env);
      env.connect(ambience);
      env.connect(pan);
      pan.connect(mixOutput);
      osc.start(when);
      osc.stop(when + duration);
    });
  }

  const chordEnvelope = Float32Array.from({ length: 33 }, (_, i) => i * (32 - i) / (256 * 45));

  function playMotifStep(scene, section, when, position, stepLength, pulse, accented) {
    const { lead, bass, scale, song } = scene;
    const intro = song.clock < scene.stepsPerBar;
    if (position === 0 && section.energy && !intro && random() < scene.pad.chance) {
      playChord(scene, section.motif.chords[song.step / scene.stepsPerBar], when, stepLength * scene.stepsPerBar);
    }
    const swing = stepSwing(scene, position);
    const span = spacing => stepLength * (spacing + (spacing % 2 ? swing : 0));
    const { motif } = section;
    const leadNote = motif.lead[song.step];
    const firstBar = song.step < scene.stepsPerBar;
    const lastBar = song.step >= motif.length - scene.stepsPerBar;
    const wait = leadNote && (firstBar || lastBar) && position === motif.lateStep ? span(1) / 2 : 0;
    // On alternate breakdowns the bass quotes the hook instead of
    // playing its usual line. Keep a downbeat if the hook starts offbeat.
    const quote = !section.energy && Math.abs(section.answerShift) === 1 && firstBar;
    const bassNote = quote ? leadNote ?? (position === 0 ? { degree: 0, spacing: 1 } : null)
      : motif.bass[song.step];
    const root = lead.rootNote + 12 * section.octave;
    if (leadNote && !quote) {
      const trade = section.trade && lastBar;
      const lowHorn = section.octave === 0 || (section.octave === 2 && song.octave === 1);
      const hornRoot = scene.tonic + (lowHorn ? 12 : 24);
      const note = (trade ? hornRoot : root) + scale.notes[leadDegree(section, song.step, scale.notes.length)];
      const accent = position <= 1 ? 1 : pulse ? 0.88 : 0.77;
      const velocity = accent - Math.max(0, note - 68) * 5 / 256;
      const gate = Math.floor((lead.gate * 16 + (leadNote.spacing > 1 ? 17 : 12)) / 2) / 16;
      const duration = Math.min(0.8, (span(leadNote.spacing) - wait) * gate);
      if (trade) pluck(note, when + wait, duration, horns[0], velocity * 1.25, false);
      else pluck(note, when + wait, duration, lead, velocity, true, motif.shape);
    } else if (section.energy < 3 && accented && song.step === section.fillStep) {
      pluck(root + scale.notes[section.fillDegree], when, stepLength * 0.75, lead, 0.55, true, section.motif.shape);
    }
    if (bassNote) {
      const turn = position === song.groove.tail && lastBar;
      const degree = turn ? section.bassTurn ?? bassNote.degree : bassNote.degree;
      const bassRoot = quote ? scene.tonic : bass.rootNote + 12 * section.bassShift;
      const note = bassRoot + scale.notes[degree];
      const bassWait = quote ? wait : 0;
      const duration = Math.min(quote ? 1 : 1.5, (span(bassNote.spacing) - bassWait) * (quote ? 0.875 : bass.gate));
      pluck(note, when + bassWait, duration, bass, quote || position === 0 ? 1 : 0.76, false);
    }
  }

  function drumEnvelope(when, duration, level) {
    const env = audio.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(level, when + Math.min(0.002, duration * 0.15));
    env.gain.linearRampToValueAtTime(level * 0.25, when + duration / 2);
    env.gain.linearRampToValueAtTime(level * 0.04, when + duration * 0.8);
    env.gain.linearRampToValueAtTime(0, when + duration);
    env.connect(drumOutput);
    return env;
  }

  function drumNoise(when, duration, level, cutoff, resonance) {
    const noise = noiseSource();
    const filter = audio.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = resonance;
    noise.connect(filter);
    filter.connect(drumEnvelope(when, duration, level));
    noise.start(when, random() * (1 - duration), duration);
  }

  function kick(when, kit, stepLength, velocity) {
    const duration = Math.min(kit.decay, stepLength * 0.95);
    const osc = audio.createOscillator();
    osc.frequency.setValueAtTime(kit.pitch * kit.sweep, when);
    osc.frequency.exponentialRampToValueAtTime(kit.pitch, when + 0.026);
    osc.connect(drumEnvelope(when, duration, 0.15 * velocity));
    osc.start(when);
    osc.stop(when + duration);
    drumNoise(when, 0.012, kit.click * velocity, 1700, 0.8);
  }

  function snare(when, kit, stepLength, velocity) {
    const duration = Math.min(kit.decay, stepLength);
    const osc = audio.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kit.tone * 1.17, when);
    osc.frequency.exponentialRampToValueAtTime(kit.tone, when + duration * 0.55);
    osc.connect(drumEnvelope(when, duration, kit.body * velocity));
    osc.start(when);
    osc.stop(when + duration);
    drumNoise(when, duration, kit.noise * velocity, kit.cutoff, kit.resonance);
  }

  function hat(when, kit, stepLength, velocity, open) {
    const duration = Math.min(open ? kit.splash : kit.decay, stepLength * 0.85);
    const cutoff = kit.cutoff * (0.9 + random() * 0.2);
    drumNoise(when, duration, 0.035 * velocity, cutoff, kit.resonance);
    const env = drumEnvelope(when, Math.min(duration, 0.022), kit.metal * 0.18 * velocity);
    for (const ratio of [0.72, 1, 1.19]) {
      const osc = audio.createOscillator();
      osc.frequency.value = cutoff * ratio;
      osc.connect(env);
      osc.start(when);
      osc.stop(when + duration);
    }
  }

  function guitar(shape, pan, peak) {
    const output = audio.createStereoPanner();
    output.pan.value = pan;
    output.connect(effects.input);
    return { shape, output, peak, attack: 0.002 };
  }
  const guitars = [guitar('sawtooth', -0.41, 0.044), guitar('pulse', 0.41, 0.034)];
  const horns = [{ shape: 'reed', output: effects.input, peak: 1 / 32, attack: 0.015 },
                 { shape: 'sawtooth', output: effects.input, peak: 1 / 40, attack: 0.019 }];

  function playGroove(scene, section, when, position, duration, pulse, snareHit) {
    const { song, scale, tonic, stepsPerBar } = scene;
    const { groove, clock, step } = song;
    const { energy, motif } = section;
    const turn = Math.floor(clock / (stepsPerBar * groove.turnBars)) * groove.direction % 3;
    const bar = Math.floor(step / stepsPerBar);
    const chord = [motif.bass[bar * stepsPerBar].degree, ...motif.chords[bar]];
    const pitch = role => tonic + 12 + scale.notes[chord[role % 3]];
    // Leave the melody's attacks clear. The horns claim the answer and turnaround.
    const remaining = motif.length - step;
    const reply = (energy >= 2 && step === motif.replyStep) || (energy === 3 && remaining <= 2 && !motif.lead[step]);
    const chop = groove.chops[position];
    if (reply) {
      const role = groove.reply + turn + (remaining <= 2 ? 3 - remaining : 0);
      const length = Math.min(0.24, duration * 0.8);
      pluck(pitch(role), when, length, horns[0], 1, false);
      if (energy === 3) pluck(pitch(role + 1), when, length, horns[1], 1, false);
    } else if (chop && energy >= (chop.late ? 2 : 1) && !motif.lead[step]) {
      const note = pitch(chop.role + turn);
      if (chop.late) pluck(note + 12, when + duration / 2, Math.min(0.074, duration / 2), guitars[1], 1, false);
      else pluck(note, when, Math.min(0.1, duration * 0.75), guitars[0], 1, false);
    }
    if (energy && !snareHit && !reply && (clock + groove.bellOffset) % groove.bellCycle === 0) {
      const hit = audio.createOscillator();
      hit.setPeriodicWave(timbres.reed);
      const hz = frequency(tonic + 24);
      hit.frequency.setValueAtTime(1.25 * hz, when);
      hit.frequency.linearRampToValueAtTime(hz, when + 0.008);
      hit.connect(drumEnvelope(when, 0.050, pulse ? 0.016 : 0.022));
      hit.start(when);
      hit.stop(when + 0.050);
    }
  }

  function playBeat(scene, section, when, position, beatLength, pulse, singing) {
    const { song, stepsPerBar } = scene;
    const drumPattern = song.groove.drums[Math.floor(song.clock / stepsPerBar) % 2];
    const stripped = section.energy === 0;
    const stepLength = beatLength / 2;
    const stepDuration = stepLength * (1 + stepSwing(scene, position));
    if (position === 0) effects.downbeat(when, scene);
    if (pulse) pulseDrone(scene, section, when, position, stepLength);
    if (band) {
      const { kick, snare } = band.play(scene, section, when, position, stepDuration, pulse, singing);
      if (pulse || kick || snare) monitor.queueBeat(when, pulse, kick, snare);
      return;
    }
    const hasKick = stripped ? position === 0 : drumPattern.kicks[position];
    const fill = song.step === section.motif.length - 1 && section.energy !== 1;
    const hasSnare = fill || (!stripped && drumPattern.snares[position]);
    if (pulse || hasKick || hasSnare) monitor.queueBeat(when, pulse, hasKick, hasSnare);
    const accent = pulse ? 1 : 0.76;
    const { drumSet } = scene;
    if (hasKick) kick(when, drumSet.kick, stepDuration, position === 0 ? 1 : accent * (0.7 + random() * 0.2));
    if (hasSnare) snare(when, drumSet.snare, stepDuration, (pulse ? 0.62 : 0.34) * (0.85 + random() * 0.15));
    playMotifStep(scene, section, when, position, stepLength, pulse, hasKick || hasSnare);
    playGroove(scene, section, when, position, stepDuration, pulse, hasSnare);
    if (!hasSnare && drumPattern.hats[position] && (!stripped || song.step >= stepsPerBar)) {
      const open = random() < (pulse ? 0.10 : 0.18);
      hat(when, drumSet.hat, stepDuration, accent * (0.50 + random() * 0.50), open);
    }
  }

  function stepSwing(scene, position) {
    return position % 2 ? -scene.swing : scene.swing;
  }

  let singingUntil = -Infinity;
  function schedule(scene, endAt, sing = true, changeAt = Infinity) {
    const now = audio.currentTime;
    const { song, scale, stepsPerBar } = scene;
    const beatLength = 60 / scene.bpm;
    while (scene.nextBeatAt < endAt) {
      const section = song.sections[song.section];
      const position = song.step % stepsPerBar;
      const pulse = scene.meter.pulses.includes(position);
      // Let the singer enter on an answer bar between statements of the hook.
      const entrance = band ? song.step % (stepsPerBar * 2) === stepsPerBar && scene.nextBeatAt + 12 < changeAt : pulse;
      const startsLine = sing && entrance && scene.nextBeatAt + 0.000001 >= scene.nextWordAt;
      playBeat(scene, section, scene.nextBeatAt, position, beatLength, pulse, startsLine || scene.nextBeatAt < singingUntil);
      if (startsLine) {
        const gapSeconds = 18 + random() * 12;
        // A late timer must still consume the same lyric and performance draws.
        const lyricDuration = singLyric(scene, Math.max(now, scene.nextBeatAt), beatLength);
        singingUntil = scene.nextBeatAt + lyricDuration;
        scene.nextWordAt = scene.nextBeatAt + Math.max(gapSeconds, lyricDuration + 6.5);
      }
      song.clock++;
      if (++song.step === section.motif.length) {
        song.step = 0;
        if (++song.section === song.sections.length) {
          song.section = 0;
          const remaining = Math.round((changeAt - scene.nextBeatAt) / (section.motif.length * beatLength / 2));
          if (!band || remaining > 0) {
            const arrange = band?.arrange ?? arrangeMotifs;
            song.sections = arrange(song.motifs, song.octave, scale, song.groove, random, remaining);
          }
        }
      }
      scene.nextBeatAt += beatLength / 2 * (1 + stepSwing(scene, position));
    }
  }

  function finish(scene, when, next) {
    drone.bed.gain.setTargetAtTime(0, when, 0.42);
    band.finish(scene, when, next);
  }
  return { startDrone, fadeDrone, schedule, finish: band ? finish : undefined };
}
