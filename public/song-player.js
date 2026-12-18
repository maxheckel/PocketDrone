function createSongPlayer(audio, analyser, monitor, voiceMode = 'mixed', trackHistory) {
  const autoFadeSeconds = 7;
  let scene;
  let playbackRequested = false;
  let noteTimer;
  let currentTrack;
  let fadingTrack;
  let automaticChangeAt;
  // The web editor can preview the first song even while autoplay is blocked.
  // The native player does not use share links or fixed settings.
  let recipe = trackHistory?.fromURL() ?? trackHistory?.generate(undefined, voiceMode, false);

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
    recipe = replay ?? trackHistory?.generate(scene, voiceMode, automatic, recipe?.fixed);
    const compose = recipe ? cityRandom(recipe.scoreSeed) : Math.random;
    scene = randomScene(recipe ? recipe.previous : scene, beatAt, recipe?.voiceMode ?? voiceMode, compose, recipe?.fixed);
    // Replay the same first lyric timing even without the original crossfade.
    if (recipe?.automatic ?? automatic) {
      scene.nextWordAt = Math.max(scene.nextWordAt, beatAt + autoFadeSeconds + 1.5);
    }
    const output = audio.createGain();
    output.gain.value = 0;
    output.connect(analyser);
    const track = { scene, output };
    track.synth = createSynth(audio, output, {
      queueBeat(...event) { if (track === currentTrack) monitor.queueBeat(...event); },
      setWord(...event) { if (track === currentTrack) monitor.setWord(...event); }
    }, recipe ? cityRandom(recipe.performanceSeed) : undefined);
    track.drone = track.synth.startDrone(scene, startsAt);
    currentTrack = track;
    fadeTrack(track, startsAt, fadeSeconds, 1);

    const firstPassSteps = scene.song.sections.reduce((steps, section) => steps + section.motif.length, 0);
    const secondsPerBar = scene.stepsPerBar * 30 / scene.bpm;
    const earliestBar = Math.max(firstPassSteps / scene.stepsPerBar, Math.ceil(300 / secondsPerBar));
    const latestBar = Math.floor(900 / secondsPerBar);
    const bars = earliestBar + Math.floor(scene.lengthRoll * (latestBar - earliestBar + 1));
    automaticChangeAt = scene.nextBeatAt + bars * secondsPerBar;
    const landscape = monitor.setScene(scene, startsAt, manual, recipe?.landscape);
    if (recipe) {
      recipe.landscape = landscape;
      trackHistory.remember(recipe);
    }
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
    get settings() {
      if (!recipe) return;
      return { defaults: randomSongSettings(recipe.previous, cityRandom(recipe.scoreSeed)), fixed: { ...recipe.fixed } };
    },
    applySettings(fixed) {
      if (!recipe || !validSongSettings(fixed)) return;
      const { defaults } = this.settings;
      const changed = Object.keys(defaults).some(name =>
        (fixed[name] ?? defaults[name]) !== (recipe.fixed[name] ?? defaults[name]));
      recipe = { ...recipe, fixed: { ...fixed } };
      if (!scene) return;
      // Locking the current values alone shouldn't interrupt playback or add
      // a duplicate song to Previous Track.
      if (!changed) trackHistory.remember(recipe, true);
      else startSong(audio.currentTime + 0.015, 0.4, { manual: true, replay: recipe });
    },
    setPlaying(playing) {
      playbackRequested = playing;
      if (!playing || audio.state !== 'running') {
        clearTimeout(noteTimer);
        noteTimer = undefined;
        return;
      }
      if (!scene) startSong(audio.currentTime, 1.4, { replay: recipe });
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
      if (!scene) {
        recipe = trackHistory?.fromURL() ?? recipe;
        return;
      }
      const replay = trackHistory?.changedLink();
      if (replay) startSong(audio.currentTime + 0.015, 1.2, { manual: true, replay });
    }
  };
}
