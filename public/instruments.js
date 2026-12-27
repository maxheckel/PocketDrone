// Each voice has two resonances. The second can be the attack of a key, a
// slowly opening fifth harmonic, or another oscillator drifting against it.
// All times are in seconds. Cutoffs are multiples of the note frequency.
// generate-instruments.cjs exports the same recipes to both embedded players.
const voices = (() => {
  // Sample one period of phase modulation, then retain only its lowest
  // harmonics. Browsers and microcontrollers can play the same band-limited
  // sidebands without evaluating the modulator on every audio frame.
  function sidebands(multiple, index) {
    const bins = Array(16).fill(0);
    for (let i = 1; i < 128; i++) {
      const phase = Math.PI * i / 128;
      const value = Math.sin(phase + index * Math.sin(multiple * phase));
      for (let h = 1; h <= bins.length; h++) bins[h - 1] += value * Math.sin(h * phase) / 64;
    }
    return bins;
  }
  const spectra = {
    alloy: sidebands(3, 1.55),
    prism: sidebands(5, 1.13),
    buzz: sidebands(2, 2.42),
    silk: [1, 0.035, -0.058, 0, 0.016],
    velvet: [1, 0.36, 0.13, -0.055, 0, 0.024],
    felt: [1, -0.15, 0.16, -0.09, 0.045, -0.054, 0.02],
    wood: [1, 0.12, -0.47, 0.04, 0.21, 0.01, -0.085, 0, 0.043],
    wire: [1, 0.76, 0.28, -0.24, -0.4, -0.14, 0.18, 0.23, 0.092, -0.12, -0.1],
    hollow: [1, 0, 0.68, 0, 0.31, 0, 0.17, 0, 0.13, 0, 0.08],
    glass: [1, 0, 0.045, -0.13, 0, 0, 0.28, 0.01, 0, -0.06],
    reed: [0.86, -0.08, 1, 0.17, -0.36, 0, 0.095, -0.043],
    organ: [0.81, 1, 0.27, 0.47, 0.08, 0, 0, 0.14],
    throat: [0.77, 0.09, -0.32, 1, 0.54, 0.06, 0, -0.27, -0.18],
    brass: [0.69, 1, 0.66, 0.53, 0.39, 0.28, 0.24, 0.17, 0.095, 0.04],
    saw: Array.from({ length: 16 }, (_, h) => 1 / (h + 1)),
    string: [1, -0.46, 0.13, 0.41, -0.25, 0.22, 0.25, -0.16, 0.044, 0.093, -0.083],
    pulse: Array.from({ length: 16 }, (_, h) => Math.sin((h + 1) * 0.57) / ((h + 1) * Math.sin(0.57))),
    bite: [0.26, 0.25, 0.8, 0.7, -0.23, 0.53, 0.09, 0.08, 0, -0.24, -0.18],
    growl: [0.42, 0.24, -0.17, 0.03, 0.18, 0.69, 1, 0.74, 0.21, 0.04, -0.08, -0.39, -0.25]
  };
  function patch(body, color, attack, decay, release, level, options = {}) {
    return { body, color, attack, decay, release, level, ratio: 1, drift: 4, mix: 0.44,
      rise: 0.004, ring: 0.16, cutoff: 9, floor: 2.2, resonance: -2, bend: 0, vibrato: 0, ...options };
  }
  const bank = {
    // Struck / plucked. The short inharmonic modes are independent of the sustain.
    tine: patch('velvet', 'silk', .007, .88, .39, .96, { ratio: 4.015, mix: .52, ring: .17, bend: 4 }),
    bell: patch('glass', 'silk', .004, .55, .62, .98, { ratio: 2.99, mix: .50, ring: .29, floor: 3.4 }),
    mallet: patch('silk', 'wood', .003, .22, .32, 1.21, { ratio: 3.92, mix: .70, ring: .064, bend: 14 }),
    harp: patch('felt', 'wire', .003, .39, .47, 1.11, { ratio: 2.002, mix: .75, ring: .107, cutoff: 14, bend: 7 }),
    pluck: patch('saw', 'pulse', .004, .23, .23, 1.10, { mix: .42, ring: .088, cutoff: 15, floor: 1.6, resonance: 3.4 }),
    keys: patch('felt', 'organ', .009, 1.20, .42, .96, { mix: .55, ring: .32, drift: -6, cutoff: 6, bend: 3 }),
    // Reeds and sustained oscillator pairs.
    organ: patch('organ', 'hollow', .022, 4.2, .21, .91, { rise: .036, mix: .32, ring: 2.5, floor: 5 }),
    flute: patch('silk', 'wood', .048, 1.72, .32, .89, { rise: .075, mix: .42, ring: .62, bend: -29, vibrato: 13 }),
    reed: patch('reed', 'wood', .021, .98, .32, .73, { rise: .032, mix: .38, ring: .58, floor: 4, vibrato: 9 }),
    vowel: patch('velvet', 'throat', .026, 1.1, .42, .83, { mix: .59, rise: .12, ring: .52, floor: 5, bend: -13, vibrato: 7 }),
    brass: patch('saw', 'brass', .019, .78, .21, .96, { mix: .79, rise: .055, ring: .32, drift: 8, bend: -41, floor: 3.2 }),
    saw: patch('saw', 'wire', .006, .49, .33, .94, { drift: -10, mix: .52, ring: .37, bend: 4 }),
    pulse: patch('hollow', 'pulse', .005, .64, .27, .94, { mix: .58, ring: .34, drift: 7, cutoff: 12, floor: 3.5 }),
    stack: patch('saw', 'saw', .019, 1.13, .74, .87, { rise: .018, mix: .84, drift: 15, ring: 1.4, floor: 4.2, cutoff: 13 }),
    pad: patch('string', 'saw', .14, 4.4, .85, .90, { rise: .26, mix: .58, drift: -11, ring: 3.2, floor: 3.2, cutoff: 5 }),
    choir: patch('silk', 'throat', .087, 2.7, .79, .65, { rise: .21, mix: .62, drift: 8, ring: 2, floor: 4.6, cutoff: 6, vibrato: 5 }),
    shimmer: patch('glass', 'string', .051, 1.92, .71, .88, { ratio: 2, rise: .13, mix: .39, drift: 10, ring: 1.7, floor: 5 }),
    steel: patch('wire', 'glass', .003, .35, .51, 1.02, { ratio: 2.009, mix: .49, ring: .13, bend: 17, cutoff: 15 }),
    velvet: patch('wood', 'string', .031, 1.57, .59, .86, { ratio: 2, rise: .094, mix: .31, drift: -9, ring: .63, vibrato: 6 }),
    crystal: patch('silk', 'prism', .009, .77, .73, .90, { mix: .81, ring: .19, drift: 2, vibrato: 3 }),
    marimba: patch('velvet', 'alloy', .003, .26, .34, 1.11, { mix: .91, ring: .085, bend: 9, cutoff: 14 }),
    shimmerPad: patch('felt', 'prism', .059, 2.5, .8, .83, { mix: .47, rise: .18, drift: -13, ring: 1.32, floor: 4.3 }),
    // Bass patches retain a steady fundamental when the upper layer moves.
    fmBass: patch('velvet', 'buzz', .006, .67, .09, .92, { mix: .88, ring: .18, rise: .014, bend: 18, cutoff: 17, floor: 3.3 }),
    sub: patch('silk', 'velvet', .009, 1.15, .095, .83, { ratio: 2, mix: .23, ring: .28, bend: 69 }),
    round: patch('velvet', 'felt', .006, .7, .105, .97, { mix: .31, ratio: 2, ring: .14, bend: 13 }),
    rubber: patch('velvet', 'hollow', .007, .43, .073, .84, { mix: .84, ring: .136, bend: 36, cutoff: 13, floor: 2.3, resonance: 3.7 }),
    slap: patch('felt', 'wire', .004, .49, .068, .94, { mix: .75, ratio: 2, ring: .06, bend: 58, cutoff: 18, floor: 2.8 }),
    bassPulse: patch('hollow', 'pulse', .006, .84, .078, .94, { mix: .64, ring: .23, cutoff: 10, floor: 3.4, resonance: 1 }),
    reese: patch('velvet', 'saw', .023, 1.63, .096, .80, { mix: .96, rise: .031, drift: 23, ring: 2, cutoff: 17, floor: 5.8 }),
    growl: patch('silk', 'growl', .013, 1.62, .09, .9, { mix: .77, rise: .07, drift: -15, ring: .64, cutoff: 14, floor: 6.5, resonance: 2.8 }),
    acid: patch('saw', 'pulse', .005, .3, .078, .98, { mix: .41, ring: .16, cutoff: 25, floor: 3.6, resonance: 6.2 }),
    squelch: patch('pulse', 'bite', .004, .23, .075, 1.07, { mix: .56, ring: .12, cutoff: 32, floor: 2.85, resonance: 7.7 })
  };
  // Reserve a different sound for the answer and keep accompaniment out
  // of the lead's timbre. Also used by the hardware table generator.
  const families = [
    ['tine', 'bell', 'mallet', 'crystal', 'marimba'], ['harp', 'steel', 'keys'], ['organ', 'reed', 'pulse'],
    ['saw', 'brass', 'stack', 'pluck'], ['flute', 'velvet', 'vowel'], ['pad', 'choir', 'shimmer', 'shimmerPad']
  ];
  const family = Object.fromEntries(families.flatMap((group, id) => group.map(name => [name, id])));
  function contrast(pool, ...avoid) {
    const different = pool.filter(name => avoid.every(other => family[name] !== family[other]));
    return different.length ? different : pool.filter(name => !avoid.includes(name));
  }
  return { spectra, bank, family, contrast };
})();

