// Web prototype. Reuse each part's spectrum while varying its envelope,
// tuning and filter on the audio clock.
function createWebBand(audio, { mixOutput, effects, space, drumOutput, random, noiseSource, wave }) {
  const between = (lo, hi) => lo + (hi - lo) * random();
  const wobble = width => (random() + random() - 1) * width;
  function send(source, output, amount) {
    const node = audio.createGain();
    node.gain.value = amount;
    source.connect(node);
    node.connect(output);
  }
  function channel(frequency, pan, room, echo) {
    const filter = audio.createBiquadFilter();
    filter.frequency.value = frequency;
    filter.Q.value = -4;
    const side = audio.createStereoPanner();
    side.pan.value = pan;
    filter.connect(side);
    side.connect(effects.input);
    if (room) send(side, space.room, room);
    if (echo) send(side, space.delay, echo);
    return filter;
  }

  const vocal = channel(3400, 0.05, 1.76, 0.42);
  const drone = channel(830, 0, 0.34, 0);
  const melody = channel(3950, -0.09, 1.15, 0.52);
  const reply = channel(3650, 0.24, 1.08, 0.49);
  const keys = [channel(3100, -0.47, 0.79, 0), channel(3100, 0.46, 0.79, 0)];
  const low = audio.createBiquadFilter();
  low.frequency.value = 1130;
  low.Q.value = -5;
  low.connect(mixOutput);
  const air = audio.createStereoPanner();
  air.pan.value = 0.29;
  air.connect(drumOutput);

  // Local oscillators only. Keep one spectrum per part, then shape individual
  // notes with the sequencer's pitch slides, pulse accents and filter motion.
  function instrument(partials, edge, style, bass = false) {
    const position = between(0.16, 0.43) * Math.PI;
    const color = between(0.24, 0.61);
    const sustain = between(0.79, 1.22);
    const stretch = between(0.998, 1.002);
    // Retain the per-instrument draw for House so links replay their original performances.
    const brightness = between(0.72, 1.24);
    if (['round', 'pluck', 'pulse', 'pad', 'stack', 'acid', 'reese'].includes(style)) {
      const width = 0.18 + color * 0.5;
      const partial = h => {
        const pulse = Math.sin(h * Math.PI * width) / Math.sin(Math.PI * width);
        const slope = style === 'round' ? 2.1 : style === 'pad' ? 1.42 : 0.92;
        const level = style === 'pulse' || (style === 'acid' && width < 0.37)
          ? pulse : 1 + color * Math.cos(h * position);
        return level / h ** slope + 0.18 * (partials[h - 1] || 0);
      };
      const spectrum = Array.from({ length: bass ? 32 : 18 }, (_, i) => i ? partial(i + 1) : 1);
      const body = wave(spectrum);
      const widthCents = (style === 'reese' ? 17 : style === 'stack' ? 9 : 5) * sustain;
      return { style, body, bass, color, sustain, widthCents, brightness, electronic: true };
    }
    if (style === 'sub') {
      const body = wave([1, 0.12 + color * 0.35, 0.14, (partials[3] ?? 0) * 0.12]);
      return { style, bass, body, attack: 0.011, decay: 1.15 * sustain };
    }
    if (style === 'organ') {
      // A sustained drawbar chord with a quieter, slightly drifting rank.
      const drawbars = [1, color, 0.32, 0.16, 0.055, color / 5, 0, 0.08];
      const body = wave(drawbars.map((level, h) => level + (partials[h] ?? 0) * 0.36));
      return { style, body, rank: wave(edge), stretch, attack: 0.024 + 0.09 * color };
    }
    const key = style === 'tine' || style === 'bell';
    const body = [1], strike = [0.06];
    for (let h = 2; h <= 10; ++h) {
      const mode = Math.sin(h * position) / (Math.sin(position) * h);
      const source = partials[h - 1] ?? 0;
      let partial;
      if (style === 'saw') partial = (1 + color) / h + source * 0.25;
      else if (bass) partial = 0.59 * (h === 2 ? 1 : mode + 0.6 / h) + source * 0.29;
      else partial = 0.34 / h ** 1.41 + source * 0.12;
      body.push(partial);
      strike.push((edge[h - 1] ?? 0) * 0.45 + source * 0.3 + mode * 1.7 / Math.sqrt(h));
    }
    const [attack, decay, bend, bite, ring, ratio] =
      style === 'saw' ? [0.006, 0.44, 0, 0.25, 0.16, 1.008]
      : style === 'bell' ? [0.005, 0.42, 2, 0.26, 0.37, 2.98]
      : bass ? [0.011, 0.78, 9, 0.24, 0.18, 0]
      : [0.008, 0.97, 3, 0.38, 0.54, 4.019];
    return { body: wave(body), strike: wave(strike), style, bass, key,
      attack, decay: decay * sustain, bend, bite, ring, stretch: ratio * stretch };
  }

  let lead, answer, bass, backing, pocket, kit, comp;
  function start(scene) {
    const { generated, leadShape, song } = scene;
    const profile = musicStyles[scene.style];
    const { id } = profile;
    // A fixed trim per ensemble keeps skips even without riding the dynamics.
    mixOutput.gain.value = 2.15 * profile.gain;
    const other = song.motifs[1].shape;
    const edge = generated.lead?.[2] ?? harmonics[scene.lead.edge];
    const mainVoice = choose(random, profile.lead);
    const otherVoice = choose(random, profile.answer.filter(style => style !== mainVoice));
    lead = instrument(generated.lead?.[0] ?? harmonics[leadShape], edge, mainVoice);
    answer = instrument(generated.lead?.[1] ?? harmonics[other], edge, otherVoice);
    bass = instrument(generated.bass?.[0] ?? harmonics[scene.bass.shape],
      generated.bass?.[1] ?? harmonics[scene.bass.edge], choose(random, profile.bass), true);
    backing = instrument(harmonics[scene.pad.shapes[0]], harmonics[scene.pad.shapes[1]],
      choose(random, profile.chords));
    if (id === 'deep' || id === 'down') {
      melody.frequency.value = 2240;
      reply.frequency.value = 1960;
      keys.forEach(key => key.frequency.value = 1570);
    }
    if (id === 'acid') low.frequency.value = 3300;
    if (id === 'breaks' || id === 'dnb') low.frequency.value = 1460;
    // A kick can open a pocket in the chords without turning down the
    // melody, ambience or percussion. House keeps its original dry routing.
    comp = id === 'house' ? keys : keys.map(key => {
      const gain = audio.createGain();
      gain.connect(key);
      return gain;
    });
    const introBars = id === 'down' && scene.pad.chance < 0.39 ? 1 : 0;
    pocket = { introBars, snare: between(0.005, 0.02), lead: between(0.004, 0.018), brush: between(0.71, 1.08),
      spread: between(0.004, 0.011), gate: between(0.78, 1.01), reverse: random() < 0.4,
      grace: random() < 0.66, pattern: accompaniment(id, scene) };
    pocket.duck = id === 'trance' ? 0.74 : id === 'synthwave' || id === 'deep' ? 0.52 : 0.28;
    pocket.cycle = [4, 8, 16][song.groove.turnBars - 2];
    pocket.kit = song.groove.drumVoice;
    kit = { drums, skin, hitNoise, drumOutput, air, between, wobble };
  }

  function hitNoise(when, frequency, resonance, duration, peak, output, rise = 0.0025) {
    const src = noiseSource();
    const band = audio.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = frequency;
    band.Q.value = resonance;
    const amp = audio.createGain();
    amp.gain.setValueAtTime(0, when);
    amp.gain.linearRampToValueAtTime(peak, when + Math.min(rise, duration / 3));
    amp.gain.exponentialRampToValueAtTime(0.00001, when + duration);
    src.connect(band);
    band.connect(amp);
    amp.connect(output);
    src.start(when, random() * (1 - duration), duration);
  }

  function resonator(output, wave, hz, when, peak, attack, hold, decay, release) {
    const osc = audio.createOscillator();
    if (wave) osc.setPeriodicWave(wave);
    osc.frequency.value = hz;
    const env = audio.createGain();
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(peak, when + attack);
    env.gain.exponentialRampToValueAtTime(Math.max(0.00002, peak * Math.exp(-(hold - attack) / decay)), when + hold);
    env.gain.exponentialRampToValueAtTime(0.00001, when + hold + release);
    osc.connect(env);
    env.connect(output);
    osc.start(when);
    osc.stop(when + hold + release);
    return osc;
  }

  // A resonant envelope gives each step its own articulation. The bass
  // sweeps through a longer cycle, even while its pitches repeat.
  function synthNote(voice, output, pitch, when, hold, amplitude, accent, motion, from) {
    const { body, style, sustain, color, widthCents } = voice;
    const acid = style === 'acid', pad = style === 'pad', reese = style === 'reese';
    const pluck = style === 'pluck', wide = pad || reese || style === 'stack';
    const attack = Math.min(hold * 0.3, pad ? 0.13 : reese ? 0.035 : wide ? 0.018 : 0.005);
    const decay = sustain * (pad ? 3.7 : reese ? 2 : pluck ? 0.19 : acid ? 0.24 : 0.72);
    const tail = pad ? 0.85 : voice.bass ? 0.083 : pluck ? 0.26 : 0.34;
    const filter = audio.createBiquadFilter();
    filter.Q.value = acid ? 4.7 + color * 4.6 : pluck ? 3.6 : voice.bass ? 0.5 : -2;
    const top = voice.brightness * (acid ? 320 + 1920 * motion * accent ** 2
      : reese ? 310 + motion * 870 : pitch * (2.5 + (pluck ? 11 : 6) * motion + color));
    const bottom = acid ? 140 + motion * 230 : pitch * (pad ? 2.8 : reese ? 4.1 : 1.65);
    const opened = when + attack;
    filter.frequency.setValueAtTime(Math.min(top, pitch * 2), when);
    filter.frequency.exponentialRampToValueAtTime(Math.min(9800, top), opened);
    filter.frequency.exponentialRampToValueAtTime(bottom, opened + Math.min(hold, decay * 0.9));
    filter.connect(output);
    const peak = amplitude * (reese ? 0.95 : wide ? 0.78 : acid ? 0.88 : 1);
    function layer(detune, level) {
      const osc = resonator(filter, body, pitch, when, peak * level, attack, hold, decay, tail);
      if (from !== undefined) {
        osc.frequency.setValueAtTime(frequency(from), when);
        osc.frequency.exponentialRampToValueAtTime(pitch, when + Math.min(0.093, hold * 0.57));
      }
      osc.detune.value = detune;
    }
    layer(0, 1);
    if (wide) {
      layer(widthCents, 0.45);
      layer(-widthCents, 0.45);
    }
  }

  function note(voice, output, midi, when, hold, peak, accent = 1, motion = 0.5, from) {
    const hz = frequency(midi);
    const touch = between(0.86, 1.25);
    const tail = voice.bass ? 0.11 : Math.min(0.82, 0.32 + hold * 0.51);
    const amplitude = peak * accent * between(0.92, 1.065);
    const pitch = hz * 2 ** (wobble(voice.bass ? 1 : 3) / 1200);
    if (voice.electronic) return synthNote(voice, output, pitch, when, hold, amplitude, accent, motion, from);
    const attack = Math.min(hold * 0.35, voice.attack * touch);
    if (voice.style === 'sub') {
      const sub = resonator(output, voice.body, pitch, when, amplitude * 0.88, attack, hold, voice.decay, tail);
      sub.detune.setValueAtTime(74 * accent, when);
      sub.detune.setTargetAtTime(0, when, 0.024);
      return;
    }
    if (voice.style === 'organ') {
      resonator(output, voice.body, pitch, when, amplitude * 0.78, attack, hold, 5, 0.22);
      resonator(output, voice.rank, pitch * voice.stretch, when, amplitude * 0.25, attack * 0.65, hold, 2, 0.18);
      return;
    }
    // The upper modes lose energy sooner. Play harder to keep them audible
    // longer. A shared low-pass at the output would dull the next attack too.
    const wood = audio.createBiquadFilter();
    wood.Q.value = -3;
    const edge = voice.bass ? 11 : voice.style === 'saw' ? 12 : 7;
    wood.frequency.setValueAtTime(pitch * edge * accent, when);
    wood.frequency.exponentialRampToValueAtTime(pitch * (voice.bass ? 2.55 : 1.95),
      when + hold * 0.74 + tail * 0.24);
    wood.connect(output);
    const body = resonator(wood, voice.body, pitch, when, amplitude, attack, hold, voice.decay, tail);
    body.detune.setValueAtTime(voice.bend * accent, when);
    body.detune.linearRampToValueAtTime(0, when + Math.min(hold, 0.073));
    const transient = Math.min(hold + tail, voice.ring);
    resonator(wood, voice.strike, pitch * 1.003, when, amplitude * accent * voice.bite,
      attack * 0.71, transient * 0.82, transient * 0.20, transient * 0.18);

    if (voice.bass) {
      hitNoise(when, 750, 0.85, 0.075, amplitude * 0.24, output);
    } else if (voice.key) {
      // A slightly inharmonic, velocity-sensitive tine fades before the key.
      resonator(wood, null, pitch * voice.stretch, when, amplitude * 0.23 * accent, 0.003,
        transient, 0.27, 0.16);
      resonator(wood, null, pitch * 0.995, when + 0.002, amplitude * 0.27, attack, hold, 0.51, tail);
    } else {
      resonator(wood, voice.body, pitch * voice.stretch, when + 0.003,
        amplitude * 0.38, attack, hold, voice.decay * 0.75, tail);
      hitNoise(when, Math.min(4400, hz * 5), 0.96, 0.32, amplitude * 0.23, output, attack);
    }
  }

  // Keep the kit entirely dry. Short pitch transients model the drum head,
  // and a separate noise burst supplies the beater, wires and brushed hats.
  function skin(when, from, to, pitchTime, length, peak) {
    const source = audio.createOscillator();
    const env = audio.createGain();
    source.frequency.setValueAtTime(from, when);
    source.frequency.exponentialRampToValueAtTime(to, when + pitchTime);
    env.gain.setValueAtTime(0, when);
    env.gain.linearRampToValueAtTime(peak, when + 0.002);
    env.gain.exponentialRampToValueAtTime(0.00001, when + length);
    source.connect(env);
    env.connect(drumOutput);
    source.start(when);
    source.stop(when + length);
  }

  function drums(kit, when, snare, hat, duration, open) {
    if (snare) {
      const at = when + pocket.snare + wobble(0.004);
      const hz = (90 + kit.snare.tone * 0.37) * between(0.97, 1.03);
      if (pocket.kit === 'hand') {
        // Two modes of a skin drum and the palm leaving the head.
        skin(at, hz * 1.46, hz * 1.18, 0.022, 0.295, snare * 0.083);
        skin(at, hz * 2.26, hz * 2.05, 0.012, 0.137, snare * 0.041);
        hitNoise(at, 1220, 1.4, 0.107, 0.12 * snare, drumOutput);
        hitNoise(at, 2900, 1, 0.067, 0.068 * snare, drumOutput);
      } else if (pocket.kit === 'brush') {
        skin(at, hz * 1.23, hz, 0.025, 0.179, 0.052 * snare);
        hitNoise(at, 1460, 0.85, 0.16, 0.134 * snare, drumOutput, 0.006);
        hitNoise(at, 3200, 1.1, 0.37, 0.042 * snare, drumOutput, 0.032);
      } else if (pocket.kit === 'stick') {
        skin(at, hz * 2.42, hz * 2.15, 0.018, 0.095, snare * 0.063);
        skin(at, hz * 4.12, hz * 3.92, 0.012, 0.059, snare * 0.031);
        hitNoise(at, 2350, 1.1, 0.096, 0.08 * snare, drumOutput);
      } else {
        skin(at, hz * 1.25, hz, 0.033, 0.209, snare * (0.052 + kit.snare.body * 0.57));
        skin(at, hz * 1.79, hz * 1.63, 0.024, 0.113, snare * 0.029);
        hitNoise(at, 980 + kit.snare.cutoff * 0.32, 0.72, 0.166, 0.082 * snare, drumOutput);
        hitNoise(at + 0.004, 3390, 0.74, kit.snare.decay + 0.197, kit.snare.noise * 0.81 * snare, drumOutput, 0.009);
      }
    }
    if (hat) {
      const at = when + between(0.002, 0.011);
      const hz = kit.hat.cutoff * between(0.91, 1.07);
      const decay = Math.min(duration * 1.08, open ? 0.32 : kit.hat.decay * between(3.1, 5.2));
      hitNoise(at, hz, 1.1, decay, 0.052 * pocket.brush * hat, air, 0.005);
      hitNoise(at + 0.012, hz * 0.85, 0.57, decay, 0.029 * hat, air, 0.015);
    }
  }

  // Write two bars of attacks, then replay them against changing chords.
  function accompaniment(id, { stepsPerBar: n, meter, song }) {
    const { pulses } = meter;
    const middle = pulses[Math.floor(pulses.length / 2)];
    const first = choose(random, [0, 2]);
    return Array.from({ length: 2 }, (_, bar) => {
      const rhythm = new Array(n);
      const hit = (i, length, level, part = 'chord') => {
        rhythm[i] = { length, level, part };
      };
      let finger = first;
      for (let i = 0; i < n; i++) {
        const up = pulses.includes((i + 1) % n);
        const chop = song.groove.chops[i];
        switch (id) {
          case 'house':
            if (up && (i === pulses[1] - 1 || random() < 0.79)) hit(i, 0.82, 0.029);
            break;
          case 'deep':
            if (i === 1 || i === middle + bar || (up && chop)) hit(i, up ? 2.3 : 1.1, 0.024);
            break;
          case 'garage':
            if (chop || (up && random() < 0.68)) {
              hit(i, 0.54, 0.032, 'pair');
              rhythm[i].late = chop?.late;
            }
            break;
          case 'techno':
            if ((i + bar * n) % 3 === song.groove.direction || chop) {
              hit(i, 0.63, 0.041, 'step');
              rhythm[i].finger = chop?.role ?? first;
            }
            break;
          case 'breaks':
            if (i === (bar ? 0 : 1) || (up && chop)) hit(i, 0.92, 0.032);
            break;
          case 'down':
            if (!i) hit(i, n * 0.89, 0.022, 'roll');
            if (bar && i === n - 2) hit(i, 1.72, 0.017, 'pair');
            break;
          case 'trance':
            // A different arpeggio for each song. Keep the same contour on
            // every harmony change and fill in sixteenths as the track lifts.
            hit(i, 0.8, 0.034, 'step');
            rhythm[i].finger = finger;
            finger = (finger + (random() < 0.69 ? 1 : 2)) % 3;
            break;
          case 'synthwave':
            if (!i) hit(i, n * 0.91, 0.021);
            else if (up && bar && chop) hit(i, 0.95, 0.017, 'pair');
            break;
          case 'dnb':
            if (i === (bar ? 1 : 0)) hit(i, n * 0.72, 0.023);
            if (i === n - 2 && bar) hit(i, 1.26, 0.02, 'pair');
            break;
          case 'acid':
            if (up && (i === n - 1 || random() < 0.32)) hit(i, 0.69, 0.024, 'pair');
            break;
        }
      }
      return rhythm;
    });
  }

  function accompany(section, bar, position, when, length, energy, id, duration, motion) {
    const strike = pocket.pattern[bar % 2][position];
    if (!strike) return;
    const { part, finger, level } = strike;
    const { motif, variation } = section;
    const chord = motif.voicings[bar];
    const strength = level * (energy === 3 ? 1.1 : energy === 0 ? 0.83 : 1);
    if (part === 'step') {
      const index = pocket.reverse && variation === 2 ? 2 - finger : finger;
      note(backing, comp[position % 2], chord[index], when, duration * strike.length, strength, 1, motion);
      if (id === 'trance' && energy >= 2 && length >= 0.16) {
        const next = (index + 1 + Number(pocket.reverse)) % 3;
        note(backing, comp[1 - position % 2], chord[next], when + duration / 2, duration * 0.42,
          strength * 0.82, 0.9, motion);
      }
      return;
    }
    const pair = (bar + variation) % 2;
    const pitches = part === 'pair' ? chord.slice(pair, pair + 2) : chord;
    const up = pocket.reverse !== Boolean(position % 2);
    const spread = part === 'roll' ? Math.min(length * 0.26, 0.092)
      : id === 'house' ? 0.004 : pocket.spread;
    const start = when + between(0.004, 0.011) + (strike.late ? duration * 0.49 : 0);
    pitches.forEach((pitch, i) => {
      const delay = spread * (up ? pitches.length - 1 - i : i);
      const hold = Math.max(0.04, Math.min(3.6, length * strike.length - delay));
      note(backing, comp[i % 2], pitch, start + delay, hold, strength, i === 1 ? 0.9 : 1, motion);
    });
  }

  function play(scene, section, when, position, duration, pulse) {
    const { song, stepsPerBar: n } = scene;
    const { clock, step, groove } = song;
    const { motif, variation } = section;
    const { id } = groove;
    const bar = Math.floor(step / n);
    const energy = section.finale && bar >= 2 ? 3 - bar : section.energy;
    const bassCall = section.bassLead && bar % 2 === 0;
    const head = !bassCall && section.lead[step];
    // Some songs open on the melody and accompaniment alone, others
    // introduce the rhythm section on the very first beat.
    const intro = clock < n * pocket.introBars;
    const ending = position === n - 1 && bar === 3;
    const { kick, snare } = styleDrums.play(id, kit,
      { scene, when, position, duration, pulse, bar, energy, intro, ending });
    const length = 30 / scene.bpm;
    const base = section.bass[step];
    if (kick && comp !== keys) {
      // Duck the backing only, using the actual kick pattern and swung step.
      for (const node of comp) {
        node.gain.setValueAtTime(1, when);
        node.gain.linearRampToValueAtTime(1 - pocket.duck, when + 0.009);
        node.gain.linearRampToValueAtTime(1, when + duration * 0.94);
      }
    }
    const phase = clock / (pocket.cycle * n);
    const motion = 0.42 + 0.12 * energy - 0.32 * Math.cos(2 * Math.PI * phase);
    const offbeat = id === 'house' || id === 'trance' || id === 'deep';
    const skipRoot = offbeat && !position && energy && !bassCall;
    if (base && !skipRoot && ((!intro && energy) || !position)) {
      const rolling = id === 'acid' || id === 'techno' || id === 'synthwave';
      const gate = bassCall ? 0.76 : rolling ? 0.70 : id === 'dnb' ? 0.98 :
        (position === 0 ? 1 : 0.8) * pocket.gate;
      const hold = base.spacing * length + (base.spacing % 2 ? duration - length : 0);
      const level = intro ? 0.045 : bassCall ? 0.10 : offbeat ? 0.105 :
        id === 'breaks' || id === 'synthwave' ? 0.099 : 0.086;
      const accent = !position || offbeat || bassCall || groove.chops[position] ? 0.94 : id === 'acid' ? 0.66 : 0.79;
      const slide = (id === 'acid' || id === 'dnb') && position && groove.chops[position]?.late;
      const from = slide ? pocket.lastBass : undefined;
      note(bass, low, base.midi, when + between(0.003, 0.011), Math.min(1.6, hold * gate), level,
        accent, motion, from);
      pocket.lastBass = base.midi;
      if (id === 'acid' && energy >= 2 && groove.chops[position] && !bassCall && !slide) {
        note(bass, low, base.midi, when + duration * 0.52, duration * 0.33, level, 0.62, motion);
      }
    }
    accompany(section, bar, position, when, length, energy, id, duration, motion);
    if (head && (energy || bar % 2 === 1) && !(section.sparse && bar < 2)) {
      const other = (motif.shape !== scene.lead.shape) !== (bar % 2 === 1 && section.trade);
      const push = head.late ? duration * 0.47 : 0;
      const t = when + push + pocket.lead + wobble(0.006);
      const span = head.spacing * length + (head.spacing % 2 ? duration - length : 0);
      const gate = id === 'acid' || id === 'techno' ? 0.37 :
        id === 'garage' || id === 'house' || id === 'breaks' ? 0.62 : 0.97;
      const hold = Math.min(1.66, (span - push) * head.gate * gate);
      const pitch = head.midi + section.transpose;
      const level = id === 'acid' ? 0.034 : id === 'techno' ? 0.027 : id === 'down' ? 0.04 : 0.035;
      const peak = level * (1 - Math.max(0, pitch - 72) * 0.024);
      const voice = other ? answer : lead;
      const channel = other ? reply : melody;
      const grace = pocket.grace && variation && head.grace && bar % 2 && hold > 0.42 && head.accent > 0.9;
      const turn = grace ? Math.min(0.079, duration * 0.27, hold * 0.4) : 0;
      if (grace) note(voice, channel, head.grace + section.transpose, t, turn * 0.88, peak, 0.52);
      note(voice, channel, pitch, t + turn, hold - turn, peak, head.accent, motion);
    }
    return { kick, snare };
  }

  function finish(scene, when, next) {
    const home = scene.song.motifs[0];
    const incoming = next.song.motifs[0];
    const targets = [incoming.bass[0].midi, ...incoming.voicings[0]];
    const common = pitch => targets.some(note => (pitch - note) % 12 === 0);
    note(bass, low, home.bass[0].midi, when, 0.92, 0.079);
    home.voicings[0].forEach((pitch, i) => {
      note(backing, comp[i % 2], pitch, when + i * 0.052, common(pitch) ? 2.7 : 0.93, 0.029);
    });
    // When the two chords have no common tone, use a note from the
    // incoming chord that still belongs to this song's scale if possible.
    const bridge = home.voicings[0].find(common)
      ?? incoming.voicings[0].find(pitch => scene.scale.notes.includes((pitch - scene.tonic) % 12))
      ?? incoming.voicings[0][1];
    note(answer, reply, bridge, when + 0.95, 2.7, 0.037);
  }

  return { start, play, finish, drone, vocal, arrange: webScore.arrange, sing: webScore.sing };
}

const webComposer = {
  phraseBars: 4,
  randomSongSettings: webScore.settings,
  randomScene(previous, start, mode, random, fixed) {
    return randomScene(previous, start, mode, random, fixed, webScore);
  },
  createSynth(audio, output, monitor, random) {
    const gain = audio.createGain();
    gain.connect(output);
    return createSynth(audio, gain, monitor, random, createWebBand);
  }
};
