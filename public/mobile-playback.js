function supportsMobilePlayback() {
  // iPadOS can identify itself as a Mac when it requests desktop sites.
  return (window.OfflineAudioContext || window.webkitOfflineAudioContext) &&
    (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
}

function yieldToPlaybackControls() {
  return globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve, 0));
}

async function renderMobileTrack(scene) {
  await yieldToPlaybackControls();
  const sampleRate = 32000;
  const barLength = scene.stepsPerBar * 30 / scene.bpm;
  const bars = Math.ceil(96 / barLength);
  const frames = Math.round(bars * barLength * sampleRate);
  const overlap = Math.round(0.75 * sampleRate);
  const OfflineContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const audio = new OfflineContext(1, frames + overlap, sampleRate);
  const beats = [];
  const words = [];
  const synth = createSynth(audio, audio.destination, {
    queueBeat: (when, pulse, hasKick, hasSnare) => beats.push({ when, pulse, hasKick, hasSnare }),
    setWord: (text, startsAt, endsAt) => words.push({ text, startsAt, endsAt })
  });
  synth.startDrone(scene, 0);
  // Leave room for the last syllable and its caption before the loop starts over.
  const endAt = (frames - 1) / sampleRate;
  const lastWordAt = frames / sampleRate - 12;
  let deadline = performance.now() + 12;
  for (let until = 4; until < endAt; until += 4) {
    synth.schedule(scene, until, lastWordAt);
    if (performance.now() >= deadline) {
      await yieldToPlaybackControls();
      deadline = performance.now() + 12;
    }
  }
  synth.schedule(scene, endAt, lastWordAt);
  const rendered = await audio.startRendering();
  const samples = rendered.getChannelData(0);
  for (let frame = 0; frame < overlap; frame++) {
    const blend = frame / overlap;
    samples[frame] = samples[frames + frame] * (1 - blend) + samples[frame] * blend;
  }
  return { scene, beats, words, ...await encodeMobileTrack(samples.subarray(0, frames), sampleRate) };
}

async function encodeMobileTrack(samples, sampleRate) {
  const header = new DataView(new ArrayBuffer(44));
  function tag(at, name) {
    Array.from(name).forEach((character, index) => header.setUint8(at + index, character.charCodeAt(0)));
  }
  tag(0, 'RIFF');
  header.setUint32(4, 36 + samples.length * 2, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  tag(36, 'data');
  header.setUint32(40, samples.length * 2, true);

  const pcm = new DataView(new ArrayBuffer(samples.length * 2));
  const windowLength = Math.round(sampleRate / 25);
  const levels = [];
  const bassWeight = 1 - Math.exp(-2 * Math.PI * 145 / sampleRate);
  const midWeight = 1 - Math.exp(-2 * Math.PI * 2100 / sampleRate);
  let bass = 0, body = 0;
  let deadline = performance.now() + 12;
  for (let start = 0; start < samples.length; start += windowLength) {
    const end = Math.min(start + windowLength, samples.length);
    let power = 0, low = 0, middle = 0, high = 0;
    for (let frame = start; frame < end; frame++) {
      const sample = Math.max(-1, Math.min(1, samples[frame]));
      pcm.setInt16(frame * 2, sample * 32767, true);
      bass += (sample - bass) * bassWeight;
      body += (sample - body) * midWeight;
      power += sample * sample;
      low += bass * bass;
      middle += (body - bass) ** 2;
      high += (sample - body) ** 2;
    }
    const count = end - start;
    levels.push({
      power: power / count,
      bass: Math.min(1, Math.sqrt(low / count) * 12),
      middle: Math.min(1, Math.sqrt(middle / count) * 12),
      treble: Math.min(1, Math.sqrt(high / count) * 18)
    });
    if (performance.now() >= deadline) {
      await yieldToPlaybackControls();
      deadline = performance.now() + 12;
    }
  }
  return {
    url: URL.createObjectURL(new Blob([header.buffer, pcm.buffer], { type: 'audio/wav' })),
    duration: samples.length / sampleRate, levels, windowLength: windowLength / sampleRate
  };
}

function createMobilePlayback(media) {
  let track;
  let offset = 0, position = 0, nextBeat = 0, nextWord = 0;

  function readClock() {
    const time = media.currentTime;
    if (time < position) {
      offset += track.duration;
      nextBeat = 0;
      nextWord = 0;
    }
    position = time;
    return offset + time;
  }

  return {
    load(recording) {
      const oldTrack = track;
      track = recording;
      offset = position = nextBeat = nextWord = 0;
      media.src = track.url;
      if (oldTrack) URL.revokeObjectURL(oldTrack.url);
    },
    get currentTime() {
      return track ? readClock() : 0;
    },
    sample(monitor) {
      if (!track) return;
      readClock();
      while (nextBeat < track.beats.length && track.beats[nextBeat].when <= position) {
        const { when, pulse, hasKick, hasSnare } = track.beats[nextBeat++];
        if (position - when <= 0.25) monitor.queueBeat(offset + when, pulse, hasKick, hasSnare);
      }
      while (nextWord < track.words.length && track.words[nextWord].startsAt <= position) {
        const { text, startsAt, endsAt } = track.words[nextWord++];
        if (position < endsAt + 6) monitor.setWord(text, offset + startsAt, offset + endsAt);
      }
      return track.levels[Math.min(track.levels.length - 1, Math.floor(position / track.windowLength))];
    }
  };
}
