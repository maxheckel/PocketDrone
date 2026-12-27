// Run with node scripts/check-track-history.cjs. Advance the song clock without an audio device.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function openTab(hash = '', storage = new Map(), seed = 42, voiceMode = 'generated', autoplay = true, web = true) {
  let tick;
  const tracks = [];
  const location = { hash };
  const app = vm.createContext({
    location,
    history: { replaceState(state, title, url) { location.hash = url; } },
    sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    setTimeout(callback) { tick = callback; return 1; },
    clearTimeout() { tick = undefined; }
  });
  for (const name of ['signal-city', 'signal-weather', 'signal-landscapes', 'signal-horizons',
    'signal-terrain', 'signal-flock', 'synth', 'style-drums', 'web-score', 'instruments', 'performance', 'track-history', 'song-player']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../public', name + '.js'), 'utf8'), app);
  }
  vm.runInContext('Math.random = cityRandom(' + seed + ')', app);

  const composer = web ? vm.runInContext('webComposer', app) : undefined;
  app.createSynth = (audio, output, monitor, random = Math.random, makeBand) => ({
    startDrone(scene) { tracks.push({ scene, firstRoll: random() }); },
    schedule() {},
    finish: makeBand && ((scene, when, next) => {
      assert.equal(scene, tracks.at(-1).scene);
      assert.equal(next.nextBeatAt, when);
    }),
    fadeDrone() {}
  });
  const audio = {
    currentTime: 0,
    state: 'running',
    createGain: () => ({
      connect() {},
      gain: { cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} }
    })
  };
  const city = app.createSignalCity(0.64);
  const monitor = {
    setScene(scene, startsAt, manual, saved) {
      const track = tracks.at(-1);
      city.setScene(scene, city.settings, saved);
      track.landscape = { ...city.settings, waterSlot: saved?.waterSlot ?? seed % 36 };
      track.manual = manual;
      return track.landscape;
    }
  };
  const history = app.createTrackHistory();
  const player = app.createSongPlayer(audio, {}, monitor, voiceMode, history, composer);
  if (autoplay) player.setPlaying(true);

  function finishSong() {
    // Move to successive downbeats without running all the intervening notes.
    const { scene } = tracks.at(-1);
    const secondsPerBar = scene.stepsPerBar * 30 / scene.bpm;
    for (let bar = 1; bar * secondsPerBar <= 900; bar++) {
      scene.song.clock += scene.stepsPerBar;
      scene.nextBeatAt += secondsPerBar;
      audio.currentTime = scene.nextBeatAt - 0.1;
      tick();
      if (scene !== tracks.at(-1).scene) {
        assert(bar * secondsPerBar >= 300);
        if (web) assert.equal(bar % composer.phraseBars, 0);
        return bar;
      }
    }
    assert.fail('Song failed to advance automatically');
  }

  return { app, location, player, tracks, history, audio, finishSong, get tick() { return tick; } };
}

// Compare the full score, including custom waveforms, independently of the tab's audio clock.
function snapshot({ scene, firstRoll, landscape }) {
  const { nextBeatAt, nextWordAt, ...score } = scene;
  return JSON.stringify({ score, delay: (nextWordAt - nextBeatAt).toFixed(6), firstRoll, landscape });
}

