const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { promisify } = require('node:util');
const vm = require('node:vm');
const { createCanvas } = require('@napi-rs/canvas');

const exec = promisify(execFile);
const defaultSink = '@DEFAULT_AUDIO_SINK@';
const size = 120;
const art = createCanvas(size, size);
const ctx = art.getContext('2d');
const layer = createCanvas(size, size);
const layerContext = layer.getContext('2d');
const interrupted = createCanvas(size, size);
const horizon = 0.62 + Math.random() * 0.043;
const camera = { x: 0, y: 0 };
const beats = [];
const energy = { bass: 0, middle: 0, treble: 0 };

// The browser and Pi use the same synth and scenery scripts. Canvas creation
// is the scenery's only dependency on the browser document.
const shared = vm.createContext({
  document: { createElement: () => createCanvas(1, 1) },
  Float32Array, Uint8Array, Uint8ClampedArray, setTimeout, clearTimeout
});
const publicDirectory = process.argv[2] ?? path.join(__dirname, '../public');
for (const name of ['signal-city', 'signal-weather', 'signal-landscapes', 'signal-shore',
  'signal-horizons', 'signal-terrain', 'signal-moon', 'signal-flock',
  'visualizer', 'synth', 'song-player']) {
  const filename = path.join(publicDirectory, `${name}.js`);
  vm.runInContext(fs.readFileSync(filename, 'utf8'), shared, { filename });
}
const { createSignalCity, createSongPlayer, interpolateColor, names, wordElevation } = vm.runInContext(
  '({ createSignalCity, createSongPlayer, interpolateColor, names, wordElevation })', shared);

let landscape;
let incoming;
let track;
let spoken;
let playing = false;
let volumeStatus = '';
let volumeShownUntil = 0;

function setScene(scene, start, manual) {
  const city = createSignalCity(horizon);
  const source = incoming?.blend >= 0.5 ? incoming : landscape;
  const settings = source?.city.settings ?? {
    ...city.settings, terrainIndex: -1, palette: {}, scrollDirection: Math.random() < 0.5 ? -1 : 1
  };
  city.setScene(scene, settings);
  const next = { city, start };
  if (!landscape || !playing) {
    landscape = next;
    incoming = undefined;
  } else {
    const snapshot = Boolean(incoming);
    if (snapshot) interrupted.getContext('2d').drawImage(art, 0, 0);
    incoming = { ...next, snapshot, duration: manual ? 1.5 : 42, blend: 0 };
  }
  beats.length = 0;
  track = {
    key: names[scene.tonic % 12], bpm: scene.bpm,
    meter: `${scene.meter.numerator}/${scene.meter.denominator}`, scale: scene.scale.name
  };
  console.error(`Track: ${track.key} ${track.scale}, ${track.bpm} BPM, ${track.meter}`);
}

function setWord(text, startsAt, endsAt) {
  if (!text) {
    spoken = undefined;
    return;
  }
  const sprite = createCanvas(size, 10);
  const textContext = sprite.getContext('2d');
  textContext.font = 'bold 8px sans-serif';
  textContext.textAlign = 'center';
  textContext.fillStyle = (incoming ?? landscape).city.settings.palette.voice;
  textContext.fillText(text.toUpperCase(), size / 2, 8, size - 6);
  spoken = {
    sprite, x: 0, y: 80, startsAt,
    riseTime: Math.min(1.4, (endsAt - startsAt) * 0.72), sinkStartsAt: endsAt + 3, sinkTime: 3
  };
}

function drawScene(now) {
  const words = spoken && { ...spoken, elevation: wordElevation(now, spoken) };
  const reflection = words?.elevation > 0 ? words : null;
  if (incoming && now - incoming.start >= incoming.duration) {
    landscape = { city: incoming.city, start: incoming.start };
    incoming = undefined;
  }
  while (beats.length && beats[0].when <= now) {
    const beat = beats.shift();
    if (now - beat.when > 0.25) continue;
    for (const view of [landscape, incoming]) {
      if (view && beat.when >= view.start) {
        view.city.beat(beat.when - view.start, beat.pulse, beat.kick, beat.snare);
      }
    }
  }
  if (incoming?.snapshot) ctx.drawImage(interrupted, 0, 0);
  else landscape.city.draw(ctx, size, size, Math.max(0, now - landscape.start), energy, camera, reflection);
  const previous = landscape.city.settings.palette;
  let accent = previous.light;
  if (incoming) {
    const progress = Math.max(0, (now - incoming.start) / incoming.duration);
    incoming.blend = progress * progress * (3 - 2 * progress);
    incoming.city.draw(layerContext, size, size, Math.max(0, now - incoming.start), energy, camera, reflection);
    ctx.globalAlpha = incoming.blend;
    ctx.drawImage(layer, 0, 0);
    ctx.globalAlpha = 1;
    accent = interpolateColor(previous.light, incoming.city.settings.palette.light, incoming.blend);
  }
  if (reflection) {
    const rows = Math.round(reflection.sprite.height * reflection.elevation);
    if (rows) ctx.drawImage(reflection.sprite, 0, 0, size, rows, 0, 80 - rows, size, rows);
  }
  return accent;
}

