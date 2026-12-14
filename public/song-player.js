function createSongPlayer(audio, analyser, monitor, voiceMode = 'mixed', trackHistory) {
  let scene;
  let playbackRequested = false;
  let noteTimer;
  let currentTrack;
  let fadingTrack;
  let automaticChangeAt;

  function fadeTrack(track, now, duration, target) {
    let level = 0;
    const previous = track.fade;
    if (previous) {
      const progress = Math.min(1, Math.max(0, (now - previous.start) / (previous.end - previous.start)));
      level = previous.level + (previous.target - previous.level) * progress;
    }
    track.fade = { start: now, end: now + duration, level, target };
    const gain = track.output.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
    gain.linearRampToValueAtTime(target, track.fade.end);
    if (target === 0) {
      track.synth.fadeDrone(track.drone, track.fade.end, 0.02, () => track.output.disconnect());
    }
  }

  function startSong(startsAt, fadeSeconds, { leadIn = 0.12, manual = false, replay } = {}) {
    const now = audio.currentTime;
    if (fadingTrack) fadeTrack(fadingTrack, now, 0.06, 0);
    fadingTrack = currentTrack;
    if (fadingTrack) fadeTrack(fadingTrack, startsAt, fadeSeconds, 0);

    const beatAt = startsAt + leadIn;
    scene = replay?.scene ?? randomScene(scene, beatAt, voiceMode);
    if (replay) {
      scene.nextWordAt += beatAt - scene.nextBeatAt;
      scene.nextBeatAt = beatAt;
    } else if (fadingTrack) {
      scene.nextWordAt = Math.max(scene.nextWordAt, startsAt + fadeSeconds + 1.5);
    }
    // Keep each performance independent of the outgoing synth during a crossfade.
    const seed = replay?.seed ?? (trackHistory && Math.floor(Math.random() * 0x100000000));
    const output = audio.createGain();
    output.gain.value = 0;
    output.connect(analyser);
    const track = { scene, output };
    track.synth = createSynth(audio, output, {
      queueBeat(...event) { if (track === currentTrack) monitor.queueBeat(...event); },
      setWord(...event) { if (track === currentTrack) monitor.setWord(...event); }
    }, trackHistory ? cityRandom(seed) : undefined);
    track.drone = track.synth.startDrone(scene, startsAt);
    currentTrack = track;
    fadeTrack(track, startsAt, fadeSeconds, 1);

    const firstPassSteps = scene.song.sections.reduce((steps, section) => steps + section.motif.length, 0);
    const secondsPerBar = scene.stepsPerBar * 30 / scene.bpm;
    const earliestBar = Math.max(firstPassSteps / scene.stepsPerBar, Math.ceil(300 / secondsPerBar));
    const latestBar = Math.floor(900 / secondsPerBar);
    const bars = replay?.bars ?? (earliestBar + Math.floor(Math.random() * (latestBar - earliestBar + 1)));
    automaticChangeAt = scene.nextBeatAt + bars * secondsPerBar;
    const landscape = monitor.setScene(scene, startsAt, manual, replay?.landscape);
    if (!replay) trackHistory?.remember({ scene, seed, bars, landscape });
  }

  function scheduleNotes() {
    noteTimer = undefined;
    if (!playbackRequested || audio.state !== 'running') return;
    const now = audio.currentTime;
    const ahead = now + 0.12;
    // Resume from the next unscheduled beat after a long timer interruption.
    if (scene.nextBeatAt < now - 0.25) scene.nextBeatAt = now + 0.015;
    if (ahead >= automaticChangeAt - 0.001) {
      const toDownbeat = (scene.stepsPerBar - scene.song.step % scene.stepsPerBar) % scene.stepsPerBar;
      const downbeat = scene.nextBeatAt + toDownbeat * 30 / scene.bpm;
      if (downbeat >= automaticChangeAt - 0.001 && downbeat <= ahead) startSong(Math.max(now, downbeat), 7, { leadIn: 0 });
    }
    if (fadingTrack) {
      if (now >= fadingTrack.fade.end) fadingTrack = undefined;
      else if (fadingTrack.scene.nextBeatAt >= now - 0.25) {
        fadingTrack.synth.schedule(fadingTrack.scene, Math.min(ahead, fadingTrack.fade.end), false);
      }
    }
    currentTrack.synth.schedule(scene, ahead);
    noteTimer = setTimeout(scheduleNotes, 40);
  }

  return {
    get hasScene() { return Boolean(scene); },
    setPlaying(playing) {
      playbackRequested = playing;
      if (!playing || audio.state !== 'running') {
        clearTimeout(noteTimer);
        noteTimer = undefined;
        return;
      }
      if (!scene) startSong(audio.currentTime, 1.4);
      if (noteTimer === undefined) scheduleNotes();
    },
    randomize() {
      startSong(audio.currentTime + 0.015, 1.2, { manual: true });
    },
    previous() {
      const replay = trackHistory?.previous();
      if (replay) startSong(audio.currentTime + 0.015, 1.2, { manual: true, replay });
    }
  };
}
