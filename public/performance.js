// Web prototype. Each note uses a body and a faster transient, with one
// additional resonant mode on sustained notes. Share spectra across strikes.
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

  // Position along the string changes which harmonics survive the pluck.
  // For the other players, the transient is a tine, air or a reed attack.
  function instrument(partials, edge, style, bass = false) {
    const position = between(0.16, 0.43) * Math.PI;
    const color = between(0.24, 0.61);
    const string = style === 'snap' || (bass && style === 'ring');
    const sustain = between(0.79, 1.22);
    const stretch = between(0.998, 1.002);
    const rate = between(4.25, 5.38);
    if (string) {
      const decay = bass ? (style === 'ring' ? 0.79 : 0.42) : 0.58;
      return { string, style, bass, position, color, partials, edge, decay: decay * sustain };
    }
    if (style === 'organ') {
      // A sustained drawbar chord with a quieter, slightly drifting rank.
      const drawbars = [1, color, 0.32, 0.16, 0.055, color / 5, 0, 0.08];
      const body = wave(drawbars.map((level, h) => level + (partials[h] ?? 0) * 0.36));
      return { style, body, rank: wave(edge), stretch, attack: 0.024 + 0.09 * color };
    }
    const felt = style === 'ring' && color < 0.41;
    const body = [1], strike = [0.06];
    for (let h = 2; h <= 10; ++h) {
      const mode = Math.sin(h * position) / (Math.sin(position) * h);
      const source = partials[h - 1] ?? 0;
      let partial;
      if (bass) {
        const strength = style === 'reed' ? 0.59 : 0.24;
        partial = strength * (h === 2 ? 1 : mode + 0.6 / h) + source * 0.29;
      } else if (felt) partial = 0.82 / h ** 1.14 + source * 0.23;
      else if (style === 'ring') partial = 0.34 / h ** 1.41 + source * 0.12;
      else if (style === 'swell') partial = (h === 2 ? 0.19 : 0.3 / h) + source * color / h;
      else partial = (h % 2 ? 0.67 : 0.23) / h + source * color * 0.68;
      body.push(partial);
      strike.push((edge[h - 1] ?? 0) * 0.45 + source * 0.3 + mode * 1.7 / Math.sqrt(h));
    }
    const [attack, decay, bend, bite, ring, ratio] = bass ? [0.011, 0.78, 9, 0.24, 0.18, 0]
      : felt ? [0.004, 0.71, 3, 0.53, 0.39, 2.004]
      : style === 'ring' ? [0.008, 0.97, 3, 0.38, 0.54, 4.019]
      : style === 'swell' ? [0.058, 1.54, -20, 0.13, 0.38, 1.005]
      : [0.022, 0.98, -19, 0.34, 0.39, 0.997];
    return { body: wave(body), strike: wave(strike), style, bass, felt,
      attack, decay: decay * sustain, bend, bite, ring, stretch: ratio * stretch, rate };
  }
  let lead, answer, bass, backing, pocket;
  function start(scene) {
    const { generated, leadShape, song } = scene;
    const other = song.motifs[1].shape;
    const edge = generated.lead?.[2] ?? harmonics[scene.lead.edge];
    lead = instrument(generated.lead?.[0] ?? harmonics[leadShape], edge, scene.lead.style);
    const response = scene.lead.style === 'ring' ? 'snap' : scene.lead.style === 'snap' && scene.lead.sustain > 0.22
      ? 'swell' : 'ring';
    answer = instrument(generated.lead?.[1] ?? harmonics[other], edge, response);
    bass = instrument(generated.bass?.[0] ?? harmonics[scene.bass.shape],
      generated.bass?.[1] ?? harmonics[scene.bass.edge], scene.bass.style, true);
    const { feel } = song.groove;
    const comp = feel === 'flow' ? 'roll' : feel === 'offbeat' ? 'offbeat' : choose(random, ['roll', 'chords']);
    const picked = comp !== 'chords' && lead.style !== 'snap' && random() < 0.58;
    // Give low pads to drawbars and turn bright pads into a repeating
    // fingerpicked pattern. The middle register can strum or play keys.
    const fingers = scene.pad.octave === 24;
    const style = scene.pad.octave === 0 ? 'organ' : fingers || picked ? 'snap' : 'ring';
    backing = instrument(harmonics[scene.pad.shapes[0]], harmonics[scene.pad.shapes[1]], style);
    const introBars = scene.pad.chance < 0.33 ? 2 : scene.pad.chance < 0.43 ? 1 : 0;
    pocket = { comp, introBars, snare: between(0.005, 0.02), lead: between(0.004, 0.018), brush: between(0.71, 1.08),
      strum: between(0.007, 0.024), kit: choose(random, feel === 'flow'
        ? ['brush', 'hand', 'stick'] : ['snare', 'brush', 'stick', 'hand']),
      gate: between(0.76, 1.02), reverse: random() < 0.4,
      shaker: scene.bpm < 124 && random() < 0.58, grace: random() < 0.66 };
    if (fingers) {
      const pattern = [0];
      let finger = choose(random, [1, 2]);
      for (let slot = 1; slot < scene.stepsPerBar; slot++) {
        const pulse = scene.meter.pulses.includes(slot);
        if (slot > 1 && !song.groove.chops[slot] && random() > (pulse ? 0.62 : 0.34)) continue;
        pattern[slot] = finger;
        finger = choose(random, [0, 1, 2].filter(i => i !== finger));
      }
      pocket.pattern = pattern;
    }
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

  // One vibrating string. Pluck it at a point along its length, then send
  // that displacement around a lossy delay. A fractional all-pass tunes
  // the loop without rounding the pitch to an integer number of frames.
  function pickString(voice, output, pitch, when, hold, tail, amplitude, accent) {
    const rate = voice.bass ? 16000 : 32000;
    const period = rate / pitch;
    const size = Math.floor(period);
    const fraction = period - size;
    const tune = (1 - fraction) / (1 + fraction);
    const string = new Float32Array(size);
    const { position, partials, edge, color } = voice;
    const pick = position * between(0.86, 1.12) * (voice.bass ? 1 : 0.72);
    const modes = Math.min(22, Math.floor(6800 / pitch));
    // A fixed wooden body responds differently as the notes move past
    // its resonances. Weight each mode once, before the string starts.
    const body = (voice.bass ? 105 : 255) * (0.74 + color * 0.58);
    const resonance = (hz, center) => 1 / (1 + (3.8 * (hz / center - center / hz)) ** 2);
    for (let h = 1; h <= modes; ++h) {
      const strength = Math.sin(h * pick) / (Math.sin(pick) * h ** (voice.bass ? 1.63 : 1.12));
      const tone = (partials[h - 1] ?? 0) * 0.30 + (edge[h - 1] ?? 0) * 0.13;
      const hz = pitch * h;
      const response = 0.89 + 0.24 * resonance(hz, body) + 0.38 * resonance(hz, body * 1.54)
        + color * resonance(hz, body * 3.16);
      const level = (h === 1 ? 1 : (strength + tone) * accent) * response;
      for (let i = 0; i < size; ++i) string[i] += level * Math.sin(2 * Math.PI * h * i / size);
    }

    // The high partials die first. Compensate for losses at the fundamental
    // so the low and high strings sustain for comparable lengths of time.
    const loss = 2 * (1 - Math.cos(2 * Math.PI / period));
    const damping = voice.bass ? 0.46 : 0.18 - 0.23 * color;
    const damper = Math.min(0.24, damping / (pitch * voice.decay * loss));
    const feedback = Math.exp(-1 / (pitch * voice.decay)) / (1 - damper * loss);
    const buffer = audio.createBuffer(1, Math.ceil((hold + tail) * rate), rate);
    const samples = buffer.getChannelData(0);
    let previous = string[size - 1];
    let state = previous * (1 - tune);
    let cursor = 0;
    for (let i = 0; i < samples.length; ++i) {
      const next = cursor + 1 === size ? 0 : cursor + 1;
      const sample = string[cursor];
      samples[i] = sample;
      const filtered = feedback * (sample + damper * (previous + string[next] - 2 * sample));
      string[cursor] = tune * filtered + state;
      state = filtered - tune * string[cursor];
      previous = sample;
      cursor = next;
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.detune.setValueAtTime((voice.bass ? 7 : 11) * accent, when);
    source.detune.setTargetAtTime(0, when, 0.025);
    const volume = audio.createGain();
    volume.gain.setValueAtTime(0, when);
    const peak = amplitude * (voice.bass ? 0.69 : 0.72);
    volume.gain.linearRampToValueAtTime(peak, when + 0.003);
    volume.gain.setValueAtTime(peak, when + hold);
    volume.gain.exponentialRampToValueAtTime(0.00001, when + hold + tail);
    source.connect(volume);
    volume.connect(output);
    source.start(when);
    hitNoise(when, voice.bass ? 780 : 2350, 0.74, 0.088, amplitude * (voice.bass ? 0.36 : 0.50), output);
  }

  function note(voice, output, midi, when, hold, peak, accent = 1) {
    const hz = frequency(midi);
    const touch = between(0.86, 1.25);
    const tail = voice.bass ? 0.11 : Math.min(0.82, 0.32 + hold * 0.51);
    const amplitude = peak * accent * between(0.92, 1.065);
    const pitch = hz * 2 ** (wobble(voice.bass ? 1 : 3) / 1200);
    if (voice.string) return pickString(voice, output, pitch, when, hold, tail, amplitude, accent);
    const attack = Math.min(hold * 0.35, voice.attack * touch);
    if (voice.style === 'organ') {
      resonator(output, voice.body, pitch, when, amplitude * 0.78, attack, hold, 5, 0.22);
      resonator(output, voice.rank, pitch * voice.stretch, when, amplitude * 0.25, attack * 0.65, hold, 2, 0.18);
      return;
    }
    // The upper modes lose energy sooner. Play harder to keep them audible
    // longer. A shared low-pass at the output would dull the next attack too.
    const wood = audio.createBiquadFilter();
    wood.Q.value = -3;
    const edge = voice.bass ? 11 : voice.style === 'reed' ? 5 : 7;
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
    } else if (voice.style === 'ring') {
      // A slightly inharmonic, velocity-sensitive tine fades before the key.
      resonator(wood, null, pitch * voice.stretch, when, amplitude * (voice.felt ? 0.33 : 0.23) * accent, 0.003,
        transient, voice.felt ? 0.21 : 0.27, 0.16);
      resonator(wood, null, pitch * 0.995, when + 0.002, amplitude * 0.27, attack, hold, 0.51, tail);
      if (voice.felt) hitNoise(when, 860, 0.91, 0.096, 0.33 * amplitude, output);
    } else {
      resonator(wood, voice.body, pitch * voice.stretch, when + 0.003,
        amplitude * 0.38, attack, hold, voice.decay * 0.75, tail);
      hitNoise(when, Math.min(4400, hz * 5), 0.96, 0.32, amplitude * 0.23, output, attack);
      if (hold > 0.23) {
        // Vibrato grows only on a held note, after the attack settles.
        const depth = between(6, 15);
        const steps = Math.ceil((hold - 0.14) * 64);
        const vibrato = Float32Array.from({ length: steps + 1 }, (_, i) => {
          const t = (hold - 0.14) * i / steps;
          return depth * Math.min(1, t * 5) * Math.sin(2 * Math.PI * voice.rate * t);
        });
        body.detune.setValueCurveAtTime(vibrato, when + 0.14, hold - 0.14);
      }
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

  function drums(kit, when, kick, snare, hat, duration, open) {
    if (kick) {
      const hz = 28 + kit.kick.pitch * 0.39;
      skin(when, hz * (kit.kick.sweep + 0.94), hz, 0.032, kit.kick.decay + 0.22, 0.203 * kick);
      skin(when, 213, 85, 0.027, 0.082, 0.033 * kick);
      hitNoise(when, 1920, 0.75, 0.047, (0.047 + kit.kick.click) * kick, drumOutput);
    }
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

  function play(scene, section, when, position, duration, pulse) {
    const { song, stepsPerBar: n } = scene;
    const { clock, step, groove } = song;
    const { motif, variation } = section;
    const bar = Math.floor(step / n);
    const energy = section.finale && bar >= 2 ? 3 - bar : section.energy;
    const bassCall = section.bassLead && bar % 2 === 0;
    const head = !bassCall && section.lead[step];
    // Some songs open on the melody and accompaniment alone, others
    // introduce the rhythm section on the very first beat.
    const intro = clock < n * pocket.introBars;
    const pattern = groove.drums[Math.floor(clock / n) % groove.drums.length];
    const kick = !intro && (!position || energy > 0 && pattern.kicks[position]);
    const snare = !intro && energy > 0 && pattern.snares[position];
    const hat = !intro && energy > 0 && (pattern.hats[position] || energy === 3 && scene.bpm < 140);
    const light = energy < 2;
    const ending = position === n - 1 && bar === 3;
    const soft = light ? 0.72 : 1;
    drums(scene.drumSet, when, kick ? position ? between(0.61, 0.79) : energy ? 0.96 : 0.54 : 0,
      snare ? soft * between(0.70, 0.85) : 0, hat ? soft * between(0.57, 0.86) * (pulse ? 0.68 : 1) : 0,
      duration, position === n - 1 && bar % 2);
    if (pocket.shaker && energy >= 2 && !ending && (pulse || energy === 3)) {
      const at = when + 0.52 * duration + wobble(0.008);
      hitNoise(at, 5400, 0.73, 0.124, between(0.011, 0.022), air, 0.024);
    }
    if (energy === 3 && !snare && ending && random() < 0.70) {
      drums(scene.drumSet, when + duration * 0.44, 0, 0.32, 0, duration);
    } else if (energy >= 2 && !pulse && !kick && !snare && !head && random() < 0.21) {
      drums(scene.drumSet, when, 0, 0.23, 0, duration);
    }

    const length = 30 / scene.bpm;
    const base = section.bass[step];
    if (base && ((!intro && energy) || !position)) {
      const gate = (bassCall ? 0.76 : position === 0 ? 1 : 0.8) * pocket.gate;
      const hold = base.spacing * length + (base.spacing % 2 ? duration - length : 0);
      note(bass, low, base.midi, when + between(0.003, 0.011), Math.min(1.32, hold * gate),
        intro ? 0.041 : bassCall ? 0.101 : 0.086, position === 0 ? 1 : bassCall ? 0.92 : 0.75);
    }
    const chord = motif.voicings[bar];
    const span = length * n;
    const comp = energy === 0 ? 'roll' : variation === 2 ? 'chords' : pocket.comp;
    const chordAt = comp === 'offbeat' ? 1 : 0;
    if (pocket.pattern && comp !== 'chords' && (energy >= 2 || section.sparse)) {
      const finger = pocket.pattern[position];
      if (finger !== undefined && (!light || pulse || !head)) {
        const i = pocket.reverse && bar % 2 ? 2 - finger : finger;
        note(backing, keys[i % 2], chord[i], when + 0.009 + wobble(0.005),
          length * (pulse ? 2.9 : 1.92), head ? 0.018 : 0.024, pulse ? 1 : 0.89);
      }
    } else if (position === chordAt) {
      const rake = pocket.strum * between(0.74, 1.24);
      const rolled = comp === 'roll' && backing.style !== 'organ';
      const short = comp === 'offbeat';
      const sustain = short ? length * 0.93 : span * (light ? 0.83 : 0.61);
      chord.forEach((pitch, i) => {
        const finger = pocket.reverse && bar % 2 ? 2 - i : i;
        const delay = rolled ? length * finger * (bar % 2 ? 1 : 0.5) : rake * finger;
        note(backing, keys[i % 2], pitch, when + 0.006 + delay,
          Math.min(2.1, sustain - delay), short ? 0.021 : 0.024, i === 1 ? 0.88 : 1);
      });
    } else if (energy && (!head || comp === 'offbeat') &&
      (position === n - 3 || (energy === 3 && position === n - 1 && bar % 2 && !ending))) {
      const high = bar % 2;
      note(backing, keys[1], chord[high], when + 0.009, duration * 1.21, 0.019);
      if (comp !== 'roll') note(backing, keys[0], chord[high + 1], when + 0.026, duration * 1.18, 0.017);
    }
    if (head && (energy || bar % 2 === 1) && !(section.sparse && bar < 2)) {
      const other = (motif.shape !== scene.lead.shape) !== (bar % 2 === 1 && section.trade);
      const push = head.late ? duration * 0.47 : 0;
      const t = when + push + pocket.lead + wobble(0.006);
      const hold = Math.min(1.48, (head.spacing * length - push) * head.gate);
      const pitch = head.midi + section.transpose;
      const peak = 0.046 * (1 - Math.max(0, pitch - 72) * 0.024);
      const voice = other ? answer : lead;
      const channel = other ? reply : melody;
      const grace = pocket.grace && variation && head.grace && bar % 2 && hold > 0.42 && head.accent > 0.9;
      const turn = grace ? Math.min(0.079, duration * 0.27) : 0;
      if (grace) note(voice, channel, head.grace + section.transpose, t, turn * 0.88, peak, 0.52);
      note(voice, channel, pitch, t + turn, hold - turn, peak, head.accent);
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
      note(backing, keys[i % 2], pitch, when + i * 0.052, common(pitch) ? 2.7 : 0.93, 0.029);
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
    gain.gain.value = 2.15;
    gain.connect(output);
    return createSynth(audio, gain, monitor, random, createWebBand);
  }
};
