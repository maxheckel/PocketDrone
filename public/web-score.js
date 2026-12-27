// Style numbers are stored in song links. House keeps its original slot and
// random draws. Scale indices follow scaleOptions, meter weights follow timeSignatures.
// color controls chord extensions, vamp favors short repeating progressions.
const musicStyles = [
  { id: 'deep', chill: 54, name: 'Deep house', gain: 0.74, tempo: [112, 124], scales: [0, 1, 2, 3, 4, 4, 9], meters: [1, 93, 2, 3, 1],
    color: 1, vamp: 0.66, center: 63,
    lead: ['tine', 'mallet', 'pluck', 'keys', 'flute', 'marimba'], answer: ['bell', 'organ', 'velvet', 'shimmer'],
    bass: ['sub', 'round', 'rubber', 'fmBass'], chords: ['tine', 'pad', 'keys', 'choir', 'shimmerPad'] },
  { id: 'garage', chill: 27, name: 'UK garage', gain: 0.81, tempo: [126, 138], scales: [1, 1, 3, 4, 4, 7, 10], meters: [1, 93, 1, 4, 1],
    color: 0.89, vamp: 0.74, center: 67,
    lead: ['pulse', 'bell', 'organ', 'mallet', 'steel'], answer: ['tine', 'pluck', 'brass', 'flute', 'crystal'],
    bass: ['round', 'sub', 'rubber', 'slap', 'bassPulse', 'fmBass'], chords: ['organ', 'tine', 'keys', 'brass', 'marimba'] },
  { id: 'techno', chill: 12, name: 'Techno', gain: 0.81, tempo: [125, 145], scales: [1, 3, 3, 4, 5, 11, 13], meters: [1, 91, 4, 1, 3],
    color: 0.07, vamp: 1, center: 58,
    lead: ['pluck', 'pulse', 'vowel', 'mallet', 'brass'], answer: ['bell', 'saw', 'organ', 'reed', 'crystal'],
    bass: ['round', 'bassPulse', 'growl', 'slap', 'fmBass'], chords: ['pluck', 'pulse', 'mallet', 'marimba'] },
  { id: 'breaks', chill: 18, name: 'Breakbeat', gain: 0.83, tempo: [116, 139], scales: [1, 3, 4, 5, 7, 10], meters: [2, 85, 4, 4, 5],
    color: 0.36, vamp: 0.76, center: 62,
    lead: ['saw', 'pulse', 'brass', 'reed', 'harp', 'crystal'], answer: ['pluck', 'steel', 'vowel', 'mallet'],
    bass: ['reese', 'slap', 'growl', 'rubber', 'fmBass'], chords: ['saw', 'organ', 'brass', 'keys'] },
  { id: 'down', chill: 76, name: 'Downtempo', gain: 1.09, tempo: [60, 95], scales: [0, 1, 2, 3, 4, 6, 11, 12], meters: [11, 62, 4, 18, 5],
    color: 0.94, vamp: 0.37, center: 64,
    lead: ['bell', 'tine', 'harp', 'flute', 'keys', 'marimba'], answer: ['pad', 'pluck', 'velvet', 'mallet', 'shimmer', 'crystal'],
    bass: ['sub', 'round', 'slap'], chords: ['pad', 'choir', 'shimmer', 'keys', 'shimmerPad'] },
  { id: 'trance', chill: 22, name: 'Trance', gain: 0.73, tempo: [132, 148], scales: [2, 2, 3, 3, 4, 6, 8], meters: [1, 91, 1, 6, 1],
    color: 0.28, vamp: 0.08, center: 69,
    lead: ['stack', 'saw', 'shimmer', 'brass', 'crystal'], answer: ['pluck', 'stack', 'bell', 'vowel'],
    bass: ['sub', 'bassPulse', 'rubber', 'fmBass'], chords: ['pluck', 'harp', 'pulse', 'marimba'] },
  { id: 'synthwave', chill: 42, name: 'Synthwave', gain: 0.76, tempo: [85, 116], scales: [0, 1, 2, 3, 3, 4, 7, 8], meters: [4, 84, 2, 8, 2],
    color: 0.42, vamp: 0.17, center: 65,
    lead: ['stack', 'pulse', 'brass', 'vowel', 'crystal'], answer: ['saw', 'bell', 'keys', 'velvet'],
    bass: ['bassPulse', 'reese', 'slap', 'round', 'fmBass'], chords: ['pad', 'stack', 'choir', 'shimmer', 'shimmerPad'] },
  { id: 'house', chill: 26, name: 'House', gain: 0.71, tempo: [117, 134], scales: [0, 1, 2, 3, 3, 4, 5], meters: [1, 94, 1, 2, 2],
    color: 0.52, vamp: 0.56, center: 64,
    lead: ['saw', 'bell', 'organ', 'harp', 'pulse', 'marimba'], answer: ['saw', 'tine', 'velvet', 'mallet', 'brass', 'crystal'],
    bass: ['sub', 'round', 'rubber', 'slap', 'bassPulse', 'fmBass'], chords: ['saw', 'organ', 'keys', 'pluck'] },
  { id: 'dnb', chill: 24, name: 'Drum & bass', gain: 0.84, tempo: [162, 180], scales: [1, 2, 3, 3, 4, 6, 9], meters: [1, 92, 1, 4, 2],
    color: 0.88, vamp: 0.41, center: 66,
    lead: ['tine', 'pluck', 'organ', 'flute', 'shimmer'], answer: ['bell', 'pad', 'vowel', 'harp', 'crystal'],
    bass: ['reese', 'growl', 'sub', 'bassPulse', 'fmBass'], chords: ['pad', 'tine', 'choir', 'shimmer', 'shimmerPad'] },
  { id: 'acid', chill: 13, name: 'Acid house', gain: 1.03, tempo: [121, 136], scales: [1, 1, 3, 4, 5, 7, 10], meters: [1, 93, 2, 2, 2],
    color: 0.11, vamp: 0.98, center: 62,
    lead: ['pulse', 'saw', 'organ', 'brass', 'marimba'], answer: ['tine', 'bell', 'steel', 'vowel'],
    bass: ['acid', 'squelch'], chords: ['organ', 'pluck', 'reed', 'keys'] }
];

