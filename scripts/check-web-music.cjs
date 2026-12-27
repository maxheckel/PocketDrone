// Run with node scripts/check-web-music.cjs. No sound device or npm packages needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = vm.createContext({});
for (const file of ['signal-city', 'synth', 'style-drums', 'web-score', 'instruments', 'performance']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public', file + '.js'), 'utf8'), app);
}
const { webComposer, webScore, names, scaleOptions, timeSignatures, musicStyles, minBpm, maxBpm } =
  vm.runInContext('({ webComposer, webScore, names, scaleOptions, timeSignatures, musicStyles, minBpm, maxBpm })', app);

// Check every reachable combination before creating any audio nodes.
const { voices, makeInstrument, harmonics } = vm.runInContext('({ voices, makeInstrument, harmonics })', app);
const usedVoices = new Set();
for (const profile of musicStyles) {
  assert(profile.bass.length >= 2);
  for (const lead of profile.lead) {
    const answers = voices.contrast(profile.answer, lead);
    assert(answers.length > 0);
    for (const answer of answers) {
      assert.notEqual(voices.family[lead], voices.family[answer]);
      const keys = voices.contrast(profile.chords, lead, answer);
      assert(keys.length && !keys.includes(lead) && !keys.includes(answer));
      for (const voice of [lead, answer, ...profile.bass, ...keys]) usedVoices.add(voice);
    }
  }
}
assert.deepEqual([...usedVoices].sort(), Object.keys(voices.bank).sort());
for (const name of usedVoices) {
  const generate = seed => makeInstrument(name, harmonics.string, harmonics.reed,
    app.cityRandom(seed), partials => partials);
  const a = generate(418);
  assert.deepEqual(a, generate(418));
  assert.notDeepEqual(a.body, generate(902).body);
  for (const spectrum of [a.color, a.body]) {
    assert(spectrum.every(Number.isFinite) && spectrum.some(x => Math.abs(x) > 0.1));
  }
}
console.log(usedVoices.size + ' distinct instrument definitions reachable, seeded and repeatable.');

// Style indices are part of the share URL. Keep the original House slot and
// its seeded 4/4 score, including the next roll used by the rest of the player.
assert.deepEqual(Array.from(musicStyles, style => style.id),
  ['deep', 'garage', 'techno', 'breaks', 'down', 'trance', 'synthwave', 'house', 'dnb', 'acid']);
const houseRandom = app.cityRandom(41);
const house = webComposer.randomScene(null, 0, 'mixed', houseRandom,
  { style: 7, key: 0, scale: 3, bpm: 126, meter: 1 }).song;
const notes = part => Array.from(part, note => note?.midi ?? '-').join(' ');
assert.equal(notes(house.motifs[0].lead), '- 70 67 68 - - 70 - - - 67 - 70 - - - - 70 74 77 - - 74 - - - 70 - 72 - - -');
assert.equal(notes(house.motifs[0].bass), '36 36 - 36 - 36 - 36 31 31 - 31 - 38 - 32 34 34 - 34 - 34 - 41 38 38 - 38 - 41 - 38');
const hits = part => part.map(on => on ? 'x' : '-').join('');
assert.deepEqual(Array.from(house.groove.drums, bar => [bar.kicks, bar.snares, bar.hats, bar.accents].map(hits).join(' ')), [
  'x-x-x-x- -------- -x-x-x-x --x---x-',
  'x-x-x-x- -------- xx-x-x-x --x---x-',
  'x-x-x-x- -------- -x-x-x-x --x---x-',
  'x-x-x-x- -------- -x-xxx-x --x---x-'
]);
assert.equal(houseRandom(), 0.05207289825193584);

