// Run with node scripts/check-groove.cjs. Exercise the browser/Pi composer without audio hardware.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const synth = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/synth.js'), 'utf8'), synth);
vm.runInContext('let seed = 41; Math.random = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32)', synth);

const meters = new Set(), scales = new Set(), keys = new Set(), patterns = new Set();
let scene;
for (let i = 0; i < 500; i++) {
  scene = synth.randomScene(scene, 0);
  const { meter, stepsPerBar: n, scale, song } = scene;
  const { groove, motifs, octave } = song;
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

  let sections = song.sections;
  for (let pass = 0; pass < 5; pass++) {
    if (pass) sections = synth.arrangeMotifs(motifs, octave, scale.notes.length, groove);
    assert.equal(new Set(sections.map(s => s.motif)).size, motifs.length);
    assert.equal(sections[0].energy, 1);
    const breakdown = sections.findIndex(s => s.energy === 0);
    assert.equal(sections[breakdown].motif, motifs[0]);
    assert.equal(sections[breakdown - 1].energy, 3);
    assert.equal(sections.at(-1).energy, 3);
    assert.equal(sections.at(-1).motif, motifs[0]);

    for (const section of sections) {
      const { motif } = section;
      const count = visits.get(motif);
      assert.equal(Math.abs(section.answerShift), [0, 1, 2, 1][count % 4]);
      visits.set(motif, count + 1);
      assert(!motif.lead[motif.replyStep]);
      for (let step = 0; step < motif.length; step++) {
        assert.equal(Boolean(motif.bass[step]), groove.bass[step % n] !== undefined);
        if (!motif.lead[step]) continue;
        const degree = synth.leadDegree(section, step, scale.notes.length);
        assert(Number.isFinite(scale.notes[degree]));
        if (step < motif.replyStep || step === motif.length - 4 || count % 4 === 0) {
          assert.equal(degree, motif.lead[step].degree);
        }
      }
    }
  }
}
assert.deepEqual([meters.size, scales.size, keys.size], [5, 17, 12]);
assert(patterns.size > 450);
console.log(`500 songs × 5 passes, ${patterns.size} distinct grooves across all meters, scales and keys.`);
