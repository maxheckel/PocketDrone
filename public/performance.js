// Web prototype. Reuse each part's spectrum while varying its envelope,
// tuning and filter on the audio clock.
// Only lead, reply and keys pass through this stage. The echo is a send
// from the two soloists so a held chord can't fill up all three taps.
function createWebEffects(audio, input, output) {
  const music = audio.createGain();
  const pan = audio.createStereoPanner();
  music.connect(pan);
  pan.connect(input);

  function tap(source, delay, cutoff, level, side) {
    const line = audio.createDelay(delay);
    const tone = audio.createBiquadFilter();
    tone.frequency.value = cutoff;
    tone.Q.value = -4;
    const gain = audio.createGain();
    gain.gain.value = level;
    const stereo = audio.createStereoPanner();
    stereo.pan.value = side;
    source.connect(line);
    line.connect(tone);
    tone.connect(gain);
    gain.connect(stereo);
    stereo.connect(output);
    return { tone, time: line.delayTime, mix: gain.gain };
  }

  // Fixed size, progressively darker taps. Only the input is faded,
  // allowing the last notes to finish after the send closes.
  const dotted = audio.createGain();
  dotted.gain.value = 0;
  const taps = [];
  let source = dotted;
  for (const [i, level] of [.12, .07, .04].entries()) {
    const echo = tap(source, .6, 2900 - i * 490, level, i === 1 ? .66 : -.66);
    taps.push(echo.time);
    source = echo.tone;
  }
  const chorus = [-1, 1].map(side => tap(music, .03, 3700, 0, side * .86));

  function play(kind, when, duration, depth, reverse, bpm, ramp) {
    if (kind === 'dotted') {
      const spacing = .75 * (bpm < 80 ? 30 : 60) / bpm;
      for (const time of taps) time.value = spacing;
      ramp(dotted.gain, 0, 1.62);
      return;
    }
    // Use audio-clock curves instead of running free oscillators. This
    // keeps the motion repeatable, including after pausing or skipping.
    const cycles = Math.max(1, Math.round(duration / (kind === 'chorus' ? 4.9 : 3.2)));
    const curve = fn => Float32Array.from({ length: cycles * 96 + 1 }, (_, i) => {
      const phase = (reverse ? -1 : 1) * 2 * Math.PI * i / 96;
      const edge = Math.min(1, i / 24, (cycles * 96 - i) / 24);
      return fn(phase, edge * depth);
    });
    if (kind === 'chorus') {
      ramp(music.gain, 1, -.23);
      chorus.forEach(({ time, mix }, i) => {
        ramp(mix, 0, .32);
        time.setValueCurveAtTime(curve(t => .014 + .006 * i + (i ? -1 : 1) * .0015 * Math.sin(t)), when, duration);
      });
    } else {
      pan.pan.setValueCurveAtTime(curve((t, amount) => .64 * amount * Math.sin(t)), when, duration);
      music.gain.setValueCurveAtTime(curve((t, amount) => 1 - .13 * amount * (1 - Math.cos(2 * t))), when, duration);
    }
  }
  return { music, dotted, play };
}

