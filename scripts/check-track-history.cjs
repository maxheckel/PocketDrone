// Run with node scripts/check-track-history.cjs. Advance the song clock without an audio device.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const storage = new Map();
let tick;
const app = vm.createContext({
  sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  setTimeout(callback) { tick = callback; return 1; },
  clearTimeout() { tick = undefined; }
});
for (const name of ['signal-city', 'synth', 'track-history', 'song-player']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public', name + '.js'), 'utf8'), app);
}
vm.runInContext('Math.random = cityRandom(42)', app);

const tracks = [];
app.createSynth = (audio, output, monitor, random) => ({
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
const monitor = {
  setScene(scene, startsAt, manual, saved) {
    const track = tracks.at(-1);
    track.landscape = saved ?? { seed: tracks.length };
    track.manual = manual;
    return track.landscape;
  }
};

const history = app.createTrackHistory();
let initial;
const player = app.createSongPlayer(audio, {}, monitor, 'generated', {
  remember(track) { initial ??= track; history.remember(track); },
  previous: history.previous
});
player.setPlaying(true);
player.previous();
assert.equal(tracks.length, 1);
const first = initial.scene;
const score = JSON.stringify(first.song);
const delay = first.nextWordAt - first.nextBeatAt;
const end = first.nextBeatAt + initial.bars * (first.stepsPerBar * 30 / first.bpm);
first.song.clock = initial.bars * first.stepsPerBar;
first.song.motifs[0].returns += 20;
first.nextBeatAt = end;
first.nextWordAt = end + 10;
audio.currentTime = end - 0.1;
tick();
assert.equal(tracks.length, 2);
assert.equal(tracks[1].manual, false);

player.setPlaying(false);
player.randomize();
player.previous();
player.previous();
assert.equal(tick, undefined);
assert.equal(tracks.length, 5);
const replay = tracks.at(-1);
assert.equal(replay.firstRoll, tracks[0].firstRoll);
assert.equal(replay.landscape.seed, tracks[0].landscape.seed);
assert.equal(replay.scene.scale, first.scale);
assert.equal(replay.scene.meter, first.meter);
assert.equal(JSON.stringify(replay.scene.song), score);
assert.equal(replay.scene.song.sections[0].motif, replay.scene.song.motifs[0]);
assert(replay.scene.nextBeatAt > audio.currentTime);
assert(Math.abs(replay.scene.nextWordAt - replay.scene.nextBeatAt - delay) < 1e-6);
player.setPlaying(true);
assert.equal(tracks.length, 5);

for (let i = 0; i < 25; i++) history.remember({ ...initial, scene: replay.scene, seed: i });
const reloaded = app.createTrackHistory();
for (let i = 23; i >= 4; i--) assert.equal(reloaded.previous().seed, i);
assert.equal(reloaded.previous(), undefined);
console.log('Automatic and manual changes, paused navigation, score replay, reload and 20-track limit passed.');
