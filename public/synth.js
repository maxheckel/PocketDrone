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
const waveformNames = ['sine', 'triangle', 'sawtooth', 'square'];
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
  { word: 'freedom', phonemes: ['f', 'r', 'ee', 'd', 'schwa', 'm'], stressedVowel: 2 }
];
const vowelFormants = {
  ee: [300, 2200, 3000], ih: [400, 1900, 2600], eh: [530, 1750, 2500],
  ae: [700, 1500, 2500], uh: [600, 1200, 2400], er: [450, 1250, 1550],
  ah: [800, 1200, 2600], oh: [500, 900, 2500], oo: [350, 800, 2200],
  schwa: [470, 1420, 2440], eye: [800, 1200, 2600], ay: [550, 1800, 2700]
};
const consonantFormants = {
  w: [280, 650, 2200], l: [360, 1250, 2650], r: [330, 1150, 1550],
  m: [250, 1000], n: [280, 1600], ng: [250, 2000]
};
const stopFrequencies = { b: 800, d: 2300, g: 1500, k: 1700, p: 950, t: 2900 };

function supportTone(scale) {
  return [7, 8, 5, 6].find(interval => scale.notes.includes(interval)) ?? scale.notes[scale.notes.length - 1];
}

function randomMelody({ rootNote, shape, peak, attack, firstOctave, highestOctave }, scale) {
  const count = 1 + Math.floor(Math.random() * 4);
  const degrees = scale.notes.length;
  const starts = scale.notes.map((_, degree) => degree);
  const support = scale.notes.indexOf(supportTone(scale));
  const motifs = Array.from({ length: count }, () => {
    const [start] = starts.splice(Math.floor(Math.random() * starts.length), 1);
    const second = (start + 1 + Math.floor(Math.random() * (degrees - 1))) % degrees;
    const third = (second + (Math.random() < 0.5 ? 1 : degrees - 1)) % degrees;
    const landing = Math.random() < 0.5 ? start : (start === 0 ? support : 0);
    const spacings = Array.from({ length: 3 }, () => 1 + Math.floor(Math.random() * 3));
    spacings.push(2);
    return { degrees: [start, second, third, landing], spacings };
  });
  const octave = firstOctave + Math.floor(Math.random() * (highestOctave - firstOctave + 1));
  return {
    motifs,
    rootNote, shape, peak, attack, firstOctave, highestOctave,
    octave,
    phraseOctave: octave,
    nextMotif: 0,
    index: 0,
    stepsUntilNote: 2 + Math.floor(Math.random() * 4),
    stepsUntilBlip: 2
  };
}

function randomDrone(bpm, scale) {
  const tempoBias = 1 + (bpm - 48) / 46;
  const support = supportTone(scale);
  const colorTones = scale.notes.filter(note => note !== 0 && note !== 6 && note !== support);
  const intervals = [Math.random() < 1 / 3 ? 12 : 0, support + (Math.random() < 0.25 ? 12 : 0),
    12 + colorTones[Math.floor(Math.random() * colorTones.length)]];
  return intervals.map((interval, index) => ({
    interval,
    shape: waveformNames[Math.floor(Math.random() * waveformNames.length)],
    period: [24, 20, 18][index] + Math.floor([52, 48, 40][index] * Math.random() ** tempoBias),
    phase: Math.random(),
    level: [18, 12, 8][index] / 1024
  }));
}

