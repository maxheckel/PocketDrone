// Store scores before their first beat. The scheduler mutates the live arrangement.
function createTrackHistory() {
  const key = 'pocket-drone.tracks.v1';
  const limit = 21; // Current track plus twenty previous tracks.
  let tracks = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (Array.isArray(saved)) tracks = saved.slice(-limit);
  } catch {
    // Private browsing or a local file may have no session storage.
  }

  function save() {
    try {
      sessionStorage.setItem(key, JSON.stringify(tracks));
    } catch {
      // The in-memory history still works when storage is blocked or full.
    }
  }

  return {
    remember({ scene, seed, bars, landscape }) {
      // Multiple sections can share one motif and its counter. Store that link
      // explicitly, and keep a fresh copy for every replay.
      const { song, scale, meter } = scene;
      const sections = song.sections.map(section => ({
        ...section, motif: song.motifs.indexOf(section.motif)
      }));
      tracks.push(JSON.stringify({
        seed, bars, landscape,
        scene: {
          ...scene, scale: scaleOptions.indexOf(scale), meter: timeSignatures.indexOf(meter),
          song: { ...song, sections }
        }
      }));
      if (tracks.length > limit) tracks.shift();
      save();
    },
    previous() {
      while (tracks.length > 1) {
        try {
          const track = JSON.parse(tracks[tracks.length - 2]);
          const { scene } = track;
          scene.scale = scaleOptions[scene.scale];
          scene.meter = timeSignatures[scene.meter];
          if (!scene.scale || !scene.meter || !(scene.bpm >= 48 && scene.bpm <= 240)) throw new Error();
          for (const section of scene.song.sections) {
            section.motif = scene.song.motifs[section.motif];
            if (!section.motif) throw new Error();
          }
          tracks.pop();
          save();
          return track;
        } catch {
          // Skip unreadable entries without dropping the currently playing song.
          tracks.splice(-2, 1);
        }
      }
    }
  };
}