// The rhythm and harmony still come from the chosen style. On quieter
// songs, substitute gentler instruments for some of its usual players.
const mellowVoices = {
  lead: ['tine', 'flute', 'keys', 'harp', 'velvet', 'mallet', 'marimba'],
  answer: ['shimmer', 'velvet', 'bell', 'organ', 'flute', 'tine', 'keys'],
  bass: ['round', 'sub', 'rubber', 'fmBass'],
  chords: ['pad', 'keys', 'shimmerPad', 'choir', 'organ', 'shimmer']
};

const webScore = (() => {
  function settings(previous, random, fixed) {
    // Keep the unpinned choice available for Reset to auto. The same rolls
    // then pick the band's tempo, scale and meter even if any is overridden.
    const style = choose(random, range(musicStyles.length).filter(i => i !== previous?.style));
    const band = musicStyles[fixed?.style ?? style];
    const t = random();
    const [lo, hi] = band.tempo;
    const bpm = lo + Math.floor(t * (hi - lo + 1));
    const key = Math.floor(random() * names.length);
    // Occasional outside choices keep even the less familiar scales in play.
    const scales = random() < 0.13 ? range(scaleOptions.length) : band.scales;
    const scale = choose(random, scales.filter(i => i !== scaleOptions.indexOf(previous?.scale)));
    let roll = random() * 100;
    const meter = band.meters.findIndex(weight => (roll -= weight) < 0);
    return { bpm, key, scale, meter, style };
  }

  const distance = (a, b) => Math.abs(a - b);
  const interval = (a, b) => ((a - b) % 12 + 12) % 12;
  const range = n => Array.from({ length: n }, (_, i) => i);
  const crowded = (pitch, voicing) => voicing.some(other => distance(pitch, other) === 1);

  // Keep notes in the selected scale. Sparse scales can suggest suspended
  // or open chords even when a conventional third or fifth is missing.
  function chordFor(random, notes, root, band) {
    const steps = notes.map(note => interval(note, notes[root]));
    const find = order => order.find(semitones => steps.includes(semitones));
    const third = find([3, 4, 5, 2]);
    const fifth = find([7, 8, 9, 10, 5]);
    const core = [...new Set([0, third, fifth].filter(x => x !== undefined))];
    const extras = [10, 11, 9, 2, 5].filter(t => steps.includes(t) && !core.includes(t)
      && core.every(other => distance(other, t) > 1));
    const tones = core.slice();
    if (extras.length && (tones.length < 3 || random() < band.color)) {
      tones.push(choose(random, extras));
    }
    const degrees = tones.map(t => steps.indexOf(t));
    return { root, degrees, core: degrees.slice(0, core.length),
      quality: Number(fifth === 7) + Number(third === 3 || third === 4) };
  }

  // Score fresh bass movements around the tonic. Prefer common upper voices,
  // clear root movement and a way back home over four unrelated chord rolls.
  function progression(random, notes, palette, band, main) {
    const roots = range(notes.length);
    const vamp = !main && random() < band.vamp;
    const paths = Array.from({ length: 36 }, () => {
      const route = [main ? choose(random, roots.filter(d => d !== 0)) : 0];
      while (route.length < 4) {
        const last = route.at(-1);
        route.push(choose(random, roots.filter(d => d !== last && (route.length !== 3 || d !== route[0]))));
      }
      if (vamp) {
        // Keep the bass circling around a short harmonic loop.
        const away = route[1];
        route[1] = random() < 0.5 ? 0 : away;
        route[2] = route[1] === 0 ? away : 0;
        route[3] = random() < 0.68 ? away : route[3];
      }
      return route;
    });
    return bestOf(paths, route => {
      let score = random() * 4.5 + new Set(route).size * 1.7;
      if (main) score += route.reduce((sum, d, i) => sum + (main[i] !== d), 0);
      for (const [i, root] of route.entries()) {
        const to = route[(i + 1) % route.length];
        const step = distance(notes[root], notes[to]);
        const move = Math.min(step, 12 - step);
        const common = palette[root].degrees.filter(d => palette[to].degrees.includes(d)).length;
        score += 1.25 * palette[root].quality + Math.min(2, common) * 0.58;
        score += move === 5 ? 1 : move === 6 ? -2 : move === 1 ? -1 : 0;
        if (band.id === 'deep' || band.id === 'down') score += 1.5 * common;
        if (band.id === 'trance' || band.id === 'synthwave') {
          score += 1.8 * (move === 2 || move === 5) + (i === 3 && interval(notes[to], notes[root]) === 5 ? 3 : 0);
        }
        if (band.id === 'techno' || band.id === 'acid') score += 3 * (root === 0) + (move <= 3 ? 1 : 0);
      }
      return score;
    });
  }

  // Three fingers move to nearby notes instead of jumping between root
  // positions. The bass supplies the root, leaving room for 6ths, 7ths and 9ths.
  function voiceChord(tonic, notes, chord, previous) {
    const pitches = range(21).map(i => 49 + i).filter(midi =>
      chord.degrees.some(d => interval(midi, tonic) === notes[d]));
    const choices = [];
    for (const a of pitches) for (const b of pitches) for (const c of pitches) {
      if (b - a < 3 || c - b < 2 || c - a > 15 || c - a < 6) continue;
      choices.push([a, b, c]);
    }
    return bestOf(choices, pitches => {
      const classes = pitches.map(midi => interval(midi, tonic));
      const thirds = classes.includes(notes[chord.core[1]]);
      const color = classes.includes(notes[chord.degrees.at(-1)]);
      return 4 * new Set(classes).size + 3 * thirds + 2 * color
        - pitches.reduce((sum, pitch, i) => sum + distance(pitch, previous[i]) * 0.6, 0)
        - 0.33 * distance(pitches[1], 60) - 0.16 * distance(pitches[2] - pitches[0], 10);
    });
  }

  function bassRhythm(id, meter, groove, bar, n, anchor, pickup, random) {
    const odd = bar % 2;
    const slots = new Set([0]);
    const add = i => slots.add(i);
    const offbeats = [...meter.pulses.slice(1), n].map(i => i - 1);
    switch (id) {
      case 'house':
      case 'trance':
        // The downbeat root still guides the drone and singer. The synth
        // enters between kicks, with a rolling subdivision in trance.
        offbeats.forEach(add);
        break;
      case 'deep':
        add(offbeats[0]);
        add(offbeats.at(-2));
        if (odd) add(n - 1);
        break;
      case 'garage':
        add(pickup);
        add(anchor);
        if (odd) add(n - 1);
        break;
      case 'breaks':
        groove.drums[bar].kicks.forEach((hit, i) => { if (hit) add(i); });
        add(pickup);
        break;
      case 'down':
        if (odd || random() < 0.36) add(anchor);
        break;
      case 'dnb':
        // Long sub notes straddle the quick break. Answer the second kick.
        add(odd ? pickup : Math.min(n - 1, anchor + 1));
        break;
      case 'synthwave':
        range(n).forEach(add);
        break;
      case 'techno':
        for (let i = 1; i < n; i++) if ((i + bar * n) % 3 !== groove.bellOffset % 3) add(i);
        break;
      case 'acid':
        // Leave a hole in the sequence for the answer. The chosen accents
        // and slides recur across phrases, even as the roots move.
        for (let i = 1; i < n; i++) {
          if (i === (odd ? anchor : pickup)) continue;
          if (groove.bass[i] !== undefined || groove.chops[i] || (i % 2 && random() < 0.47)) add(i);
        }
        break;
    }
    const walk = odd && random() < (id === 'down' || id === 'techno' ? 0.18 : 0.44);
    if (walk) add(n - 1);
    return { steps: [...slots].sort((a, b) => a - b), walk };
  }

  // Give each call a characteristic pickup, rest or run. Keep the little
  // sixteenth-note pushes the same when another player repeats the call.
  function call(random, beats, n, bpm, id) {
    const slots = beats.slice();
    const spaces = range(n - 1).filter(i => !slots.includes(i));
    if (bpm >= 168 && slots.length > 3) slots.splice(2, 1);
    else if (bpm < 124 && random() < 0.42) {
      slots.push(choose(random, spaces));
      slots.sort((a, b) => a - b);
    } else if (slots.at(-1) < n - 2 && random() < 0.46) {
      for (let i = 0; i < slots.length; ++i) ++slots[i];
    }
    if (['down', 'deep', 'techno', 'acid', 'dnb'].includes(id)) {
      if (slots.length > 3) slots.splice(2, slots.length - 3);
    } else if (id === 'trance' || id === 'synthwave') {
      const run = range(n - 1).filter(i => !slots.includes(i));
      if (bpm < 155 && run.length && random() < 0.64) {
        slots.push(choose(random, run));
        slots.sort((a, b) => a - b);
      }
    }
    const relaxed = slots.filter((p, i) => i && slots[i + 1] !== p + 1);
    const rigid = ['techno', 'acid', 'trance', 'synthwave'].includes(id);
    const late = !rigid && bpm <= 140 && relaxed.length && random() < 0.54 ? choose(random, relaxed) : -1;
    const leaps = id === 'trance' || id === 'synthwave' ? [3, 4, 5, 7, 7]
      : id === 'techno' || id === 'acid' ? [1, 2, 2, 3] : [2, 2, 3, 3, 4, 5, 5, 7];
    return { slots, late, leap: choose(random, leaps) };
  }

  function write(random, { tonic, scale, meter, bpm, stepsPerBar: n, groove, count, rhythm, leadShape, answer, style }) {
    const { notes } = scale;
    const band = musicStyles[style];
    const { id } = band;
    groove.id = id;
    const palette = notes.map((_, degree) => chordFor(random, notes, degree, band));
    const main = progression(random, notes, palette, band);
    const contrast = progression(random, notes, palette, band, main);
    const { pickup, anchor } = styleDrums.write(id, random, meter, groove, n, bpm);
    // Use the fractional part of the register roll so the score, voice
    // selection and duration of a saved seed keep their original draws.
    const register = random() * 9;
    const [lo, hi] = band.tempo;
    const pace = Math.max(-1, Math.min(1, (lo + hi - 2 * bpm) / (hi - lo)));
    groove.chill = (register % 1) * 100 < band.chill + 10 * pace;
    groove.middle = meter.pulses[Math.floor(meter.pulses.length / 2)];
    const center = band.center + Math.floor(register) - 3;
    const pool = range(24).map(i => i + center - 11)
      .filter(midi => midi >= 51 && midi <= 83 && notes.includes(interval(midi, tonic)));
    const degree = pitch => notes.indexOf(interval(pitch, tonic));
    const stable = (pitch, chord) => chord.degrees.includes(degree(pitch));
    const bassCenter = (['deep', 'garage', 'dnb', 'house', 'down'].includes(id) ? 32 : 36) + Math.round(random() * 5);
    const bassAt = (d, near) => {
      const note = tonic + notes[d];
      return bestOf([note - 24, note - 12, note, note + 12].filter(midi => midi >= 30 && midi <= 51),
        midi => -distance(midi, near) - 0.34 * distance(midi, bassCenter));
    };
    const contour = choose(random, [-1, 1]);
    const opening = call(random, rhythm, n, bpm, id);
    function phrase(index, hook) {
      const roots = index < 2 ? main : index === 2 ? contrast
        : index === 3 ? [...main.slice(2), ...main.slice(0, 2)] : [...contrast.slice(2), ...contrast.slice(0, 2)];
      const changes = roots.map(root => palette[root]);
      const melodyCenter = center + (index === 0 ? 0 : choose(random, [-4, -2, 3, 5]));
      const head = index < 2 ? opening : call(random, hookRhythm(random, meter, n, groove, bpm), n, bpm, id);
      const landing = choose(random, [0, 1, 2]);
      const answerAt = [landing];
      const density = id === 'techno' || id === 'acid' ? 0.28 : id === 'down' || id === 'dnb' ? 0.50 : 0.84;
      if (random() < density) answerAt.push(choose(random, [n - 4, n - 3, n - 2].filter(p => p > landing)));
      if ((id === 'trance' || id === 'synthwave') && answerAt.length === 2 && answerAt[1] - landing > 2) {
        answerAt.splice(1, 0, landing + 2);
      }
      const length = n * 4;
      const lead = new Array(length);
      const bass = new Array(length);
      const voicings = [];
      let previous = melodyCenter, direction = 0, previousBass = bassCenter;
      for (let bar = 0; bar < 4; ++bar) {
        const chord = changes[bar];
        const root = chord.root;
        voicings.push(voiceChord(tonic, notes, chord, voicings.at(-1) ?? [54, 60, 65]));
        const rootMidi = bassAt(root, previousBass);
        const { walk, steps: bassSteps } = bassRhythm(id, meter, groove, bar, n, anchor, pickup, random);
        bassSteps.forEach((pos, i) => {
          let midi = rootMidi;
          if (pos && walk && pos === n - 1) {
            const next = bassAt(roots[(bar + 1) % 4], rootMidi);
            const candidates = notes.map((_, d) => bassAt(d, next));
            midi = bestOf(candidates, m => -distance(distance(m, next), 2)
              - 0.3 * distance(m, rootMidi) - 2 * (m === rootMidi) + random());
          } else if (pos && id === 'synthwave') {
            // Keep octave pulses in the bass register, with occasional fifths.
            if (pos % 2) midi += midi <= 39 ? 12 : midi >= 42 ? -12 : 0;
            else if (bar % 2 && pos === anchor) midi = bassAt(chord.core.at(-1), rootMidi);
          } else if (pos && id === 'acid') {
            const role = groove.bass[pos] ?? groove.chops[pos]?.role ?? 0;
            midi = bassAt(chord.core[role % chord.core.length], rootMidi);
            if (role === 1 && midi <= 39) midi += 12;
          } else if (pos && random() < (['garage', 'breaks'].includes(id) ? 0.53 : 0.21)) {
            midi = bassAt(choose(random, chord.core.slice(1)), rootMidi);
          }
          bass[n * bar + pos] = { midi, degree: degree(midi), spacing: (bassSteps[i + 1] ?? n) - pos };
          previousBass = midi;
        });

        // Two bars ask a question. Repeat the opening gesture and give it a
        // new landing. Leave space for the chord, singer and pickup into bar 1.
        const beats = bar % 2 ? answerAt : head.slots;
        for (const [i, pos] of beats.entries()) {
          const closing = bar % 2 && i === beats.length - 1;
          const late = !(bar % 2) && pos === head.late;
          const strong = (!late && meter.pulses.includes(pos)) || !i || closing;
          const repeat = bar === 2 && i < 2 ? lead[pos].midi : bar === 0 ? hook?.[i] : undefined;
          const spacing = (beats[i + 1] ?? (bar % 2 ? n - 1 : n)) - pos;
          const clashes = pitch => spacing > 1 && crowded(pitch, voicings[bar]);
          const candidates = pool.filter(midi => !strong || stable(midi, chord));
          const shape = (index < 2 ? contour : -contour) * (bar % 2 ? -1 : 1);
          const midi = bestOf(candidates, pitch => {
            const motion = pitch - previous;
            const step = Math.abs(motion);
            const turn = direction * motion < 0;
            const openingInterval = i === 1 && bar % 2 === 0;
            let value = random() * 5 - 0.34 * distance(melodyCenter, pitch);
            if (openingInterval) value -= 2.1 * distance(step, head.leap);
            else value -= Math.max(0, step - 4) * 1.7;
            if (stable(pitch, chord)) value += 1.8;
            if (!bar && !i && stable(pitch, changes[2])) value += 3.5;
            if (i || bar) {
              if (!openingInterval && step > 0 && step <= 3) value += 2.6;
              if (turn) value += Math.abs(direction) > 3 ? 2.5 : 0.5;
              if (Math.sign(motion) === shape) value += 2;
              if (i >= 2 && pitch === lead[n * bar + beats[i - 2]].midi) value -= 1.65;
              if (step === 1 && !stable(pitch, chord)) value -= 1;
            }
            if (pitch === previous) value -= i === 1 ? 5 : 1.5;
            if (closing && bar === 3 && stable(pitch, changes[0])) value += 3;
            if (clashes(pitch)) value -= 12;
            return value;
          });
          const quote = repeat && (bar === 0 ||
            (stable(repeat, chord) && !clashes(repeat) && distance(repeat, previous) <= 7));
          const played = quote ? repeat : midi;
          const grace = pool.findLast(pitch => pitch < played && pitch >= played - 3);
          lead[n * bar + pos] = { midi: played, degree: degree(played), spacing, late, grace,
            accent: (closing ? 0.83 : !i ? 1 : strong ? 0.9 : 0.72) * (0.93 + random() * 0.13),
            gate: closing ? 1.03 : spacing > 1 ? 0.78 + random() * 0.24 : 0.77 + random() * 0.29 };
          direction = played - previous;
          previous = played;
        }
      }
      const line = lead.filter(Boolean).map(note => note.midi);
      let lift = Math.max(...line) <= 70 ? 12 : Math.min(...line) >= 66 ? -12 : 0;
      if (lift && lead.some(({ midi, spacing }, i) =>
        spacing > 1 && crowded(midi + lift, voicings[Math.floor(i / n)]))) lift = 0;
      return { length, lead, bass, voicings, lift, chords: changes.map(chord => chord.degrees.slice(1)),
        shape: index === 0 || (index > 1 && random() < 0.5) ? leadShape : answer, returns: 0 };
    }
    // Listen across the bar lines too. Pick a theme that returns cleanly to
    // the start, recovers from leaps and has two related but distinct halves.
    function evaluate(motif) {
      const line = motif.lead.filter(Boolean).map(note => note.midi);
      const span = Math.max(...line) - Math.min(...line);
      let score = random() * 3 - Math.max(0, span - 12) - Math.max(0, 5 - span);
      for (let i = 0; i < line.length; i++) {
        const motion = line[i] - line.at(i - 1);
        const before = line.at(i - 1) - line.at(i - 2);
        score -= Math.max(0, Math.abs(motion) - 7) * 2;
        if (Math.abs(before) >= 5 && Math.abs(motion) <= 3 && before * motion < 0) score += 1;
        if (motion === 0) score -= before === 0 ? 4 : 0.55;
        if (line[i] === line.at(i - 2) && line.at(i - 1) === line.at(i - 3)) score -= 2;
      }
      if (line.at(-1) === line[line.length / 2 - 1]) score -= 1.5;
      return score - 0.65 * Math.max(0, distance(line[0], line.at(-1)) - 4);
    }
    const theme = bestOf(range(4).map(() => phrase(0)), evaluate);
    const hook = opening.slots.slice(0, 2).map(slot => theme.lead[slot].midi);
    return [theme, phrase(1, hook), ...range(count - 2).map(i => phrase(i + 2))];
  }

  // Write fresh answers against this motif's harmony. Only change the
  // current performance, so the theme can still return exactly as written.
  function improvise(motif, scale, transpose, random) {
    const n = motif.length / 4;
    const line = motif.lead.slice();
    const tonic = motif.bass[0].midi - scale.notes[motif.bass[0].degree];
    for (const bar of [1, 3]) {
      const start = bar * n;
      const call = line.slice(start - n, start).filter(Boolean);
      const degrees = [motif.bass[start].degree, ...motif.chords[bar]];
      const pool = range(26).map(i => 54 + i - transpose)
        .filter(midi => degrees.some(d => scale.notes[d] === interval(midi, tonic)));
      let previous = call.at(-1).midi;
      const aim = call[0].midi;
      const slots = [choose(random, [0, 1, 2]), n - choose(random, [2, 3])];
      if (slots[1] - slots[0] >= 4 && random() < 0.54) slots.splice(1, 0, slots[0] + 2);
      for (let i = start; i < start + n; ++i) delete line[i];
      for (const [i, pos] of slots.entries()) {
        const midi = bestOf(pool, pitch => random() * 4 - 0.38 * distance(aim, pitch)
          - 1.8 * Math.max(0, distance(previous, pitch) - 4) - 3.2 * (previous === pitch)
          - 12 * crowded(pitch + transpose, motif.voicings[bar]));
        const spacing = (slots[i + 1] ?? n) - pos;
        line[start + pos] = { midi, degree: scale.notes.indexOf(interval(midi, tonic)),
          spacing, gate: i === slots.length - 1 ? 0.81 : 0.69, accent: i === 0 ? 0.95 : 0.76 };
        previous = midi;
      }
    }
    return line;
  }

  // The bass takes the rhythm and contour of the call while the lead
  // sits out. Keep the roots and leave the answering bars recognizable.
  function bassFeature(motif, scale, random) {
    const n = motif.length / 4;
    const bass = motif.bass.slice();
    const tonic = bass[0].midi - scale.notes[bass[0].degree];
    for (const bar of [0, 2]) {
      const start = bar * n;
      const root = bass[start];
      const chord = [root.degree, ...motif.chords[bar]];
      const call = motif.lead.slice(start, start + n);
      const pool = range(22).map(i => 30 + i)
        .filter(pitch => chord.some(d => interval(pitch, tonic) === scale.notes[d]));
      let previous = root.midi;
      let origin = call.find(Boolean).midi;
      let last = start;
      bass[start] = { ...root, spacing: n };
      for (let i = 1; i < n; ++i) {
        delete bass[start + i];
        if (!call[i]) continue;
        const target = call[i].midi - origin;
        const midi = bestOf(pool, pitch => random() * 2 - distance(pitch - previous, target)
          - Math.max(0, distance(pitch, previous) - 6) - 3 * (pitch === previous));
        bass[last].spacing = start + i - last;
        bass[start + i] = { midi, degree: scale.notes.indexOf(interval(midi, tonic)), spacing: n - i };
        last = start + i;
        previous = midi;
        origin = call[i].midi;
      }
    }
    return bass;
  }

  function arrange(motifs, octave, scale, groove, random, remaining = Infinity) {
    const [theme, ...others] = motifs;
    const first = theme.returns === 0;
    const order = first ? [theme, others.shift(), theme] : [others.shift(), theme];
    while (others.length) order.push(...others.splice(Math.floor(random() * others.length), 1));
    // Leave room for the rhythm section to build on a repeating figure.
    const build = ['deep', 'techno', 'house', 'trance', 'acid'].includes(groove.id);
    const refrain = ['breaks', 'dnb', 'synthwave'].includes(groove.id);
    if (build) order.splice(1, 0, order[0]);
    if (refrain && order.length >= 4) order.splice(-1, 0, theme);
    if (!first) {
      if (random() < 0.55) order.push(order.at(-1));
      if (random() < 0.4) order.push(choose(random, motifs.slice(1)));
    }
    const finalPass = remaining <= order.length + 1;
    if (finalPass) order.length = Math.max(0, remaining - 1);
    order.push(theme);
    const breakAt = first ? order.indexOf(motifs[2]) : 2 + Math.floor(random() * (order.length - 3));
    const stripped = first || random() < 0.45;
    return order.map((motif, index) => {
      const last = index === order.length - 1;
      const finale = finalPass && last;
      const variation = motif.returns++ % 4;
      const energy = finale ? 2 : index === 0 ? 1 : last ? 3
        : index === breakAt ? (stripped ? 0 : 1) : index === 2 && first ? 3 : 2;
      const transpose = !finale && variation && random() < 0.45 ? motif.lift : 0;
      const trade = !finale && variation > 0 && random() < 0.55;
      const sparse = first && build && index === 0
        || (!first && !last && energy < 3 && random() < (['techno', 'acid', 'down'].includes(groove.id) ? 0.67 : 0.33));
      const solo = !first && !last && (index === 0 || random() < 0.42);
      const lead = solo ? improvise(motif, scale, transpose, random) : motif.lead;
      const bassLead = !first && !last && index === 0 && variation % 2 === 1;
      const bass = bassLead ? bassFeature(motif, scale, random) : motif.bass;
      return { motif, lead, bass, bassLead, octave, variation, energy, transpose, trade, sparse, finale };
    });
  }

  // Follow the chord under each stressed vowel. A single singer has a small
  // comfortable range, even if the melody jumps between octaves.
  function sing(scene, offsets) {
    const { song, stepsPerBar: n, singer } = scene;
    const center = 47 + singer.register * 10;
    let previous = center;
    return offsets.map((seconds, i) => {
      const step = song.step + Math.floor(seconds * scene.bpm / 30);
      const bar = Math.floor(step / n);
      const section = song.sections[song.section + Math.floor(bar / 4)] ?? song.sections.at(-1);
      const { voicings, bass } = section.motif;
      const begin = (bar % 4) * n;
      const chord = [bass[begin].midi, ...voicings[bar % 4]];
      const line = section.lead.slice(begin, begin + n).find(Boolean).midi;
      const low = Math.round(center - 7);
      const pitches = range(15).map(j => low + j).filter(pitch => chord.some(note => interval(pitch, note) === 0));
      previous = bestOf(pitches, pitch => {
        const step = distance(previous, pitch);
        const target = i === offsets.length - 1 ? chord[0] : line;
        return 2.2 * (interval(pitch, target) === 0) - 0.4 * distance(center, pitch)
          - Math.max(0, step - 3) * 1.25 - Number(step === 0);
      });
      return frequency(previous);
    });
  }

  // Give one gesture a little more weight for this song. A separate random
  // stream keeps its entrances independent of how many oscillators played.
  function flourishes(scene) {
    const { stepsPerBar: n, song, meter, scale, tonic } = scene;
    const { chill, id } = song.groove;
    const random = cityRandom((scene.lengthRoll * 2 ** 32) ^ 0x6ae1d8b3);
    const rhythm = cityRandom((scene.lengthRoll * 2 ** 32) ^ 0x213b1e5f);
    const favorites = {
      deep: 'duet', house: 'walk', down: 'duet', garage: 'answer', trance: 'cascade',
      acid: 'walk', techno: 'break', dnb: 'answer', breaks: 'break', synthwave: 'cascade'
    };
    const kinds = ['cascade', 'duet', 'answer', 'walk'];
    if (!chill) kinds.push('break');
    const favorite = !chill && random() < .5 ? favorites[id] : choose(random, kinds);
    const weighted = [...kinds, favorite, favorite];
    const hook = song.motifs[0].lead.filter(Boolean).slice(0, 3).map(note => note.midi);
    const bassScale = range(22).map(i => i + 30).filter(m => scale.notes.includes(interval(m, tonic)));
    let next = random() < .5 ? 2 : 3;
    let previous;

    return function plan(section, bar, singing) {
      const now = song.clock / n;
      if (now < next || singing || section.finale || !section.energy ||
          (section.bassLead && bar % 2 === 0) || (section.sparse && bar < 2)) return;

      const options = weighted.filter(k => k !== previous && (bar < 3 || k !== 'walk'));
      const kind = choose(random, options);
      const reverse = random() < .5;
      const short = chill || random() < .28;
      const start = bar * n;
      const part = section.lead.slice(start, start + n);
      const notes = new Array(n);
      const chord = section.motif.voicings[bar];
      const tones = range(35).map(i => 50 + i).filter(m => chord.some(p => interval(m, p) === 0));
      const cut = kind === 'break' ? meter.pulses.at(-1) : n - 3;
      if (kind === 'walk') {
        // Approach the next root by scale steps. Reverse the approach near
        // the end of the bass register instead of wrapping an octave.
        const target = bassScale.indexOf(section.bass[start + n].midi);
        const count = short ? 2 : 3;
        let from = reverse ? 1 : -1;
        if (!bassScale[target + count * from]) from = -from;
        for (let i = count; i; --i) notes[i === count ? cut : n - i] = bassScale[target + i * from];
      } else if (kind === 'duet') {
        // Harmonize the outside notes of the call in the opposite voice.
        // Keep the harmony clear of the melody, including across octaves.
        const attacks = part.flatMap((head, i) => [i]);
        let last;
        for (const i of new Set([attacks[0], attacks.at(-1)])) {
          const pitch = part[i].midi + section.transpose;
          const choices = tones.filter(m => [3, 4, 5, 7, 8, 9].includes(distance(m, pitch)));
          const harmony = bestOf(choices, m => -distance(m, pitch + (reverse ? -5 : 5))
            - (last ? .25 * distance(last, m) + 4 * Number(m === last) : 0));
          if (harmony) notes[i] = last = harmony;
        }
        if (!last) return;
      } else if (kind === 'cascade') {
        const high = tones.filter(m => m >= 61 && m <= 82);
        const first = Math.floor(random() * (high.length - 2));
        const run = high.length < 3 ? chord.map(p => p + 12) : high.slice(first, first + 3);
        if (reverse) run.reverse();
        notes[cut] = run[0];
        if (!short) notes[cut + 1] = run[1];
        notes[n - 1] = run[2];
      } else if (kind === 'answer') {
        // Recast the opening interval against the chord we are on now.
        const choices = tones.filter(m => m >= 60 && m <= 79);
        const first = choose(random, choices.filter(m => m >= 63 && m <= 75));
        let last = notes[cut] = first;
        for (const i of short ? [2] : [1, 2]) {
          const target = first + (hook[i] - hook[0]) * (reverse ? -1 : 1);
          notes[cut + i] = last = bestOf(choices, m => -distance(m, target)
            - 6 * Number(m === last) - Math.max(0, distance(m, last) - 7));
        }
      } else {
        notes[n - 1] = choose(random, tones.filter(m => m >= 60 && m <= 75));
      }
      next = now + (chill ? 5 : 3) + Math.floor(random() * (chill ? 5 : 4));
      previous = kind;
      // Syncopate one attack, leaving the pickup into the downbeat intact.
      const late = !chill && scene.bpm < 161 && kind !== 'duet' && kind !== 'break' && rhythm() < .55
        ? (notes[n - 2] && rhythm() < .55 ? n - 2 : cut) : -1;
      return { kind, notes, cut, late };
    };
  }

  return { settings, write, arrange, sing, flourishes };
})();
