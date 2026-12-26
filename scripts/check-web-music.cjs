// Run with node scripts/check-web-music.cjs. No sound device or npm packages needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = vm.createContext({});
for (const file of ['signal-city', 'synth', 'web-score', 'performance']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public', file + '.js'), 'utf8'), app);
}
const { webComposer, webScore, names, scaleOptions, timeSignatures, minBpm, maxBpm } =
  vm.runInContext('({ webComposer, webScore, names, scaleOptions, timeSignatures, minBpm, maxBpm })', app);

const hooks = new Set(), feels = new Set(), transpositions = new Set();
const tempos = new Set(), scales = new Set(), meters = new Set(), keys = new Set();
const opening = (motif, n) => motif.lead.slice(0, n).flatMap((note, pos) => [[pos, note.midi]]);
function check(scene, random) {
  const { song, bpm, stepsPerBar: n, scale, tonic } = scene;
  const { motifs, groove } = song;
  const inScale = midi => scale.notes.includes(((midi - tonic) % 12 + 12) % 12);
  assert(Number.isInteger(bpm) && bpm >= minBpm && bpm <= maxBpm);
  assert(motifs.length >= 3 && motifs.length <= 5);
  const hook = opening(motifs[0], n);
  assert(hook.length >= 3);
  assert.deepEqual(hook.slice(0, 2), opening(motifs[1], n).slice(0, 2));
  hooks.add(JSON.stringify(hook.map(([pos, pitch]) => [pos, pitch - hook[0][1]])));
  feels.add(groove.feel);
  for (const bar of groove.drums) {
    assert(bar.kicks[0]);
    assert(!bar.snares.some((hit, i) => hit && bar.kicks[i]));
    for (const part of Object.values(bar)) assert.equal(part.length, n);
  }
  for (const motif of motifs) {
    const { bass, lead, chords, voicings, length } = motif;
    assert.equal(length, webComposer.phraseBars * n);
    assert.equal(voicings.length * n, length);
    assert.equal(chords.length * n, length);
    for (const [bar, upper] of chords.entries()) {
      const base = bass[bar * n];
      assert(base);
      const chord = [base.degree, ...upper].map(d => scale.notes[d]);
      const stable = midi => chord.includes(((midi - tonic) % 12 + 12) % 12);
      assert.equal(voicings[bar].length, 3);
      assert(voicings[bar].every(stable));
      const phrase = lead.slice(bar * n, (bar + 1) * n).filter(Boolean);
      assert(stable(phrase[0].midi));
      if (bar % 2) assert(stable(phrase.at(-1).midi));
    }
    for (const part of [lead, bass]) {
      part.forEach(({ midi, degree, spacing }, step) => {
        assert(Number.isInteger(midi) && inScale(midi));
        assert.equal(scale.notes[degree], ((midi - tonic) % 12 + 12) % 12);
        assert(spacing > 0 && spacing <= n - step % n);
        assert(part === bass ? midi >= 30 && midi <= 51 : midi >= 50 && midi <= 84);
      });
    }
  }
  const original = JSON.stringify(motifs.map(m => [m.lead, m.bass]));
  for (let pass = 0; pass < 5; pass++) {
    const { sections } = song;
    assert.equal(new Set(sections.map(s => s.motif)).size, motifs.length);
    assert.equal(sections.at(-1).motif, motifs[0]);
    if (!pass) assert(sections.some(s => !s.energy));
    else assert(sections.some(s => s.lead !== s.motif.lead));
    for (const [index, section] of sections.entries()) {
      transpositions.add(section.transpose);
      section.lead.forEach(({ midi, spacing }, step) => {
        const pitch = midi + section.transpose;
        assert(inScale(pitch) && pitch >= 50 && pitch <= 84);
        const chord = section.motif.voicings[Math.floor(step / n)];
        if (spacing > 1) assert(!chord.some(tone => Math.abs(pitch - tone) === 1));
      });
      section.bass.forEach(({ midi, degree, spacing }, step) => {
        assert(inScale(midi) && midi >= 30 && midi <= 51);
        assert.equal(scale.notes[degree], ((midi - tonic) % 12 + 12) % 12);
        assert(spacing > 0 && spacing <= n - step % n);
        if (step % n === 0) assert.equal(midi, section.motif.bass[step].midi);
        if (step + spacing < n * 4) assert(section.bass[step + spacing]);
      });
      song.section = index;
      song.step = section.motif.length - 1;
      for (const hz of webScore.sing(scene, [0, 0.5, 1, 2, 3, 5])) {
        const midi = Math.round(69 + 12 * Math.log2(hz / 440));
        assert(inScale(midi) && midi >= 40 && midi <= 64);
      }
    }
    song.section = song.step = 0;
    song.sections = webScore.arrange(motifs, song.octave, scale, groove, random);
    assert.equal(original, JSON.stringify(motifs.map(m => [m.lead, m.bass])));
    if (!pass) assert(song.sections[0].bassLead);
  }
  const ending = webScore.arrange(motifs, song.octave, scale, groove, random, 2);
  assert.equal(ending.length, 2);
  assert.equal(ending.at(-1).motif, motifs[0]);
  assert.equal(ending.at(-1).lead, motifs[0].lead);
  assert(ending.at(-1).finale);
}

let count = 0;
for (const key of names.keys()) {
  for (const scale of scaleOptions.keys()) {
    for (const meter of timeSignatures.keys()) {
      const bpm = minBpm + count % (maxBpm - minBpm + 1);
      const fixed = { key, scale, meter, bpm };
      const seed = Math.imul(0x9e3779b1, ++count);
      const compose = () => webComposer.randomScene(null, 0, 'mixed', app.cityRandom(seed), fixed);
      const scene = compose();
      assert.equal(scene.tonic, 36 + key);
      assert.equal(scene.scale, scaleOptions[scale]);
      assert.equal(scene.meter, timeSignatures[meter]);
      assert.equal(scene.bpm, bpm);
      assert.deepEqual(compose(), scene);
      check(scene, app.cityRandom(~seed));
    }
  }
}
let previous;
const rng = app.cityRandom(294819);
for (let i = 0; i < 500; i++) {
  const seed = rng() * 2 ** 32;
  const defaults = webComposer.randomSongSettings(previous, app.cityRandom(seed));
  const scene = webComposer.randomScene(previous, 0, 'mixed', app.cityRandom(seed));
  assert.equal(scene.bpm, defaults.bpm);
  assert.equal(scene.tonic, 36 + defaults.key);
  assert.equal(scene.scale, scaleOptions[defaults.scale]);
  assert.equal(scene.meter, timeSignatures[defaults.meter]);
  assert.notEqual(scene.lead.style, previous?.lead.style);
  assert.notEqual(scene.bass.style, previous?.bass.style);
  tempos.add(scene.bpm);
  scales.add(scene.scale);
  meters.add(scene.meter);
  keys.add(scene.tonic);
  check(scene, app.cityRandom(~seed));
  previous = scene;
}
assert.equal(keys.size, names.length);
assert.equal(scales.size, scaleOptions.length);
assert.equal(meters.size, timeSignatures.length);
assert(tempos.size > 80 && Math.max(...tempos) > 200 && Math.min(...tempos) < 64);
assert.equal(feels.size, 4);
assert.equal(transpositions.size, 3);
assert(hooks.size > 1000);
console.log(count, 'editor combinations and 500 random songs × 5 passes,', hooks.size,
  'distinct opening rhythms and contours, all keys, scales, meters, feels and octave shifts.');