const fourOnTheFloor = new Set(['deep', 'techno', 'trance', 'house', 'acid']);
const flourishes = new Set(), syncopations = new Set();
const hooks = new Set(), feels = new Set(), transpositions = new Set();
const tempos = new Set(), scales = new Set(), meters = new Set(), keys = new Set();
const opening = (motif, n) => motif.lead.slice(0, n).flatMap((note, pos) => [[pos, note.midi]]);
function check(scene, random) {
  const { song, bpm, stepsPerBar: n, scale, tonic } = scene;
  const { motifs, groove } = song;
  assert.equal(groove.id, musicStyles[scene.style].id);
  const inScale = midi => scale.notes.includes(((midi - tonic) % 12 + 12) % 12);
  assert(Number.isInteger(bpm) && bpm >= minBpm && bpm <= maxBpm);
  assert(motifs.length >= 3 && motifs.length <= 5);
  const hook = opening(motifs[0], n);
  assert(hook.length >= 3);
  assert.deepEqual(hook.slice(0, 2), opening(motifs[1], n).slice(0, 2));
  hooks.add(JSON.stringify(hook.map(([pos, pitch]) => [pos, pitch - hook[0][1]])));
  feels.add(groove.feel);
  for (const bar of groove.drums) {
    assert(bar.kicks[0], groove.id);
    if (fourOnTheFloor.has(groove.id)) {
      assert(bar.kicks.every((kick, i) => kick === scene.meter.pulses.includes(i)), groove.id);
    }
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
  const plan = webScore.flourishes(scene), replay = webScore.flourishes(scene);
  let clock = 0, previous, lastBar = -Infinity;
  for (let pass = 0; pass < 5; pass++) {
    const { sections } = song;
    assert.equal(new Set(sections.map(s => s.motif)).size, motifs.length);
    assert.equal(sections.at(-1).motif, motifs[0]);
    if (!pass) assert(sections.some(s => !s.energy));
    else assert(sections.some(s => s.lead !== s.motif.lead));
    for (const [index, section] of sections.entries()) {
      for (let bar = 0; bar < 4; ++bar, ++clock) {
        song.clock = clock * n;
        const singing = clock % 13 === 6;
        const fill = plan(section, bar, singing);
        assert.deepEqual(replay(section, bar, singing), fill);
        if (!fill) continue;
        const { kind, cut, notes, late } = fill;
        assert(!singing && section.energy && !section.finale);
        assert(!(section.bassLead && bar % 2 === 0) && !(section.sparse && bar < 2));
        assert(clock >= 2 && clock - lastBar >= (groove.chill ? 5 : 3));
        assert.notEqual(kind, previous);
        previous = kind;
        lastBar = clock;
        flourishes.add(kind);
        if (late !== -1) {
          assert(!groove.chill && bpm <= 160 && notes[late] && [n - 3, n - 2].includes(late));
          syncopations.add(kind);
        }
        const pitches = notes.filter(Boolean);
        assert(pitches.length && pitches.every(inScale));
        if (kind === 'walk') {
          assert(bar < 3 && pitches.every(p => p >= 30 && p <= 51));
          const root = section.bass[(bar + 1) * n].midi;
          const approach = [...pitches, root];
          for (let i = 1; i < approach.length; ++i) {
            const diff = approach[i] - approach[i - 1];
            assert(diff * (root - pitches[0]) > 0);
            for (let j = 1; j < Math.abs(diff); ++j) assert(!inScale(approach[i] - Math.sign(diff) * j));
          }
        } else {
          assert(pitches.every(p => section.motif.voicings[bar].some(tone => (p - tone) % 12 === 0)));
        }
        if (kind === 'break') {
          assert(!groove.chill && cut === scene.meter.pulses.at(-1) && pitches.length === 1 && notes[n - 1]);
        } else if (kind === 'duet') {
          assert(pitches.length <= 2);
          notes.forEach((tone, i) => {
            const lead = section.lead[bar * n + i].midi + section.transpose;
            assert([3, 4, 5, 7, 8, 9].includes(Math.abs(lead - tone)));
          });
        } else {
          assert(cut === n - 3 && notes[cut] && notes[n - 1]);
          assert(pitches.length === 2 || (!groove.chill && pitches.length === 3));
        }
      }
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
  song.clock += n * 12;
  assert.equal(plan(ending.at(-1), 1, false), undefined);
  song.clock = 0;
}

let count = 0;
for (const key of names.keys()) {
  for (const scale of scaleOptions.keys()) {
    for (const meter of timeSignatures.keys()) {
      const bpm = minBpm + count % (maxBpm - minBpm + 1);
      // Every style must handle every scale/meter combination at a manual tempo.
      const style = key % musicStyles.length;
      const fixed = { key, scale, meter, bpm, style };
      const seed = Math.imul(0x9e3779b1, ++count);
      const compose = () => webComposer.randomScene(null, 0, 'mixed', app.cityRandom(seed), fixed);
      const scene = compose();
      assert.equal(scene.tonic, 36 + key);
      assert.equal(scene.scale, scaleOptions[scale]);
      assert.equal(scene.meter, timeSignatures[meter]);
      assert.equal(scene.bpm, bpm);
      assert.equal(scene.style, style);
      assert.deepEqual(compose(), scene);
      check(scene, app.cityRandom(~seed));
    }
  }
}
let previous;
const styles = new Set();
let relaxed = 0;
const rng = app.cityRandom(294819);
for (let i = 0; i < 500; i++) {
  const seed = rng() * 2 ** 32;
  const defaults = webComposer.randomSongSettings(previous, app.cityRandom(seed));
  const scene = webComposer.randomScene(previous, 0, 'mixed', app.cityRandom(seed));
  assert.equal(scene.bpm, defaults.bpm);
  assert.equal(scene.tonic, 36 + defaults.key);
  assert.equal(scene.scale, scaleOptions[defaults.scale]);
  assert.equal(scene.meter, timeSignatures[defaults.meter]);
  assert.equal(scene.style, defaults.style);
  assert.notEqual(scene.style, previous?.style);
  const { tempo: [lo, hi], id } = musicStyles[scene.style];
  assert(scene.bpm >= lo && scene.bpm <= hi && lo >= 60 && hi <= 180, id);
  styles.add(scene.style);
  const { chill, middle } = scene.song.groove;
  relaxed += Number(chill);
  assert.equal(middle, scene.meter.pulses[Math.floor(scene.meter.pulses.length / 2)]);
  assert.notEqual(scene.lead.style, previous?.lead.style);
  assert.notEqual(scene.bass.style, previous?.bass.style);
  tempos.add(scene.bpm);
  scales.add(scene.scale);
  meters.add(scene.meter);
  keys.add(scene.tonic);
  check(scene, app.cityRandom(~seed));
  previous = scene;
}
assert.equal(styles.size, musicStyles.length);
assert.deepEqual(flourishes, new Set(['duet', 'break', 'answer', 'cascade', 'walk']));
assert.deepEqual(syncopations, new Set(['answer', 'cascade', 'walk']));
assert(relaxed > 80 && relaxed < 230, 'Relaxed performances should be a minority');
console.log(relaxed, 'of 500 automatic tracks use the relaxed arrangement.');
// Isolate style from tempo and key. A new ensemble must change the actual
// score, and one ensemble should still be capable of many different tunes.
const patterns = new Set(), lines = new Set();
for (const style of musicStyles.keys()) {
  const fixed = { style, key: 0, meter: 1, scale: 3, bpm: 110 };
  const hooks = new Set();
  for (let seed = 0; seed < 20; ++seed) {
    const { song } = webComposer.randomScene(null, 0, 'mixed', app.cityRandom(seed), fixed);
    const line = part => JSON.stringify(song.motifs[0][part].map(note => note?.midi));
    // Under identical settings the pulsing synthwave bass should stay much
    // busier than the sustained sub notes underneath a drum & bass break.
    const bassNotes = song.motifs[0].bass.filter(Boolean).length;
    if (song.groove.id === 'synthwave') assert(bassNotes >= 24);
    if (song.groove.id === 'dnb') assert(bassNotes <= 12);
    hooks.add(line('lead'));
    if (!seed) {
      patterns.add(JSON.stringify(song.groove.drums));
      lines.add(line('bass'));
    }
  }
  assert(hooks.size >= 18);
}
assert.equal(patterns.size, musicStyles.length);
assert(lines.size >= 8);
assert.equal(keys.size, names.length);
assert.equal(scales.size, scaleOptions.length);
assert.equal(meters.size, timeSignatures.length);
assert(tempos.size > 80 && Math.max(...tempos) >= 175 && Math.min(...tempos) < 65);
assert.equal(feels.size, 4);
assert.equal(transpositions.size, 3);
assert(hooks.size > 1000);
console.log(styles.size, 'styles,', count, 'editor combinations and 500 random songs × 5 passes,', hooks.size,
  'distinct opening rhythms and contours, all keys, scales, meters, feels and octave shifts.');
