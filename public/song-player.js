function createSongPlayer(audio, analyser, monitor, voiceMode = 'mixed', trackHistory) {
  const autoFadeSeconds = 7;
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
    const automatic = Boolean(fadingTrack && !manual);
    const song = replay ?? trackHistory?.generate(scene, voiceMode, automatic);
    const compose = song ? cityRandom(song.scoreSeed) : Math.random;
    scene = randomScene(song ? song.previous : scene, beatAt, song?.voiceMode ?? voiceMode, compose);
    // Replay the same first lyric timing even without the original crossfade.
    if (song?.automatic ?? automatic) {
      scene.nextWordAt = Math.max(scene.nextWordAt, beatAt + autoFadeSeconds + 1.5);
    }
    const output = audio.createGain();
    output.gain.value = 0;
    output.connect(analyser);
    const track = { scene, output };
    track.synth = createSynth(audio, output, {
      queueBeat(...event) { if (track === currentTrack) monitor.queueBeat(...event); },
      setWord(...event) { if (track === currentTrack) monitor.setWord(...event); }
    }, song ? cityRandom(song.performanceSeed) : undefined);
    track.drone = track.synth.startDrone(scene, startsAt);
    currentTrack = track;
    fadeTrack(track, startsAt, fadeSeconds, 1);

    const firstPassSteps = scene.song.sections.reduce((steps, section) => steps + section.motif.length, 0);
    const secondsPerBar = scene.stepsPerBar * 30 / scene.bpm;
    const earliestBar = Math.max(firstPassSteps / scene.stepsPerBar, Math.ceil(300 / secondsPerBar));
    const latestBar = Math.floor(900 / secondsPerBar);
    const bars = earliestBar + Math.floor(scene.lengthRoll * (latestBar - earliestBar + 1));
    automaticChangeAt = scene.nextBeatAt + bars * secondsPerBar;
    const landscape = monitor.setScene(scene, startsAt, manual, song?.landscape);
    trackHistory?.remember({ ...song, landscape });
  }

  function scheduleNotes() {
    noteTimer = undefined;
    if (!playbackRequested || audio.state !== 'running') return;
    const now = audio.currentTime;
    const ahead = now + 0.12;
    // A throttled tab resumes at the next unscheduled beat. Move the other
    // deadlines with it so the lyrics and song ending stay on the same bars.
    if (scene.nextBeatAt < now - 0.25) {
      const delay = now + 0.015 - scene.nextBeatAt;
      scene.nextBeatAt += delay;
      scene.nextWordAt += delay;
      automaticChangeAt += delay;
    }
    if (ahead >= automaticChangeAt - 0.001) {
      const toDownbeat = (scene.stepsPerBar - scene.song.step % scene.stepsPerBar) % scene.stepsPerBar;
      const downbeat = scene.nextBeatAt + toDownbeat * 30 / scene.bpm;
      if (downbeat >= automaticChangeAt - 0.001 && downbeat <= ahead) {
        startSong(Math.max(now, downbeat), autoFadeSeconds, { leadIn: 0 });
      }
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
      if (!scene) startSong(audio.currentTime, 1.4, { replay: trackHistory?.fromURL() });
      if (noteTimer === undefined) scheduleNotes();
    },
    randomize() {
      startSong(audio.currentTime + 0.015, 1.2, { manual: true });
    },
    previous() {
      const replay = trackHistory?.previous();
      if (replay) startSong(audio.currentTime + 0.015, 1.2, { manual: true, replay });
    },
    openLink() {
      // If autoplay is blocked, setPlaying will read the link on the first tap.
      const replay = scene && trackHistory?.changedLink();
      if (replay) startSong(audio.currentTime + 0.015, 1.2, { manual: true, replay });
    }
  };
}