async function changeVolume(increase) {
  const options = { timeout: 1500 };
  await exec('wpctl', ['set-volume', '--limit', '1.0', defaultSink, increase ? '5%+' : '5%-'], options);
  const { stdout } = await exec('wpctl', ['get-volume', defaultSink], options);
  const [, level, muted] = /^Volume: (\d+(?:\.\d+)?)( \[MUTED\])?/.exec(stdout) ?? [];
  if (level === undefined) throw new Error('Could not read the system output volume.');
  if (increase && muted) await exec('wpctl', ['set-mute', defaultSink, '0'], options);
  const percent = Math.round(Number(level) * 100);
  volumeStatus = muted && !increase ? 'MUTED' : `VOL ${percent}%`;
  volumeShownUntil = performance.now() + 1900;
  console.error(`System volume: ${volumeStatus}`);
}

async function main() {
  const { AudioContext } = await import('node-web-audio-api');
  const audio = new AudioContext({ latencyHint: 'playback' });
  const analyser = audio.createAnalyser();
  analyser.fftSize = 4096;
  analyser.minDecibels = -88;
  analyser.maxDecibels = -24;
  analyser.connect(audio.destination);
  const bins = new Uint8Array(analyser.frequencyBinCount);
  const player = createSongPlayer(audio, analyser, {
    setScene, setWord,
    queueBeat(when, pulse, kick, snare) {
      if (beats.length >= 16) beats.shift();
      beats.push({ when, pulse, kick, snare });
    }
  }, process.env.POCKET_DRONE_VOICES);

  async function setPlaying(next) {
    if (next) await audio.resume();
    else {
      player.setPlaying(false);
      await audio.suspend();
    }
    playing = next;
    player.setPlaying(playing);
    console.error(playing ? 'Playing' : 'Paused');
  }

  await setPlaying(true);
  // Finished Web Audio nodes keep native render resources until Node collects their wrappers.
  // Reclaim them in small batches so an old graph does not consume the audio callback's budget.
  const collect = globalThis.gc;
  let collectionPending = false;
  const audioCleanup = collect && setInterval(async () => {
    if (!playing || collectionPending) return;
    collectionPending = true;
    try {
      await collect({ type: 'major', execution: 'async' });
    } finally {
      collectionPending = false;
    }
  }, 5000);
  const input = readline.createInterface({ input: process.stdin, terminal: false });
  let controls = Promise.resolve();
  input.on('line', button => {
    controls = controls.then(async () => {
      if (button === 'A') player.randomize();
      if (button === 'B') await setPlaying(!playing);
      if (button === 'X' || button === 'Y') await changeVolume(button === 'X');
    }).catch(error => console.error(error));
  });

  function band(low, high) {
    const perHz = analyser.fftSize / audio.sampleRate;
    const from = Math.ceil(low * perHz);
    const to = Math.min(bins.length, Math.ceil(high * perHz));
    let power = 0;
    for (let index = from; index < to; index++) power += (bins[index] / 255) ** 3;
    return Math.cbrt(power / Math.max(1, to - from));
  }

  let pendingFrame = false;
  const frames = setInterval(() => {
    // Keep control latency bounded even if the LCD process briefly falls behind.
    if (pendingFrame) return;
    analyser.getByteFrequencyData(bins);
    energy.bass += ((playing ? band(35, 145) : 0) - energy.bass) * 0.35;
    energy.middle += ((playing ? band(160, 1400) : 0) - energy.middle) * 0.3;
    energy.treble += ((playing ? band(2100, 10500) : 0) - energy.treble) * 0.4;
    const accent = drawScene(audio.currentTime);
    const pixels = Buffer.from(ctx.getImageData(0, 0, size, size).data).toString('base64');
    const status = performance.now() < volumeShownUntil ? volumeStatus : playing ? '' : 'PAUSED';
    pendingFrame = true;
    process.stdout.write(`${JSON.stringify({ pixels, details: { ...track, accent, status } })}\n`, () => {
      pendingFrame = false;
    });
  }, 120);

  input.on('close', async () => {
    clearInterval(frames);
    clearInterval(audioCleanup);
    player.setPlaying(false);
    await controls;
    await audio.close();
  });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
