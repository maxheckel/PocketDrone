// Run with node scripts/check-track-history.cjs. Advance the song clock without an audio device.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function openTab(hash = '', storage = new Map(), seed = 42, voiceMode = 'generated') {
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
    'signal-terrain', 'signal-flock', 'synth', 'track-history', 'song-player']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../public', name + '.js'), 'utf8'), app);
  }
  vm.runInContext('Math.random = cityRandom(' + seed + ')', app);

  app.createSynth = (audio, output, monitor, random = Math.random) => ({
    startDrone(scene) { tracks.push({ scene, firstRoll: random() }); },
    schedule() {},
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
  const player = app.createSongPlayer(audio, {}, monitor, voiceMode, history);
  player.setPlaying(true);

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

// Pin an automatic change with a low lead, two previous articulations and a delayed vocal entrance.
const fixture = openTab('#song=2.m1.8910febb.77446852.7251d1003.86ff9f81.07310012');
const { scene, landscape, firstRoll } = fixture.tracks[0];
// The added vocalist must not move any of the existing musical or landscape choices.
const { singer, lengthRoll, ...originalScore } = scene;
const canonical = JSON.stringify({ scene: originalScore, landscape, firstRoll },
  (key, value) => typeof value === 'number' ? Number(value.toFixed(8)) : value);
assert.equal(createHash('sha256').update(canonical).digest('hex'),
  '5faa6bd28825f95fada525226ca8d2dd6d8c00742d3fc8847682b72e750275d7');
assert(singer && lengthRoll >= 0 && lengthRoll < 1);
assert.equal(snapshot(openTab(fixture.location.hash, null, 1).tracks[0]), snapshot(fixture.tracks[0]));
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
  ...['zzzzzzz00', '0000001', '000000114', '000000401'].map(avoid =>
    code.replace(/\.[0-9a-z]{9}\./, '.' + avoid + '.')), '0'.repeat(5000)]) {
  assert.equal(app.decodeSong(bad), undefined);
}
assert.match(openTab('#song=malformed').location.hash, /^#song=2\./);
console.log('Share links, fresh tabs, timing, automatic changes, paused navigation, reload and 20-track limit passed.');