function createWebBand(audio, { mixOutput, effects, space, drumOutput, random, noiseSource, wave }) {
  const between = (lo, hi) => lo + (hi - lo) * random();
  const wobble = width => (random() + random() - 1) * width;
  function send(source, output, amount) {
    const node = audio.createGain();
    node.gain.value = amount;
    source.connect(node);
    node.connect(output);
  }
  function channel(frequency, pan, room, echo, route = 'lead') {
    const filter = audio.createBiquadFilter();
    filter.frequency.value = frequency;
    filter.Q.value = -4;
    const side = audio.createStereoPanner();
    side.pan.value = pan;
    filter.connect(side);
    side.connect(route === 'ambient' ? effects.input : effects.music);
    if (route === 'lead') side.connect(effects.dotted);
    if (room) send(side, space.room, room);
    if (echo) send(side, space.delay, echo);
    return filter;
  }

  const vocal = channel(3400, 0.05, 1.76, 0.42, 'ambient');
  const drone = channel(830, 0, 0.34, 0, 'ambient');
  const melody = channel(5800, -0.16, 1.30, 0.59);
  const reply = channel(5400, 0.24, 1.23, 0.54);
  const overtones = [channel(6700, 0.39, 1.54, 0.68), channel(6300, -0.35, 1.45, 0.62)];
  const keys = [channel(3100, -0.47, 0.79, 0, 'keys'), channel(3100, 0.46, 0.79, 0, 'keys')];
  const low = audio.createBiquadFilter();
  low.frequency.value = 1130;
  low.Q.value = -5;
  low.connect(mixOutput);
  const air = audio.createStereoPanner();
  air.pan.value = 0.29;
  air.connect(drumOutput);

  let lead, answer, bass, backing, pocket, kit, comp;
  function start(scene) {
    const { generated, leadShape, song } = scene;
    const profile = musicStyles[scene.style];
    const { id } = profile;
    // A fixed trim per ensemble keeps skips even without riding the dynamics.
    mixOutput.gain.value = 2.15 * profile.gain;
    const other = song.motifs[1].shape;
    const edge = generated.lead?.[2] ?? harmonics[scene.lead.edge];
    const { chill } = song.groove;
    const pool = part => chill && (part === 'chords' || random() < .72) ? mellowVoices[part] : profile[part];
    const mainVoice = choose(random, pool('lead'));
    const otherVoice = choose(random, voices.contrast(pool('answer'), mainVoice));
    lead = makeInstrument(mainVoice, generated.lead?.[0] ?? harmonics[leadShape], edge, random, wave);
    answer = makeInstrument(otherVoice, generated.lead?.[1] ?? harmonics[other], edge, random, wave);
    bass = makeInstrument(choose(random, pool('bass')), generated.bass?.[0] ?? harmonics[scene.bass.shape],
      generated.bass?.[1] ?? harmonics[scene.bass.edge], random, wave, true);
    const separate = voices.contrast(pool('chords'), mainVoice, otherVoice);
    backing = makeInstrument(choose(random, separate.length ? separate : profile.chords),
      harmonics[scene.pad.shapes[0]], harmonics[scene.pad.shapes[1]], random, wave);
    drone.frequency.value = 400 + 850 * scene.drone[0].phase;
    if (chill) {
      for (const v of [lead, answer, backing, bass]) {
        v.attack += v.bass ? .009 : .018;
        v.rise += .025;
        v.bend *= .42;
        v.mix *= .79;
        v.cutoff *= .72;
        v.decay *= 1.32;
        v.release *= 1.22;
      }
      overtones.forEach(node => node.frequency.value = 3100);
    }
    if (chill || id === 'deep' || id === 'down') {
      melody.frequency.value = 2240;
      reply.frequency.value = 1960;
      keys.forEach(key => key.frequency.value = 1570);
    }
    if (!chill && id === 'acid') low.frequency.value = 3300;
    if (id === 'breaks' || id === 'dnb') low.frequency.value = 1460;
    // A kick can open a pocket in the chords without turning down the
    // melody, ambience or percussion. House keeps its original dry routing.
    comp = id === 'house' ? keys : keys.map(key => {
      const gain = audio.createGain();
      gain.connect(key);
      return gain;
    });
    const introBars = id === 'down' && scene.pad.chance < 0.39 ? 1 : 0;
    pocket = { bar: 0, introBars, snare: between(0.005, 0.02), lead: between(0.004, 0.018), brush: between(0.71, 1.08),
      spread: between(0.004, 0.011), gate: between(0.78, 1.01), reverse: random() < 0.4,
      grace: random() < 0.66, pattern: accompaniment(id, scene) };
    pocket.duck = id === 'trance' ? 0.74 : id === 'synthwave' || id === 'deep' ? 0.52 : 0.28;
    if (chill) pocket.duck *= .38;
    pocket.cycle = [4, 8, 16][song.groove.turnBars - 2];
    pocket.kit = song.groove.drumVoice;
    pocket.plan = webScore.flourishes(scene);
    kit = { drums, skin, hitNoise, drumOutput, air, between, wobble, toneSeed: (scene.lengthRoll * 17) % 1 };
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

  // The two layers have independent time constants. A hard stroke brings
  // out the upper modes. Long notes open into vibrato after the attack.
  function note(voice, output, midi, when, hold, peak, accent = 1, motion = 0.5, from) {
    const touch = between(0.86, 1.25);
    const solo = voice === lead || voice === answer;
    const broad = voice.decay >= .84;
    // Let slow attacks sing over the beat and let resonant plucks ring
    // through the spaces between notes. Keep accompaniment stabs tight.
    if (solo && broad) hold *= 1.11;
    const tail = voice.release * (solo ? 1.48 : 1);
    const amplitude = peak * accent * between(0.92, 1.065) * voice.level;
    const pitch = frequency(midi) * 2 ** (wobble(voice.bass ? 1 : 3) / 1200);
    const attack = Math.min(hold * 0.32, voice.attack * touch);
    const colorRise = Math.min(hold * 0.55, voice.rise * touch);
    // A slower independent cycle opens different parts of the ensemble
    // as the same phrase comes around again. The note pattern stays put.
    const period = voice.tint < .5 ? 16 : 32;
    const shade = Math.sin(2 * Math.PI * (voice.tint + pocket.bar / period));
    const brightness = (0.42 + 1.06 * motion) * accent * (1 + .24 * shade);
    const filter = audio.createBiquadFilter();
    filter.Q.value = voice.resonance;
    const bottom = pitch * voice.floor;
    const top = Math.min(9800, Math.max(bottom, pitch * voice.cutoff * brightness));
    const open = when + attack;
    filter.frequency.setValueAtTime(Math.min(pitch * 2, top), when);
    filter.frequency.exponentialRampToValueAtTime(top, open);
    filter.frequency.exponentialRampToValueAtTime(bottom, open + Math.min(hold, voice.decay * 0.87));
    filter.connect(output);

    function layer(destination, waveform, ratio, gain, rise, decay, drift) {
      const osc = resonator(destination, waveform, pitch * ratio, when, amplitude * gain, rise, hold, decay, tail);
      if (from !== undefined) {
        osc.frequency.setValueAtTime(frequency(from) * ratio, when);
        osc.frequency.exponentialRampToValueAtTime(pitch * ratio, when + Math.min(0.093, hold * 0.57));
      }
      const bend = voice.bend * accent;
      osc.detune.setValueAtTime(drift + bend, when);
      osc.detune.linearRampToValueAtTime(drift, when + Math.min(hold * 0.6, voice.bass ? .032 : .084));
      if (voice.vibrato) {
        const quarter = .055 - voice.tint * .014;
        for (let i = 1; .10 + i * quarter < hold; i++) {
          const width = Math.min(1, i * .22) * voice.vibrato;
          const offset = i % 2 ? (i % 4 === 1 ? width : -width) : 0;
          osc.detune.linearRampToValueAtTime(drift + offset, when + .10 + i * quarter);
        }
      }
    }
    layer(filter, voice.body, 1, 1, attack, voice.decay, 0);
    const upper = solo ? overtones[Number(voice === answer)] : filter;
    layer(upper, voice.color, voice.ratio, voice.mix * (.25 + .68 * Math.min(1.42, brightness)), colorRise,
      voice.ring * (.70 + motion * .58 + .30 * shade), voice.drift);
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

  function accompany(section, bar, position, when, length, energy, id, duration, motion, laidBack, limit) {
    // One rolled chord can fill a bar without repeating the same stab.
    // On alternate answers, leave space for a lighter two-note pickup.
    let strike = pocket.pattern[bar % 2][position];
    if (laidBack) {
      const n = pocket.pattern[0].length;
      const pickup = (bar + section.variation) % 2 && energy;
      const start = Number(energy && (bar + section.variation + Number(pocket.reverse)) % 3 === 1);
      if (position === start) strike = { part: 'roll', length: (pickup ? n - 2.3 : n * .88) - start, level: .024 };
      else if (pickup && position === n - 2) strike = { part: 'pair', length: 1.58, level: .016 };
      else return;
    }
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
      const hold = Math.max(0.04, Math.min(3.6, length * strike.length - delay, limit - delay));
      note(backing, comp[i % 2], pitch, start + delay, hold, strength, i === 1 ? 0.9 : 1, motion);
    });
  }

  function play(scene, section, when, position, duration, pulse, singing) {
    const { song, stepsPerBar: n } = scene;
    const { clock, step, groove } = song;
    const { motif, variation } = section;
    const { id } = groove;
    const bar = Math.floor(step / n);
    const intensity = section.finale && bar >= 2 ? 3 - bar : section.energy;
    const chill = groove.chill || !intensity;
    const energy = groove.chill && intensity > 1 ? intensity - 1 : intensity;
    const laidBack = chill && energy < 2;
    const bassCall = section.bassLead && bar % 2 === 0;
    if (!position) pocket.flourish = pocket.plan(section, bar, singing);
    const flourish = pocket.flourish;
    const kind = flourish?.kind;
    const extra = flourish?.notes[position];
    const tail = flourish && position >= flourish.cut;
    const rest = kind === 'break' && tail;
    const other = (motif.shape !== scene.lead.shape) !== (bar % 2 === 1 && section.trade);
    const head = !bassCall && !rest && !(kind === 'answer' && tail) && section.lead[step];
    // Some songs open on the melody and accompaniment alone, others
    // introduce the rhythm section on the very first beat.
    const intro = clock < n * pocket.introBars;
    const ending = position === n - 1 && bar === 3;
    // Let the bass come back before the faster backbeat, then settle
    // into half time a bar before the end of the phrase.
    const drumEnergy = chill && energy === 2 && (bar === 0 || bar === 3) ? 1 : energy;
    const { kick, snare } = rest ? { kick: false, snare: false } : styleDrums.play(id, kit,
      { scene, when, position, duration, pulse, bar, energy: drumEnergy, intro, ending, chill });
    const length = 30 / scene.bpm;
    const lag = position === flourish?.late ? duration * .4 : 0;
    const acrossGap = position === n - 3 && extra && !flourish.notes[n - 2];
    const base = section.bass[step];
    // Stop holding earlier notes at the edge of a fill. Let the release
    // tails sound naturally and keep the drone underneath a short break.
    const until = flourish ? flourish.cut - position : 0;
    const left = until > 0 ? until * length + (until % 2 ? duration - length : 0) : Infinity;
    const bassLimit = kind === 'walk' || kind === 'break' ? left - .012 : Infinity;
    if (kick && comp !== keys) {
      // Duck the backing only, using the actual kick pattern and swung step.
      for (const node of comp) {
        node.gain.setValueAtTime(1, when);
        node.gain.linearRampToValueAtTime(1 - pocket.duck, when + 0.009);
        node.gain.linearRampToValueAtTime(1, when + duration * 0.94);
      }
    }
    pocket.bar = clock / n;
    const phase = pocket.bar / pocket.cycle;
    const motion = (0.42 + 0.12 * energy - 0.32 * Math.cos(2 * Math.PI * phase)) * (chill ? .65 : 1);
    const offbeat = id === 'house' || id === 'trance' || id === 'deep';
    const skipRoot = offbeat && !position && energy && !bassCall;
    if (kind === 'walk' && tail) {
      if (extra) {
        const hold = acrossGap ? length * 1.49 - lag : (duration - lag) * .74;
        note(bass, low, extra, when + .005 + lag, hold, .089, position === n - 1 ? .93 : .77, motion);
        pocket.lastBass = extra;
      }
    } else if (laidBack && !bassCall && !intro) {
      // Sustain the root until the last syncopation from the original
      // bass riff, even when the song is in an uneven meter.
      const first = step - position;
      let pickup = n;
      for (let i = n - 1; energy && i >= groove.middle; --i) {
        if (section.bass[first + i]) { pickup = i; break; }
      }
      if (!position || position === pickup) {
        const span = position ? n - position : pickup;
        const time = span * length + (span % 2 ? duration - length : 0);
        note(bass, low, base.midi, when + .009, Math.min(2.6, time * .88, bassLimit), .089,
          position ? .73 : .94, motion);
        pocket.lastBass = base.midi;
      }
    } else if (!rest && base && !skipRoot && ((!intro && energy) || !position)) {
      const rolling = id === 'acid' || id === 'techno' || id === 'synthwave';
      const gate = bassCall ? 0.76 : rolling ? 0.70 : id === 'dnb' ? 0.98 :
        (position === 0 ? 1 : 0.8) * pocket.gate;
      const hold = base.spacing * length + (base.spacing % 2 ? duration - length : 0);
      const level = intro ? 0.045 : bassCall ? 0.10 : offbeat ? 0.105 :
        id === 'breaks' || id === 'synthwave' ? 0.099 : 0.086;
      const accent = !position || offbeat || bassCall || groove.chops[position] ? 0.94 : id === 'acid' ? 0.66 : 0.79;
      const slide = (id === 'acid' || id === 'dnb') && position && groove.chops[position]?.late;
      const from = slide ? pocket.lastBass : undefined;
      note(bass, low, base.midi, when + between(0.003, 0.011), Math.min(1.6, hold * gate, bassLimit), level,
        accent, motion, from);
      pocket.lastBass = base.midi;
      if (id === 'acid' && energy >= 2 && groove.chops[position] && !bassCall && !slide) {
        note(bass, low, base.midi, when + duration * 0.52, duration * 0.33, level, 0.62, motion);
      }
    }
    if (kind !== 'cascade' && !rest && !(kind === 'walk' && tail)) {
      accompany(section, bar, position, when, length, energy, id, duration, motion, laidBack, bassLimit);
    }
    if (extra && kind !== 'duet' && kind !== 'walk') {
      const cascade = kind === 'cascade';
      const gate = position === n - 1 ? .91 : cascade ? .66 : .77;
      const touch = cascade ? [.76, 1, .70][position - flourish.cut] : .95;
      // Pass the line to the opposite instrument and stereo position.
      const hold = acrossGap ? length * 1.35 - lag : (duration - lag) * gate;
      note(other ? lead : answer, other ? melody : reply, extra, when + .008 + lag, hold,
        (cascade ? .024 : .032) * (chill ? .88 : 1), touch, motion);
    }
    if (head && (energy || bar % 2 === 1) && !(section.sparse && bar < 2)) {
      const push = head.late ? duration * 0.47 : 0;
      const t = when + push + pocket.lead + wobble(0.006);
      let spacing = head.spacing;
      // Sustain the first note of a call, leaving its answer intact.
      if (laidBack && bar % 2 === 0) {
        const start = step - position;
        let first = 0, last = n - 1;
        while (!section.lead[start + first]) ++first;
        while (!section.lead[start + last]) --last;
        if (position !== last && position !== first) return { kick, snare };
        if (position !== last) spacing = last - first;
      }
      const span = spacing * length + (spacing % 2 ? duration - length : 0);
      const gate = laidBack ? .97 : id === 'acid' || id === 'techno' ? 0.37 :
        id === 'garage' || id === 'house' || id === 'breaks' ? 0.62 : 0.97;
      const limit = kind === 'answer' || kind === 'break' ? (left - (t - when)) * .88 : Infinity;
      const hold = Math.min(1.66, (span - push) * head.gate * gate, limit);
      const pitch = head.midi + section.transpose;
      const level = id === 'acid' ? 0.034 : id === 'techno' ? 0.027 : id === 'down' ? 0.04 : 0.035;
      const peak = level * (1 - Math.max(0, pitch - 72) * 0.024);
      const voice = other ? answer : lead;
      const channel = other ? reply : melody;
      const grace = !extra && !laidBack && pocket.grace && variation && head.grace && bar % 2 && hold > 0.42 && head.accent > 0.9;
      const turn = grace ? Math.min(0.079, duration * 0.27, hold * 0.4) : 0;
      if (grace) note(voice, channel, head.grace + section.transpose, t, turn * 0.88, peak, 0.52);
      note(voice, channel, pitch, t + turn, hold - turn, peak, head.accent, motion);
      if (extra && kind === 'duet') {
        note(other ? lead : answer, other ? melody : reply, extra, t + Math.min(.019, hold * .2),
          hold * .86, peak * .52, head.accent, motion);
      }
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