function randomScene(previous, nextBeatAt) {
  const bpm = 48 + Math.floor(Math.random() * (240 - 48 + 1));
  const tonic = 36 + Math.floor(Math.random() * 12);
  const scaleChoices = scaleOptions.filter(option => option !== previous?.scale);
  const scale = scaleChoices[Math.floor(Math.random() * scaleChoices.length)];
  const meterChoices = timeSignatures.filter(option => option !== previous?.meter);
  const meter = meterChoices[Math.floor(Math.random() * meterChoices.length)];
  const stepsPerBar = meter.numerator * 8 / meter.denominator;
  const leadShape = waveformNames[Math.floor(Math.random() * waveformNames.length)];
  const melody = randomMelody({ rootNote: tonic, shape: leadShape, peak: 0.055, attack: 0.025,
    firstOctave: 1, highestOctave: 3 }, scale);
  return {
    tonic, scale, bpm, leadShape, meter, stepsPerBar,
    drone: randomDrone(bpm, scale),
    melody,
    bass: {
      rootNote: 30 + (tonic - 30) % 12,
      shape: Math.random() < 0.5 ? 'sine' : 'triangle',
      peak: 0.062, attack: 0.016,
      motifIndex: 0, barsLeft: 0, notes: []
    },
    drumSet: randomDrumSet(),
    nextBeatAt,
    drumStep: 0,
    drumPattern: randomDrumBar(meter, stepsPerBar),
    nextWordAt: nextBeatAt + stepsPerBar * 60 / bpm // Two full bars of eighth notes.
  };
}

function frequency(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }

function wordPitches(tonic, scale) {
  // Keep three anchors in the speaking octave from A2 through G-sharp 3.
  const lowest = 45;
  const support = supportTone(scale);
  const color = scale.notes.find(note => note === 3 || note === 4) ??
    scale.notes.find(note => note > support && note !== 6) ??
    scale.notes.find(note => note !== 0 && note !== support);
  const chord = [0, color, support]
    .map(interval => lowest + (tonic + interval + 12 - lowest) % 12);
  const pick = Math.random();
  const anchor = chord[pick < 0.6 ? 0 : pick < 0.8 ? 1 : 2];
  const [low, middle, high] = [...chord].sort((a, b) => a - b);
  const accent = anchor === middle ? (Math.random() < 0.5 ? low : high) : middle;
  return { pitch: frequency(anchor), stressedPitch: frequency(accent) };
}

function randomDrumSet() {
  const pick = voices => voices[Math.floor(Math.random() * voices.length)];
  const kick = pick([
    { pitch: 46, sweep: 1.8, decay: 0.25, click: 0.012 },
    { pitch: 59, sweep: 2.6, decay: 0.15, click: 0.030 },
    { pitch: 73, sweep: 1.5, decay: 0.12, click: 0.022 },
    { pitch: 51, sweep: 3.4, decay: 0.28, click: 0.008 }
  ]);
  const snare = pick([
    { tone: 166, cutoff: 1800, resonance: 0.65, decay: 0.14, body: 0.055, noise: 0.11, bursts: 1 },
    { tone: 215, cutoff: 3100, resonance: 0.75, decay: 0.095, body: 0.024, noise: 0.13, bursts: 3 },
    { tone: 143, cutoff: 1200, resonance: 1.15, decay: 0.12, body: 0.080, noise: 0.070, bursts: 1 },
    { tone: 254, cutoff: 3900, resonance: 0.55, decay: 0.07, body: 0.045, noise: 0.105, bursts: 1 }
  ]);
  const hat = pick([
    { cutoff: 6800, resonance: 0.75, decay: 0.040, splash: 0.11, metal: 0.010 },
    { cutoff: 4900, resonance: 1.20, decay: 0.064, splash: 0.17, metal: 0.016 },
    { cutoff: 8900, resonance: 0.65, decay: 0.024, splash: 0.09, metal: 0.005 },
    { cutoff: 5800, resonance: 1.7, decay: 0.043, splash: 0.14, metal: 0.022 }
  ]);
  return {
    kick: { ...kick, pitch: kick.pitch * (0.92 + Math.random() * 0.16) },
    snare: { ...snare, tone: snare.tone * (0.9 + Math.random() * 0.2) },
    hat: { ...hat, cutoff: hat.cutoff * (0.9 + Math.random() * 0.2) }
  };
}

function randomDrumBar(meter, stepsPerBar) {
  const kicks = [], snares = [], hats = [];
  for (let step = 0; step < stepsPerBar; step++) {
    const pulse = meter.pulses.includes(step);
    kicks.push(step === 0 || step === meter.secondaryKick || Math.random() < (pulse ? 0.42 : 0.16));
    snares.push(step === meter.backbeats[0] || (step === meter.backbeats[1] ? Math.random() < 0.82 :
      !pulse && Math.random() < 0.12));
    hats.push(Math.random() < (pulse ? 0.78 : 0.48));
  }
  return { kicks, snares, hats };
}