// A v1 link carries no articulation exclusions. Its seeds still load in the current composer.
const earlier = openTab('#song=1.m1.8910febb.77446852.7251d13.86ff9f81.07310012');
assert.equal(earlier.history.fromURL().scoreSeed, 0x8910febb);
assert.equal(earlier.tracks[0].landscape.seed >>> 0, 0x86ff9f81);
earlier.player.randomize();
assert.match(earlier.location.hash, /^#song=2\./);

// The original v2 links contain nine exclusions, without the previous style.
const oldV2 = '#song=2.m1.8910febb.77446852.7251d1003.86ff9f81.07310012';
const styles = openTab(oldV2);
const originalStyle = snapshot(styles.tracks[0]);
assert.equal(styles.location.hash, oldV2);
assert.equal(styles.history.fromURL().previous.style, undefined);
const { scaleOptions: styleScales, timeSignatures: styleMeters } =
  vm.runInContext('({ scaleOptions, timeSignatures })', styles.app);
function checkStylePreview(fixed) {
  const expected = { ...styles.player.previewSettings(fixed), ...fixed };
  styles.player.applySettings(fixed);
  const current = styles.tracks.at(-1);
  assert.equal(current.scene.style, expected.style);
  assert.equal(current.scene.bpm, expected.bpm);
  assert.equal(current.scene.tonic, 36 + expected.key);
  assert.equal(current.scene.scale, styleScales[expected.scale]);
  assert.equal(current.scene.meter, styleMeters[expected.meter]);
  assert.deepEqual({ ...styles.history.fromURL().fixed }, fixed);
  assert.equal(snapshot(openTab(styles.location.hash).tracks[0]), snapshot(current));
}
// Zero is Deep house, even on its own. Switching to Drum & bass should change the
// auto fields without moving the pinned key or the original random seed.
checkStylePreview({ style: 0 });
assert.equal(styles.location.hash, oldV2 + '.----0');
const deep = styles.tracks.at(-1).scene;
assert.equal(deep.song.groove.id, 'deep');
const dnb = { style: 8, key: 11 };
const preview = styles.player.previewSettings(dnb);
assert.notEqual(preview.bpm, deep.bpm);
assert.equal(styles.tracks.at(-1).scene, deep);
checkStylePreview(dnb);
assert.equal(styles.tracks.at(-1).scene.song.groove.id, 'dnb');
checkStylePreview({});
assert.equal(styles.location.hash, oldV2);
assert.equal(snapshot(styles.tracks.at(-1)), originalStyle);

// Pin an automatic change with a low lead, two previous articulations and a delayed vocal entrance.
const nativeTab = hash => openTab(hash, null, 1, 'mixed', true, false);
const fixture = nativeTab(oldV2);
const { scene, landscape, firstRoll } = fixture.tracks[0];
// The added vocalist must not move any of the existing musical or landscape choices.
const { singer, lengthRoll, ...originalScore } = scene;
const canonical = JSON.stringify({ scene: originalScore, landscape, firstRoll },
  (key, value) => typeof value === 'number' ? Number(value.toFixed(8)) : value);
assert.equal(createHash('sha256').update(canonical).digest('hex'),
  '5faa6bd28825f95fada525226ca8d2dd6d8c00742d3fc8847682b72e750275d7');
assert(singer && lengthRoll >= 0 && lengthRoll < 1);
assert.equal(snapshot(nativeTab(fixture.location.hash).tracks[0]), snapshot(fixture.tracks[0]));
assert.equal(fixture.finishSong(), 641);

const storage = new Map();
const tab = openTab('', storage);
const { app, location, player, tracks, history } = tab;
player.previous();
assert.equal(tracks.length, 1);
const original = snapshot(tracks[0]);
const first = tracks[0].scene;
const firstHash = location.hash;
assert.match(firstHash, /^#song=2\.g0\./);
const fresh = openTab(firstHash, null, 985, 'presets'); // Storage disabled, conflicting default.
assert.equal(snapshot(fresh.tracks[0]), original);
assert.equal(fresh.location.hash, firstHash);
first.song.motifs[0].returns += 20;
const delay = first.nextWordAt - first.nextBeatAt;
tab.audio.currentTime += 12;
tab.tick();
assert(Math.abs(first.nextWordAt - first.nextBeatAt - delay) < 1e-6);
assert.equal(tab.finishSong(), fresh.finishSong());
assert.equal(tracks.length, 2);
assert.equal(tracks[1].manual, false);
const secondHash = location.hash;
assert.match(secondHash, /^#song=2\.g1\./);
assert.notEqual(tracks[1].scene.style, first.style);
assert.equal(history.fromURL().previous.style, first.style);
assert.notEqual(tracks[1].scene.lead.style, first.lead.style);
assert.notEqual(tracks[1].scene.bass.style, first.bass.style);
assert.notDeepEqual(tracks[1].scene.singer, first.singer);
const second = snapshot(tracks[1]);
assert.equal(snapshot(openTab(secondHash, null, 991, 'mixed').tracks[0]), second);
assert.notEqual(secondHash, fresh.location.hash); // Each listener gets their own next song.

player.setPlaying(false);
player.randomize();
const thirdHash = location.hash;
assert.notEqual(thirdHash, secondHash);
const reloaded = openTab(thirdHash, storage);
assert.equal(snapshot(reloaded.tracks[0]), snapshot(tracks[2]));
reloaded.player.previous();
assert.equal(reloaded.location.hash, secondHash);
player.previous();
assert.equal(location.hash, secondHash);
assert.equal(snapshot(tracks.at(-1)), second);
player.previous();
assert.equal(location.hash, firstHash);
assert.equal(tab.tick, undefined);
assert.equal(tracks.length, 5);
const replay = tracks.at(-1);
assert.equal(snapshot(replay), original);
assert.equal(replay.scene.scale, first.scale);
assert.equal(replay.scene.meter, first.meter);
assert.equal(replay.scene.song.sections[0].motif, replay.scene.song.motifs[0]);
assert(replay.scene.nextBeatAt > tab.audio.currentTime);

location.hash = secondHash;
player.openLink();
player.openLink();
assert.equal(snapshot(tracks.at(-1)), second);
assert.equal(tab.tick, undefined);
location.hash = '#song=bad';
player.openLink();
assert.equal(location.hash, secondHash);
player.setPlaying(true);
assert.equal(tracks.length, 6);

const recipe = history.fromURL();
for (let i = 0; i < 25; i++) history.remember({ ...recipe, performanceSeed: i });
const restored = app.createTrackHistory();
for (let i = 23; i >= 4; i--) assert.equal(restored.previous().performanceSeed, i);
assert.equal(restored.previous(), undefined);

const code = secondHash.slice('#song='.length);
assert.equal(app.encodeSong(app.decodeSong(code)), code);
for (const bad of [null, '', code.slice(1), '3' + code.slice(1), code + 'x', code.slice(0, -8) + 'zzzzzzzz',
  ...['zzzzzzz00', '0000001', '000000114', '000000401', '000000100z'].map(avoid =>
    code.replace(/\.[0-9a-z]{10}\./, '.' + avoid + '.')), '0'.repeat(5000)]) {
  assert.equal(app.decodeSong(bad), undefined);
}
assert.match(openTab('#song=malformed').location.hash, /^#song=2\./);

// A listener can choose a tempo before the first Play gesture. The other
// settings, instrument mode and landscape must still match the link.
const editor = openTab(firstHash, null, 93, 'presets', false);
const { defaults } = editor.player.settings;
assert.equal(defaults.bpm, first.bpm);
const bpm = first.bpm === 240 ? 48 : 240;
editor.player.applySettings({ bpm });
assert.equal(editor.tracks.length, 0);
editor.player.setPlaying(true);
const edited = editor.tracks[0];
assert.equal(edited.scene.bpm, bpm);
assert.equal(edited.scene.style, first.style);
assert.equal(edited.scene.tonic, first.tonic);
assert.equal(edited.scene.scale.name, first.scale.name);
assert.equal(edited.scene.meter.numerator, first.meter.numerator);
assert.equal(edited.landscape.seed, tracks[0].landscape.seed);
assert.equal(editor.location.hash, firstHash + '.' + bpm + '---');
assert.equal(snapshot(openTab(editor.location.hash).tracks[0]), snapshot(edited));

// Pinning an existing value updates the link without restarting the song.
editor.player.applySettings({ bpm, key: defaults.key });
assert.equal(editor.tracks.length, 1);
const pinnedHash = editor.location.hash;
editor.player.setPlaying(false);
const fixed = { bpm: 48, key: 0, scale: 0, meter: 0 };
editor.player.applySettings(fixed);
assert.equal(editor.tick, undefined);
const pinned = editor.tracks.at(-1);
assert.equal(pinned.scene.tonic, 36);
assert.equal(pinned.scene.scale.name, 'Major pentatonic');
assert.equal(pinned.scene.stepsPerBar, 6);
assert.equal(snapshot(openTab(editor.location.hash).tracks[0]), snapshot(pinned));
editor.player.previous();
assert.equal(editor.location.hash, pinnedHash);
assert.equal(snapshot(editor.tracks.at(-1)), snapshot(edited));
editor.player.applySettings({});
assert.equal(editor.location.hash, firstHash);
assert.equal(snapshot(editor.tracks.at(-1)), original);

// Pin every field at its maximum, then check both kinds of song change.
const high = { bpm: 240, key: 11, scale: 16, meter: 4, style: 9 };
editor.player.setPlaying(true);
editor.player.applySettings(high);
editor.player.randomize();
assert.equal(snapshot(openTab(editor.location.hash).tracks[0]), snapshot(editor.tracks.at(-1)));
editor.finishSong();
const newSongs = editor.tracks.slice(-3);
assert.equal(new Set(newSongs.map(track => track.firstRoll)).size, 3);
for (const { scene } of newSongs) {
  assert.equal(scene.style, high.style);
  assert.equal(scene.bpm, high.bpm);
  assert.equal(scene.tonic, 47);
  assert.equal(scene.scale.name, 'Double harmonic');
  assert.equal(scene.stepsPerBar, 7);
  assert(scene.song.motifs.every(motif => motif.length % 7 === 0));
}
assert.match(editor.location.hash, /\.240-11-16-4-9$/);
assert.deepEqual({ ...editor.history.fromURL().fixed }, high);
assert.equal(editor.history.fromURL().previous.style, high.style);
assert.equal(snapshot(openTab(editor.location.hash).tracks[0]), snapshot(newSongs.at(-1)));
for (const suffix of ['47---', '241---', '120.5---', '100-12--', '--17-', '---5', '---', '240-11-16-4-10', '----', '---0-0-0']) {
  assert.equal(app.decodeSong(code + '.' + suffix), undefined);
}

// Auto excludes the style just heard. A fresh tab has only the link to
// reconstruct this exclusion, including when the previous style was Deep house.
editor.player.applySettings({});
for (let i = 0; i < 24; i++) {
  const previousStyle = editor.tracks.at(-1).scene.style;
  if (i % 2) editor.player.randomize();
  else editor.finishSong();
  const next = editor.tracks.at(-1);
  assert.notEqual(next.scene.style, previousStyle);
  assert.equal(editor.history.fromURL().previous.style, previousStyle);
  assert.equal(snapshot(openTab(editor.location.hash).tracks[0]), snapshot(next));
}

// Exercise every key, scale and meter combination, cycling through the
// entire tempo range. Check the actual score against a fresh link decoding.
const { names, scaleOptions, timeSignatures, minBpm, maxBpm, webComposer } = vm.runInContext(
  '({ names, scaleOptions, timeSignatures, minBpm, maxBpm, webComposer })', app);
function compose(track, composer = app) {
  return composer.randomScene(track.previous, 0, track.voiceMode, app.cityRandom(track.scoreSeed), track.fixed);
}
let combinations = 0;
for (const key of names.keys()) {
  for (const [scale, option] of scaleOptions.entries()) {
    for (const [meter, signature] of timeSignatures.entries()) {
      const bpm = minBpm + combinations % (maxBpm - minBpm + 1);
      const song = { ...recipe, scoreSeed: combinations + 1, fixed: { bpm, key, scale, meter } };
      const score = compose(song);
      assert.equal(score.bpm, bpm);
      assert.equal(score.tonic, 36 + key);
      assert.equal(score.lead.rootNote, score.tonic);
      assert([score.tonic, score.tonic - 12].includes(score.bass.rootNote));
      assert.equal(score.scale, option);
      assert.equal(score.meter, signature);
      assert.equal(score.stepsPerBar, signature.numerator * 8 / signature.denominator);
      assert(score.song.motifs.every(motif => motif.length % score.stepsPerBar === 0));
      for (const hz of app.lyricPitches(score, 6, app.cityRandom(song.performanceSeed))) {
        const midi = Math.round(69 + 12 * Math.log2(hz / 440));
        assert(option.notes.includes((midi - score.tonic) % 12));
      }
      const decoded = app.decodeSong(app.encodeSong(song));
      assert.deepEqual(compose(decoded), score);
      assert.deepEqual(compose(decoded, webComposer), compose(song, webComposer));
      combinations++;
    }
  }
}
console.log(`Checked ${combinations} key, scale and time signature combinations at ${minBpm}–${maxBpm} BPM.`);
console.log('Shared links, style previews, pinned settings, automatic changes, paused navigation, reload and 20-track limit passed.');
