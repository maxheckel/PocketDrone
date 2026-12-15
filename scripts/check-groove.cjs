// Run with node scripts/check-groove.cjs. Exercise the browser/Pi composer without audio hardware.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const synth = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/synth.js'), 'utf8'), synth);
vm.runInContext('let seed = 41; Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32)', synth);

const meters = new Set(), scales = new Set(), keys = new Set(), patterns = new Set();
const families = vm.runInContext('family', synth);
const spectra = new Set(), combinations = new Set();
const hooks = new Set(), tempos = new Set(), registers = new Set(), counts = new Set();
const styles = new Set(), bassRegisters = new Set(), spans = new Set();
const singerWaves = new Set(), vocalOctaves = new Set();

// Measure the written riff without depending on key, instrument or tempo.
function attacks(bar) {
  return bar.flatMap((note, step) => note ? [[step, note.degree]] : []);
}

function checkHook(motif, n, scale) {
  const { lead, bass, length, chords } = motif;
  assert.equal(length, n * chords.length);
  assert(chords.length >= 2 && chords.length <= 4);
  const roots = chords.map((_, i) => bass[i * n].degree);
  assert.equal(new Set(roots).size, 2);
  const call = attacks(lead.slice(0, n));
  const reply = attacks(lead.slice(-n));
  assert(call.length === 3 || call.length === 4);
  assert(call[0][0] <= 1);
  assert.notEqual(call[0][1], call[1][1]);
  assert.deepEqual(reply.slice(0, 2), call.slice(0, 2));
  assert([roots[0], ...chords[0]].includes(call[0][1]));
  assert([roots.at(-1), ...chords.at(-1)].includes(reply.at(-1)[1]));
  assert([n - 3, n - 2].includes(reply.at(-1)[0]));
  lead.forEach(({ degree, spacing }, step) => {
    assert(Number.isFinite(scale.notes[degree]));
    assert(spacing > 0 && step % n + spacing < n);
  });
  return call;
}
let scene;
for (let i = 0; i < 500; i++) {
  const previous = scene;
  scene = synth.randomScene(scene, 0);
  const { meter, stepsPerBar: n, scale, song } = scene;
  const { groove, motifs, octave } = song;
  const { lead, bass, drone, generated } = scene;
  assert.notEqual(octave, previous?.song.octave);
  assert.notEqual(lead.style, previous?.lead.style);
  assert.notEqual(bass.style, previous?.bass.style);
  assert.notEqual(lead.style, bass.style);
  styles.add([lead.style, bass.style].join(','));
  bassRegisters.add(bass.rootNote - scene.tonic);
  for (const voice of [lead, bass]) {
    assert(voice.attack > 0 && voice.sweep > 0 && voice.peak > 0);
    assert(voice.sustain > 0 && voice.sustain < 1 && voice.gate > 0 && voice.gate <= 1);
  }
  const bodies = [lead.shape, motifs[1].shape, bass.shape, drone[0].shape];
  assert.equal(new Set(bodies.map(name => families[name])).size, 4);
  assert(!bodies.slice(0, 2).includes(lead.edge));
  assert.notEqual(bass.edge, bass.shape);
  combinations.add(Object.keys(generated).filter(k => generated[k]).join(','));
  for (const partials of Object.values(generated).flat().filter(Boolean)) {
    assert.equal(partials.length, 8);
    assert(partials[0] > 0 && partials.every(Number.isFinite));
    const fingerprint = partials.join(',');
    assert(!spectra.has(fingerprint));
    spectra.add(fingerprint);
  }
  const visits = new Map(motifs.map(motif => [motif, 0]));
  meters.add(meter);
  scales.add(scale);
  keys.add(scene.tonic);
  patterns.add(JSON.stringify([groove.bass, groove.chops, groove.bellCycle]));
  assert(motifs.length >= 3 && motifs.length <= 5);
  assert(n % groove.bellCycle !== 0);
  assert.notEqual(groove.drums[0].kicks[groove.tail], groove.drums[1].kicks[groove.tail]);
  assert(Object.keys(groove.bass).map(Number).some(step =>
    !meter.pulses.includes(step) && groove.drums.every(bar => bar.kicks[step] && !bar.snares[step])));

  tempos.add(scene.bpm);
  registers.add(octave);
  counts.add(motifs.length);
  assert(scene.bpm >= 48 && scene.bpm <= 240);
  assert(scene.bass.rootNote <= scene.tonic + 12 * (octave - 1));
  const calls = motifs.map(motif => checkHook(motif, n, scale));
  for (const motif of motifs) {
    const step = motif.lateStep;
    if (step < 0) continue;
    assert(step > 0 && step < n - 1 && motif.lead[step]);
    assert(groove.bass[step] !== undefined || groove.drums[0].snares[step]);
    if (scene.bpm >= 144) {
      assert(motif.lead[step].spacing > 1);
      const ending = motif.lead[motif.length - n + step];
      assert(!ending || ending.spacing > 1);
    }
  }
  hooks.add(JSON.stringify([calls[0], motifs[0].lateStep]));
  assert.deepEqual(calls[0].map(([step]) => step), calls[1].map(([step]) => step));

  // The singer has a song-long timbre, independent of the lead's waveform mode.
  const singer = scene.singer;
  assert(Object.values(singer).every(value => value >= 0 && value <= 1));
  const voice = synth.singerPartials(singer);
  assert.equal(voice[0], 1);
  assert(voice.every(value => Number.isFinite(value) && value > 0 && value <= 1));
  singerWaves.add(voice.join(','));

  // Check both a sung opening and a later fragment of the same riff.
  for (const roll of [0, 0.93]) {
    for (let count = 1; count <= 6; count++) {
      const pitches = synth.lyricPitches(scene, count, () => roll);
      const intervals = pitches.map(hz => Math.round(69 + 12 * Math.log2(hz / 440)) - scene.tonic);
      assert.equal(intervals.length, count);
      assert(intervals.every(note => scale.notes.includes(note % 12)));
      assert(intervals.every(note => scene.tonic + note >= 40 && scene.tonic + note <= 64));
      assert.equal(new Set(intervals.map(note => Math.floor(note / 12))).size, 1);
      vocalOctaves.add(Math.floor(intervals[0] / 12));
      if (!roll) assert.equal(intervals[0] % 12, scale.notes[calls[0][0][1]]);
    }
  }

  let sections = song.sections;
  for (let pass = 0; pass < 5; pass++) {
    if (pass) sections = synth.arrangeMotifs(motifs, octave, scale, groove);
    assert.equal(new Set(sections.map(s => s.motif)).size, motifs.length);
    assert.equal(sections[0].energy, 1);
    const breakdown = sections.findIndex(s => s.energy === 0);
    assert.equal(sections[0].octave, octave);
    assert.equal(sections.at(-1).octave, octave);
    assert.equal(sections[0].bassShift, 0);
    assert.equal(sections.at(-1).bassShift, 0);
    const reach = Math.abs(sections[breakdown].octave - octave);
    assert(reach === 1 || reach === 2);
    spans.add([reach, sections.some(s => s.bassShift !== 0)].join(','));
    assert.equal(sections[breakdown].motif, motifs[0]);
    assert.equal(sections[breakdown - 1].energy, 3);
    assert(sections[breakdown - 1].trade);
    assert.equal(Math.abs(sections[breakdown].answerShift) === 1, pass % 2 === 0);
    assert.equal(sections.at(-1).energy, 3);
    assert.equal(sections.at(-1).motif, motifs[0]);

    for (const [index, section] of sections.entries()) {
      const { motif, bassTurn } = section;
      const next = sections[(index + 1) % sections.length].motif;
      assert.equal(section.fillDegree, next.lead.find(Boolean).degree);
      assert(Number.isFinite(scale.notes[bassTurn]));
      const chord = [motif.bass.at(-n).degree, ...motif.chords.at(-1)];
      if (!chord.includes(bassTurn)) {
        assert.equal(groove.tail, n - 1);
        assert(section.energy < 3);
        assert.equal(Math.abs(bassTurn - next.bass[0].degree), 1);
      }
      assert(Number.isInteger(section.octave) && section.octave >= 0 && section.octave <= 3);
      const root = bass.rootNote + 12 * section.bassShift;
      assert(root === scene.tonic - 12 || root === scene.tonic);
      assert(root < lead.rootNote + 12 * section.octave);
      if (index) assert(Math.abs(section.octave - sections[index - 1].octave) <= 1);
      const count = visits.get(motif);
      assert.equal(Math.abs(section.answerShift), [0, 1, 2, 1][count % 4]);
      visits.set(motif, count + 1);
      assert(!motif.lead[motif.replyStep]);
      for (let step = 0; step < motif.length; step++) {
        assert.equal(Boolean(motif.bass[step]), groove.bass[step % n] !== undefined);
        if (!motif.lead[step]) continue;
        const degree = synth.leadDegree(section, step, scale.notes.length);
        assert(Number.isFinite(scale.notes[degree]));
        if (step < motif.replyStep || step >= motif.length - 3 || count % 4 === 0) {
          assert.equal(degree, motif.lead[step].degree);
        }
      }
    }
  }
}
assert.deepEqual([meters.size, scales.size, keys.size], [5, 17, 12]);
assert(patterns.size > 450);
assert(hooks.size > 400);
assert(tempos.size > 150);
assert.deepEqual([...registers].sort(), [0, 1, 2, 3]);
assert.deepEqual([...bassRegisters].sort(), [-12, 0]);
assert.equal(styles.size, 12);
assert.equal(singerWaves.size, 500);
assert.deepEqual([...vocalOctaves].sort(), [0, 1]);
const lowLead = synth.randomSinger(() => 0.5, 48, 0);
const highLead = synth.randomSinger(() => 0.5, 240, 3);
assert(lowLead.register > highLead.register && lowLead.glide > highLead.glide && lowLead.rate < highLead.rate);
assert.equal(spans.size, 4);
assert.deepEqual([...counts].sort(), [3, 4, 5]);
assert.equal(combinations.size, 8);
assert(Object.values(synth.randomScene(scene, 0, 'presets').generated).every(part => part === null));
const custom = synth.randomScene(scene, 0, 'generated').generated;
assert.equal(custom.lead.length, 3);
assert.equal(custom.bass.length, 2);
assert.equal(custom.drone.length, 2);
assert(custom.bass.every(partials => partials[0] === 1));
console.log(`500 songs × 5 passes, ${patterns.size} distinct grooves and ${hooks.size} opening riffs across all meters, scales and keys.`);