function createSynth(audio, mixOutput, monitor) {
  const drumOutput = audio.createGain();
  drumOutput.gain.value = 0.72;
  drumOutput.connect(mixOutput);
  let activeWord;
  let noiseBuffer;

  function speakWord(scene, when, beatLength) {
    const entry = wordBank[Math.floor(Math.random() * wordBank.length)];
    const wordGain = audio.createGain();
    activeWord = wordGain;
    wordGain.gain.value = 0.29;
    wordGain.connect(mixOutput);
    const voicePresence = audio.createBiquadFilter();
    voicePresence.type = 'peaking';
    voicePresence.frequency.value = 1700;
    voicePresence.Q.value = 1;
    voicePresence.gain.value = 2.5;
    voicePresence.connect(wordGain);
    // Eight subdivisions per quarter note give short consonants their own slot.
    const stepsPerBeat = 8;
    const stepLength = beatLength / stepsPerBeat;
    let elapsedSteps = 0;
    const { pitch, stressedPitch } = wordPitches(scene.tonic, scene.scale);
    const pitchAccent = entry.stressedVowel ?? entry.phonemes.findIndex(phoneme => vowelFormants[phoneme]);
    for (const [index, phoneme] of entry.phonemes.entries()) {
      const vowel = vowelFormants[phoneme];
      const formants = vowel || consonantFormants[phoneme];
      const breath = phoneme === 'h';
      const buzz = phoneme === 'z';
      const fricative = ['f', 's', 'sh', 'th', 'z'].includes(phoneme);
      const stopFrequency = stopFrequencies[phoneme];
      let phonemeSteps = stopFrequency ? 1 : breath ? 2 : 3;
      if (vowel) {
        phonemeSteps = entry.stressedVowel === undefined ? 4 : entry.stressedVowel === index ? 5 : 3;
      }
      const at = when + elapsedSteps * stepLength;
      const duration = phonemeSteps * stepLength;
      elapsedSteps += phonemeSteps;

      const source = audio.createOscillator();
      const envelope = audio.createGain();
      const nextVowel = vowelFormants[entry.phonemes[index + 1]];
      source.type = formants ? 'sawtooth' : breath ? 'triangle' : 'square';
      let consonantFrequency = stopFrequency || 1600;
      if (breath) consonantFrequency = 530;
      if (fricative) consonantFrequency = (buzz ? 3100 : 4200) + Math.random() * 1000;
      source.frequency.value = formants ? (index === pitchAccent ? stressedPitch : pitch) : consonantFrequency;
      let peak = vowel ? 0.32 : formants ? 0.23 : fricative ? 0.14 : 0.13;
      if (breath) peak = 0.035;
      if (buzz) peak = 0.1;
      if (index === entry.stressedVowel) peak = 0.36;
      const onsetAt = at + (stopFrequency && index > 0 ? duration * 0.3 : 0);
      const endAt = at + duration;
      envelope.gain.setValueAtTime(0, onsetAt);
      envelope.gain.linearRampToValueAtTime(peak, onsetAt + Math.min(0.014, duration * 0.1));
      envelope.gain.linearRampToValueAtTime(peak * 0.72, endAt - Math.min(0.022, duration * 0.25));
      envelope.gain.linearRampToValueAtTime(0, endAt);
      if (formants) {
        formants.forEach((center, band) => {
          const filter = audio.createBiquadFilter();
          const bandGain = audio.createGain();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(center, at);
          if (phoneme === 'w' && nextVowel) {
            filter.frequency.linearRampToValueAtTime((center + nextVowel[band]) / 2, endAt);
          }
          if (phoneme === 'eye') {
            filter.frequency.setValueAtTime(center, at + duration * 0.35);
            filter.frequency.linearRampToValueAtTime(vowelFormants.ih[band], at + duration * 0.9);
          }
          filter.Q.value = vowel ? [4, 5, 4][band] : 2.5;
          bandGain.gain.value = [1, 0.85, 0.35][band];
          source.connect(filter);
          filter.connect(bandGain);
          bandGain.connect(envelope);
        });
      } else {
        const filter = audio.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = breath ? nextVowel?.[1] ?? 1400 : consonantFrequency;
        filter.Q.value = breath ? 0.6 : fricative ? 0.8 : 1.3;
        source.connect(filter);
        filter.connect(envelope);
        if (breath) {
          for (const frequency of [829, 1193, 1687, 2179]) {
            const overtone = audio.createOscillator();
            overtone.type = 'triangle';
            overtone.frequency.value = frequency;
            overtone.connect(filter);
            overtone.start(onsetAt);
            overtone.stop(endAt);
          }
        }
        if (buzz) {
          const voicing = audio.createOscillator();
          const voicingFilter = audio.createBiquadFilter();
          voicing.type = 'sawtooth';
          voicing.frequency.value = pitch;
          voicingFilter.type = 'lowpass';
          voicingFilter.frequency.value = 720;
          voicing.connect(voicingFilter);
          voicingFilter.connect(envelope);
          voicing.start(onsetAt);
          voicing.stop(endAt);
        }
      }
      envelope.connect(voicePresence);
      source.start(onsetAt);
      source.stop(endAt);
      if (index === entry.phonemes.length - 1) {
        source.onended = () => {
          wordGain.disconnect();
          if (activeWord === wordGain) activeWord = undefined;
        };
      }
    }
    monitor.setWord(entry.word, when, when + elapsedSteps * stepLength);
    return Math.ceil(elapsedSteps / stepsPerBeat) + 1;
  }

  function stopWord() {
    activeWord?.disconnect();
    activeWord = undefined;
    monitor.setWord('');
  }

  function startDrone(scene, now) {
    const output = audio.createGain();
    output.connect(mixOutput);
    const layers = scene.drone.map(settings => {
      const gain = audio.createGain();
      gain.connect(output);
      const swell = audio.createOscillator();
      const depth = audio.createGain();
      const phase = 2 * Math.PI * settings.phase;
      swell.setPeriodicWave(audio.createPeriodicWave(
        new Float32Array([0, Math.sin(phase)]), new Float32Array([0, Math.cos(phase)])
      ));
      swell.frequency.value = 1 / settings.period;
      depth.gain.value = settings.level * 104 / 256;
      gain.gain.value = settings.level * 152 / 256;
      swell.connect(depth);
      depth.connect(gain.gain);
      swell.start(now);
      const tones = settings.shape === 'sine' ? [['sine', 1]] : [['sine', 0.75], [settings.shape, 0.25]];
      const sources = tones.map(([shape, weight]) => {
        const osc = audio.createOscillator();
        const blend = audio.createGain();
        osc.type = shape;
        osc.frequency.value = frequency(scene.tonic + settings.interval);
        blend.gain.value = weight;
        osc.connect(blend);
        blend.connect(gain);
        osc.start(now);
        return osc;
      });
      return [swell, ...sources];
    });
    return { output, sources: layers.flat() };
  }

  function fadeDrone(bank, now, fadeTime) {
    bank.output.gain.setTargetAtTime(0, now, fadeTime);
    bank.sources[0].onended = () => bank.output.disconnect();
    for (const source of bank.sources) source.stop(now + 6 * fadeTime);
  }

  function pluck(midi, when, duration, voice) {
    const osc = audio.createOscillator();
    const env = audio.createGain();
    osc.type = voice.shape;
    osc.frequency.value = frequency(midi);
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(voice.peak, when + Math.min(voice.attack, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.001, when + duration * 0.88);
    env.gain.linearRampToValueAtTime(0, when + duration);
    osc.connect(env);
    env.connect(mixOutput);
    osc.start(when);
    osc.stop(when + duration);
  }

  function playMelodyNote(scene, voice, degree, octave, spacing, when, stepLength) {
    const note = voice.rootNote + 12 * octave + scene.scale.notes[degree];
    pluck(note, when, Math.min(0.7, stepLength * spacing * 7 / 8), voice);
  }

  function playMelodyStep(scene, melody, when, stepLength, accented) {
    const count = melody.motifs.length;
    if (melody.stepsUntilNote > 0) --melody.stepsUntilNote;
    if (melody.index === 0 && melody.stepsUntilNote > 2) {
      if (melody.stepsUntilBlip > 0) --melody.stepsUntilBlip;
      if (accented && melody.stepsUntilBlip === 0) {
        const octave = melody.firstOctave + Math.floor(Math.random() * (melody.highestOctave - melody.firstOctave + 1));
        playMelodyNote(scene, melody, Math.floor(Math.random() * scene.scale.notes.length), octave, 2, when, stepLength);
        const delayHalfSeconds = 3 + Math.floor(Math.random() * 4);
        melody.stepsUntilBlip = 1 + Math.floor(delayHalfSeconds * scene.bpm / 60);
      }
    }
    if (melody.stepsUntilNote > 0 || (melody.index === 0 && !accented)) return;
    const motif = melody.motifs[melody.nextMotif];
    const spacing = motif.spacings[melody.index];
    playMelodyNote(scene, melody, motif.degrees[melody.index], melody.phraseOctave, spacing, when, stepLength);
    if (++melody.index < motif.degrees.length) {
      melody.stepsUntilNote = spacing;
      return;
    }
    melody.index = 0;
    melody.nextMotif = (melody.nextMotif + 1) % count;
    melody.stepsUntilNote = 4 + Math.floor((5 + Math.floor(Math.random() * 7)) * scene.bpm / 30);
    melody.stepsUntilBlip = 2 + Math.floor(Math.random() * 3);
    melody.phraseOctave = melody.octave;
    if (melody.firstOctave < melody.highestOctave && Math.random() < 0.25) {
      melody.phraseOctave += melody.octave === melody.highestOctave ? -1 : 1;
    }
  }

  function playBassStep(scene, position, when, stepLength) {
    const { bass, melody, stepsPerBar, scale } = scene;
    if (position === 0 && bass.barsLeft-- <= 0) {
      const firstPhrase = bass.notes.length === 0;
      if (!firstPhrase && melody.motifs.length > 1 && Math.random() < 0.65) {
        bass.motifIndex = (bass.motifIndex + 1 + Math.floor(Math.random() * (melody.motifs.length - 1))) %
          melody.motifs.length;
      }
      const motif = melody.motifs[bass.motifIndex];
      const rotation = firstPhrase || Math.random() < 0.4 ? 0 : Math.floor(Math.random() * motif.degrees.length);
      const spacings = motif.spacings.map(spacing => firstPhrase ? spacing : Math.max(1,
        spacing + Math.floor(Math.random() * 3) - 1));
      const total = spacings.reduce((sum, spacing) => sum + spacing, 0);
      // Give every note a slot, then distribute the other steps using the motif rhythm.
      let elapsed = 0;
      bass.notes = motif.degrees.map((_, index) => {
        const step = index + Math.floor(elapsed * (stepsPerBar - motif.degrees.length) / total);
        elapsed += spacings[index];
        return { step, degree: motif.degrees[(index + rotation) % motif.degrees.length] };
      });
      bass.barsLeft = 1 + Math.floor(Math.random() * 4);
    }
    const index = bass.notes.findIndex(note => note.step === position);
    if (index >= 0) {
      const next = bass.notes[index + 1]?.step ?? stepsPerBar;
      pluck(bass.rootNote + scale.notes[bass.notes[index].degree], when,
        Math.min(1.05, stepLength * (next - position) * 0.88), bass);
    } else if (position > 0 && position % 2 === 1 && Math.random() < 0.12) {
      const next = bass.notes.find(note => note.step === position + 1);
      if (next) {
        const approach = (next.degree + (Math.random() < 0.5 ? 1 : scale.notes.length - 1)) % scale.notes.length;
        pluck(bass.rootNote + scale.notes[approach], when, stepLength * 0.6,
          { ...bass, peak: bass.peak * 0.53 });
      }
    }
  }

  function drumEnvelope(when, duration, level) {
    const env = audio.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(level, when + Math.min(0.002, duration * 0.15));
    env.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    env.connect(drumOutput);
    return env;
  }

  function drumNoise(when, duration, level, cutoff, resonance) {
    if (!noiseBuffer) {
      noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
      const samples = noiseBuffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = 2 * Math.random() - 1;
    }
    const noise = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    noise.buffer = noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    filter.Q.value = resonance;
    noise.connect(filter);
    filter.connect(drumEnvelope(when, duration, level));
    noise.start(when, Math.random() * (1 - duration), duration);
  }

  function kick(when, kit, stepLength, velocity) {
    const duration = Math.min(kit.decay, stepLength * 1.25);
    const osc = audio.createOscillator();
    osc.frequency.setValueAtTime(kit.pitch * kit.sweep, when);
    osc.frequency.exponentialRampToValueAtTime(kit.pitch, when + duration * 0.48);
    osc.connect(drumEnvelope(when, duration, 0.24 * velocity));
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
    for (let burst = 0; burst < kit.bursts - 1; burst++) {
      drumNoise(when + burst * 0.009, 0.013, kit.noise * velocity * 0.6, kit.cutoff, kit.resonance);
    }
    const noiseDelay = (kit.bursts - 1) * 0.009;
    drumNoise(when + noiseDelay, duration - noiseDelay, kit.noise * velocity, kit.cutoff, kit.resonance);
  }

  function hat(when, kit, stepLength, velocity, open) {
    const duration = Math.min(open ? kit.splash : kit.decay, stepLength * (open ? 1.35 : 0.8));
    const cutoff = kit.cutoff * (0.9 + Math.random() * 0.2);
    drumNoise(when, duration, 0.065 * velocity, cutoff, kit.resonance);
    const env = drumEnvelope(when, duration, kit.metal * velocity);
    for (const ratio of [0.72, 1, 1.19]) {
      const osc = audio.createOscillator();
      osc.frequency.value = cutoff * ratio;
      osc.connect(env);
      osc.start(when);
      osc.stop(when + duration);
    }
  }

  function playBeat(scene, when, position, beatLength, pulse) {
    const stepLength = beatLength / 2;
    const hasKick = scene.drumPattern.kicks[position];
    const hasSnare = scene.drumPattern.snares[position];
    if (pulse || hasKick || hasSnare) monitor.queueBeat(when, pulse, hasKick, hasSnare);
    const accent = pulse ? 1 : 0.76;
    const { drumSet } = scene;
    if (hasKick) kick(when, drumSet.kick, stepLength, accent * (0.78 + Math.random() * 0.22));
    if (hasSnare) snare(when, drumSet.snare, stepLength, accent * (0.70 + Math.random() * 0.30));
    playMelodyStep(scene, scene.melody, when, stepLength, hasKick || hasSnare);
    playBassStep(scene, position, when, stepLength);
    if (scene.drumPattern.hats[position]) {
      const open = Math.random() < (pulse ? 0.10 : 0.18);
      hat(when, drumSet.hat, stepLength, accent * (0.50 + Math.random() * 0.50), open);
    }
  }

  function schedule(scene, endAt, lastWordAt = Infinity) {
    const now = audio.currentTime;
    const beatLength = 60 / scene.bpm;
    while (scene.nextBeatAt < endAt) {
      const pulse = scene.meter.pulses.includes(scene.drumStep);
      playBeat(scene, scene.nextBeatAt, scene.drumStep, beatLength, pulse);
      if (pulse && scene.nextBeatAt < lastWordAt && scene.nextBeatAt + 0.000001 >= scene.nextWordAt) {
        const gapSeconds = 18 + Math.random() * 12;
        const beatsWithRoomForWord = scene.nextBeatAt >= now ? speakWord(scene, scene.nextBeatAt, beatLength) : 0;
        scene.nextWordAt = scene.nextBeatAt + Math.max(gapSeconds, beatsWithRoomForWord * beatLength);
      }
      scene.drumStep = (scene.drumStep + 1) % scene.stepsPerBar;
      if (scene.drumStep === 0) scene.drumPattern = randomDrumBar(scene.meter, scene.stepsPerBar);
      scene.nextBeatAt += beatLength / 2;
    }
  }

  return { startDrone, fadeDrone, stopWord, schedule };
}
