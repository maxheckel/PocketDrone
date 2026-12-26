// Each version keeps two independent random streams. The first writes the score
// and chooses its length. The second plays it, including lyrics and later passes.
// The order of the synth and scenery option lists is part of this format.
const songVoices = { m: 'mixed', p: 'presets', g: 'generated' };
const settingLimits = {
  bpm: [minBpm, maxBpm], key: [0, names.length - 1],
  scale: [0, scaleOptions.length - 1], meter: [0, timeSignatures.length - 1],
  style: [0, musicStyles.length - 1]
};

function validSongSettings(fixed) {
  return Object.entries(fixed).every(([name, value]) => {
    const limits = settingLimits[name];
    return Number.isInteger(value) && limits && value >= limits[0] && value <= limits[1];
  });
}

function encodeSong({ version, scoreSeed, performanceSeed, voiceMode, automatic, previous, landscape, fixed = {} }) {
  const hex = seed => (seed >>> 0).toString(16).padStart(8, '0');
  const digits = values => values.map(value => value.toString(36)).join('');
  const mode = Object.keys(songVoices).find(key => songVoices[key] === voiceMode) ?? 'm';
  // The composer avoids repeating these choices. A fresh listener needs
  // just these exclusions, never the entire preceding track or its history.
  const avoid = previous ? digits([
    scaleOptions.indexOf(previous.scale), timeSignatures.indexOf(previous.meter),
    waveformNames.indexOf(previous.leadShape), waveformNames.indexOf(previous.bass.shape),
    waveformNames.indexOf(previous.drone[0].shape), previous.drone[0].interval / 12, previous.song.octave,
    ...(version === 1 ? [] : [articulations.indexOf(previous.lead.style), articulations.indexOf(previous.bass.style)]),
    ...(previous.style === undefined ? [] : [previous.style])
  ]) : '-';
  const view = digits([
    cityPalettes.indexOf(landscape.palette), landscape.terrainIndex, landscape.weatherIndex,
    landscape.sunSlot, landscape.sunHeightSlot, Number(landscape.scrollDirection > 0),
    Number(landscape.night), landscape.waterSlot
  ]);
  const parts = [version, mode + Number(automatic), hex(scoreSeed), hex(performanceSeed), avoid, hex(landscape.seed), view];
  // Preserve the four-slot suffix on links without a pinned style.
  if (Object.keys(fixed).length) {
    const fields = Object.keys(settingLimits);
    if (fixed.style === undefined) fields.pop();
    parts.push(fields.map(name => fixed[name]).join('-'));
  }
  return parts.join('.');
}

function decodeSong(code) {
  if (typeof code !== 'string' || code.length > 66) return;
  const match = /^([12])\.([mpg])([01])\.([0-9a-f]{8})\.([0-9a-f]{8})\.(-|[0-9a-z]{7}(?:[0-3]{2}[0-9a-z]?)?)\.([0-9a-f]{8})\.([0-9a-z]{8})(?:\.([0-9-]+))?$/.exec(code);
  if (!match) return;
  const [, version, mode, automatic, score, performance, avoid, seed, view, selection] = match;
  const fixed = {};
  if (selection) {
    const values = selection.split('-');
    const fields = Object.keys(settingLimits);
    if (values.length !== 4 && (values.length !== fields.length || !values.at(-1))) return;
    for (const [index, value] of values.entries()) {
      if (value === '') continue;
      if (String(Number(value)) !== value) return;
      fixed[fields[index]] = Number(value);
    }
    if (!Object.keys(fixed).length || !validSongSettings(fixed)) return;
  }
  const digits = text => Array.from(text, char => parseInt(char, 36));
  let previous;
  if (avoid !== '-') {
    // Older links still load their seeds and scenery into the current composer.
    if (version === '1' ? avoid.length !== 7 : avoid.length < 9) return;
    const [scale, meter, lead, bass, drone, register, octave, leadStyle, bassStyle, style] = digits(avoid);
    if (style !== undefined && !musicStyles[style]) return;
    if (!scaleOptions[scale] || !timeSignatures[meter] || !waveformNames[lead] || !waveformNames[bass] ||
        !waveformNames[drone] || register > 2 || (version === '1' && octave === 0) || octave > 3) return;
    previous = {
      scale: scaleOptions[scale], meter: timeSignatures[meter], leadShape: waveformNames[lead],
      lead: { style: articulations[leadStyle] }, bass: { shape: waveformNames[bass], style: articulations[bassStyle] },
      drone: [{ shape: waveformNames[drone], interval: register * 12 }],
      song: { octave }, style
    };
  }
  const [color, terrainIndex, weatherIndex, sunSlot, sunHeightSlot, direction, night, waterSlot] = digits(view);
  const palette = cityPalettes[color];
  if (!palette || !terrainProfiles[terrainIndex] || !landscapeWeather[weatherIndex] ||
      sunSlot > 2 || sunHeightSlot > 2 || direction > 1 || night > 1 ||
      (palette.daylight && (night || weatherIndex))) return;
  return {
    version: Number(version), scoreSeed: parseInt(score, 16), performanceSeed: parseInt(performance, 16),
    voiceMode: songVoices[mode], automatic: automatic === '1', previous, fixed,
    landscape: {
      palette, terrainIndex, weatherIndex, sunSlot, sunHeightSlot, scrollDirection: direction ? 1 : -1,
      night: Boolean(night), seed: parseInt(seed, 16) | 0, waterSlot
    }
  };
}

function createTrackHistory() {
  const key = 'pocket-drone.tracks.v2';
  const limit = 21; // Current track plus twenty previous tracks.
  const prefix = '#song=';
  let tracks = [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (Array.isArray(saved)) tracks = saved.slice(-limit).filter(decodeSong);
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

  function showCurrent() {
    const hash = prefix + tracks.at(-1);
    if (location.hash === hash) return;
    try {
      // Leave the path, query and browser Back button alone, including on file: URLs.
      history.replaceState(history.state, '', hash);
    } catch {
      try {
        location.replace(hash);
      } catch {
        // A sandbox that disallows all navigation can still play and revisit songs.
      }
    }
  }

  function fromURL() {
    if (location.hash.startsWith(prefix)) return decodeSong(location.hash.slice(prefix.length));
  }

  return {
    fromURL,
    generate(previous, voiceMode, automatic, fixed = {}) {
      const [scoreSeed, performanceSeed] = globalThis.crypto?.getRandomValues
        ? crypto.getRandomValues(new Uint32Array(2))
        : Array.from({ length: 2 }, () => Math.floor(Math.random() * 2 ** 32));
      return { version: 2, scoreSeed, performanceSeed, previous, voiceMode, automatic, fixed };
    },
    changedLink() {
      if (location.hash === prefix + tracks.at(-1)) return;
      const song = fromURL();
      if (!song) showCurrent();
      return song;
    },
    remember(song, replace = false) {
      const code = encodeSong(song);
      if (code !== tracks.at(-1)) {
        if (replace) tracks.pop();
        tracks.push(code);
        if (tracks.length > limit) tracks.shift();
        save();
      }
      showCurrent();
    },
    previous() {
      if (tracks.length <= 1) return;
      tracks.pop();
      save();
      return decodeSong(tracks.at(-1));
    }
  };
}