// Keep the fundamental stable. Vary the balance of even and odd partials,
// the tilt of the upper spectrum and the contribution of the song's waveform.
function makeInstrument(name, source, edge, random, wave, bass = false) {
  const patch = voices.bank[name];
  const tint = random(), tilt = random() * 0.60 - 0.30, parity = random() * 0.56 - 0.28;
  const size = 0.70 + random() * 0.68, motion = random();
  function shape(key, input, blend) {
    const table = voices.spectra[key];
    return wave(Array.from({ length: Math.max(input.length, table.length) }, (_, h) => {
      const harmonic = (table[h] ?? 0) * (h + 1) ** tilt * (h % 2 ? 1 + parity : 1);
      return harmonic + (input[h] ?? 0) * blend * (h === 0 ? 0.25 : 1);
    }));
  }
  return { ...patch, name, bass, tint,
    body: shape(patch.body, source, (bass ? .18 : .32) * tint),
    color: shape(patch.color, edge, .12 + .37 * (1 - tint)),
    mix: patch.mix * (.67 + .64 * motion), drift: patch.drift * (.56 + tint * .87),
    cutoff: patch.cutoff * (1 + tilt), attack: patch.attack * size, decay: patch.decay * size,
    ring: patch.ring * (.75 + .57 * motion), vibrato: patch.vibrato * (.5 + tint) };
}
