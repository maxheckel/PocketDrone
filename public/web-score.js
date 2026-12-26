// Browser arrangement experiment. Only compact note/beat decisions are kept
// per song. Every draw comes from the same score or performance seed as the URL.
const webScore = (() => {
  function settings(previous, random) {
    // Draw all four parameters even when the editor pins some of them.
    const t = random();
    const bpm = t < 0.14 ? minBpm + Math.floor(t / 0.14 * (maxBpm - minBpm + 1))
      : t < 0.79 ? 74 + Math.floor((t - 0.14) / 0.65 * 44)
      : 118 + Math.floor((t - 0.79) / 0.21 * 44);
    const key = Math.floor(random() * names.length);
    function weighted(options, weights, last) {
      const chances = weights.map((weight, i) => weight * (options[i] === last ? 0.55 : 1));
      let roll = random() * chances.reduce((sum, chance) => sum + chance, 0);
      return chances.findIndex(chance => (roll -= chance) < 0);
    }
    const scale = weighted(scaleOptions, [11, 12, 16, 16, 15, 2, 5, 8, 2, 2, 4, 3, 1, 1, 1, 1, 1], previous?.scale);
    const meter = weighted(timeSignatures, [11, 64, 5, 15, 5], previous?.meter);
    return { bpm, key, scale, meter };
  }

  const distance = (a, b) => Math.abs(a - b);
  const interval = (a, b) => ((a - b) % 12 + 12) % 12;
  const range = n => Array.from({ length: n }, (_, i) => i);
  const crowded = (pitch, voicing) => voicing.some(other => distance(pitch, other) === 1);

  // Keep notes in the selected scale. Sparse scales can suggest suspended
  // or open chords even when a conventional third or fifth is missing.
  function chordFor(random, notes, root) {
    const steps = notes.map(note => interval(note, notes[root]));
    const find = order => order.find(semitones => steps.includes(semitones));
    const third = find([3, 4, 5, 2]);
    const fifth = find([7, 8, 9, 10, 5]);
    const core = [...new Set([0, third, fifth].filter(x => x !== undefined))];
    const extras = [10, 11, 9, 2, 5].filter(t => steps.includes(t) && !core.includes(t)
      && core.every(other => distance(other, t) > 1));
    const tones = core.slice();
    if (extras.length && (tones.length < 3 || random() < 0.82)) {
      tones.push(choose(random, extras));
    }
    const degrees = tones.map(t => steps.indexOf(t));
    return { root, degrees, core: degrees.slice(0, core.length),
      quality: Number(fifth === 7) + Number(third === 3 || third === 4) };
  }

  // Score fresh bass movements around the tonic. Prefer common upper voices,
  // clear root movement and a way back home over four unrelated chord rolls.
  function progression(random, notes, palette, main) {
    const roots = range(notes.length);
    const paths = Array.from({ length: 36 }, () => {
      const route = [main ? choose(random, roots.filter(d => d !== 0)) : 0];
      while (route.length < 4) {
        const last = route.at(-1);
        route.push(choose(random, roots.filter(d => d !== last && (route.length !== 3 || d !== route[0]))));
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

  function rhythmSection(random, meter, groove, n, bpm) {
    // Pick a shared feel, then let the players divide up the spaces in it.
    const compound = meter.denominator === 8;
    const feel = bpm >= 158 ? 'half' : choose(random, compound ? ['flow', 'offbeat', 'flow']
      : ['offbeat', 'flow', 'straight', bpm > 108 ? 'half' : 'offbeat']);
    const half = feel === 'half';
    const backbeats = half && n >= 8 ? [meter.pulses[Math.floor(meter.pulses.length / 2)]] : meter.backbeats;
    const offbeats = range(n).filter(i => !meter.pulses.includes(i));
    const secondary = meter.secondaryKick ?? (n === 8 ? 4 : n - 2);
    const pickup = choose(random, offbeats.filter(i => i < n - 1 && i !== secondary));
    const anchor = half ? 0 : feel === 'offbeat'
      ? bestOf(offbeats, i => -distance(i, secondary) + random()) : secondary;
    groove.feel = feel;
    groove.swing = compound ? 0 : (feel === 'offbeat' ? 0.09 + random() * 0.14 : random() * 0.085);
    groove.drums = range(4).map(part => {
      const kicks = range(n).map(i => i === 0 || (i === anchor && !backbeats.includes(i)));
      if (part % 2 && (feel !== 'flow' || random() < 0.5)) kicks[pickup] = true;
      if (part === 3 && random() < 0.46) kicks[n - 1] = true;
      const snares = range(n).map(i => backbeats.includes(i));
      const hats = range(n).map(i => {
        const pulse = meter.pulses.includes(i);
        const chance = half ? (pulse ? 0.91 : 0.13) : feel === 'offbeat' ? (pulse ? 0.49 : 1)
          : feel === 'flow' ? (pulse ? 0.90 : 0.45) : 0.88;
        return random() < chance;
      });
      return { kicks, snares, hats };
    });
    return { pickup, anchor };
  }

  // Give each call a characteristic pickup, rest or run. Keep the little
  // sixteenth-note pushes the same when another player repeats the call.
  function call(random, beats, n, bpm) {
    const slots = beats.slice();
    const spaces = range(n - 1).filter(i => !slots.includes(i));
    if (bpm >= 168 && slots.length > 3) slots.splice(2, 1);
    else if (bpm < 124 && random() < 0.42) {
      slots.push(choose(random, spaces));
      slots.sort((a, b) => a - b);
    } else if (slots.at(-1) < n - 2 && random() < 0.46) {
      for (let i = 0; i < slots.length; ++i) ++slots[i];
    }
    const relaxed = slots.filter((p, i) => i && slots[i + 1] !== p + 1);
    const late = bpm <= 140 && relaxed.length && random() < 0.54 ? choose(random, relaxed) : -1;
    return { slots, late, leap: choose(random, [2, 2, 3, 3, 4, 5, 5, 7]) };
  }

  function write(random, { tonic, scale, meter, bpm, stepsPerBar: n, groove, count, rhythm, leadShape, answer }) {
    const { notes } = scale;
    const palette = notes.map((_, degree) => chordFor(random, notes, degree));
    const main = progression(random, notes, palette);
    const contrast = progression(random, notes, palette, main);
    const { pickup, anchor } = rhythmSection(random, meter, groove, n, bpm);
    const center = 62 + Math.floor(random() * 11);
    const pool = range(24).map(i => i + center - 11).filter(midi => notes.includes(interval(midi, tonic)));
    const degree = pitch => notes.indexOf(interval(pitch, tonic));
    const stable = (pitch, chord) => chord.degrees.includes(degree(pitch));
    const bassCenter = 36 + Math.round(random() * 5);
    const bassAt = (d, near) => {
      const note = tonic + notes[d];
      return bestOf([note - 24, note - 12, note, note + 12].filter(midi => midi >= 30 && midi <= 51),
        midi => -distance(midi, near) - 0.34 * distance(midi, bassCenter));
    };
    const contour = choose(random, [-1, 1]);
    const opening = call(random, rhythm, n, bpm);
    function phrase(index, hook) {
      const roots = index < 2 ? main : index === 2 ? contrast
        : index === 3 ? [...main.slice(2), ...main.slice(0, 2)] : [...contrast.slice(2), ...contrast.slice(0, 2)];
      const changes = roots.map(root => palette[root]);
      const melodyCenter = center + (index === 0 ? 0 : choose(random, [-4, -2, 3, 5]));
      const head = index < 2 ? opening : call(random, hookRhythm(random, meter, n, groove, bpm), n, bpm);
      const landing = choose(random, [0, 1, 2]);
      const answerAt = [landing];
      if (random() < 0.78) answerAt.push(choose(random, [n - 4, n - 3, n - 2].filter(p => p > landing)));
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
        const walk = bar % 2 === 1 && random() < 0.67;
        const slots = new Set([0]);
        if (anchor && (groove.feel !== 'flow' || bar % 2 === 0)) slots.add(anchor);
        if (bar % 2 && (anchor || random() < 0.67)) slots.add(pickup);
        if (walk) slots.add(n - 1);
        const bassSteps = [...slots].sort((a, b) => a - b);
        bassSteps.forEach((pos, i) => {
          let midi = rootMidi;
          if (pos && walk && pos === n - 1) {
            const next = bassAt(roots[(bar + 1) % 4], rootMidi);
            const candidates = notes.map((_, d) => bassAt(d, next));
            midi = bestOf(candidates, m => -distance(distance(m, next), 2)
              - 0.3 * distance(m, rootMidi) - 2 * (m === rootMidi) + random());
          } else if (pos && random() < 0.62) {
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
      const sparse = !first && !last && energy < 3 && random() < 0.42;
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

  return { settings, write, arrange, sing };
})();
