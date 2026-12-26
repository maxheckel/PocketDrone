// Compose on the meter's pulse groups, including the long beat of 7/8.
// Groove choices last a song, while touch and fills can vary on each return.
const styleDrums = (() => {
  const profiles = {
    deep:      { feel: 'flow',     swing: [0.03, 0.11], kit: ['stick', 'hand'],  kick: 1.06, pitch: 32, decay: 0.60 },
    garage:    { feel: 'offbeat',  swing: [0.16, 0.27], kit: ['stick', 'snare'], kick: 1.07, pitch: 39, decay: 0.38 },
    techno:    { feel: 'straight', swing: [0, 0.02],    kit: ['snare'],          kick: 1.14, pitch: 37, decay: 0.55 },
    breaks:    { feel: 'offbeat',  swing: [0.04, 0.13], kit: ['snare'],          kick: 1.15, pitch: 43, decay: 0.39 },
    down:      { feel: 'half',     swing: [0.10, 0.22], kit: ['brush', 'stick'], kick: 0.86, pitch: 31, decay: 0.66 },
    trance:    { feel: 'straight', swing: [0, 0.02],    kit: ['snare'],          kick: 1.10, pitch: 42, decay: 0.42 },
    synthwave: { feel: 'straight', swing: [0, 0.04],    kit: ['snare'],          kick: 0.99, pitch: 44, decay: 0.42 },
    house:     { feel: 'straight', swing: [0, 0.05],    kit: ['snare'],          kick: 1.18, pitch: 40, decay: 0.53 },
    dnb:       { feel: 'flow',     swing: [0, 0.06],    kit: ['snare'],          kick: 1.06, pitch: 43, decay: 0.30 },
    acid:      { feel: 'offbeat',  swing: [0.02, 0.11], kit: ['snare', 'stick'], kick: 1.11, pitch: 38, decay: 0.47 }
  };
  const clapOffsets = [0, 0.009, 0.021];

  function write(id, random, meter, groove, n, bpm) {
    const { pulses, backbeats } = meter;
    const { feel, swing, kit } = profiles[id];
    const steps = Array.from({ length: n }, (_, i) => i);
    const offbeats = steps.filter(i => !pulses.includes(i));
    const middle = meter.secondaryKick ?? pulses[Math.ceil(pulses.length / 2)];
    const syncopated = choose(random, offbeats.filter(i => Math.abs(i - middle) <= 2));
    const anchor = id === 'garage' || id === 'breaks' ? syncopated
      : id === 'dnb' ? middle + 1 : middle;
    const pickup = choose(random, offbeats.filter(i => i !== anchor && i < n - 1));
    const phase = Math.floor(random() * 3);
    const density = (0.55 + random() * 0.39) * (bpm > 165 ? 0.76 : 1);
    groove.feel = feel;
    groove.swing = meter.denominator === 8 ? 0 : (swing[0] + random() * (swing[1] - swing[0])) * Math.min(1, 155 / bpm);
    groove.drumVoice = choose(random, kit);
    groove.drums = Array.from({ length: 4 }, (_, bar) => {
      const kicks = [], snares = [], hats = [], accents = [];
      for (const i of steps) {
        const pulse = pulses.includes(i), back = backbeats.includes(i);
        const up = pulses.includes((i + 1) % n);
        const turn = bar % 2 === 1 && i === pickup;
        const cross = (bar * n + i + phase) % 3 === 0;
        let kick = i === 0, snare = false, hat = false, accent = false;
        switch (id) {
          case 'house':
            kick = pulse;
            accent = back;
            hat = up || random() < density / 3;
            break;
          case 'deep':
            kick = pulse;
            accent = back && (i === backbeats.at(-1) || random() < density);
            hat = up && (!turn || random() < density);
            snare = turn && !hat;
            break;
          case 'techno':
            kick = pulse;
            accent = cross;
            hat = up || random() < density;
            snare = turn && random() < 0.58;
            break;
          case 'acid':
            kick = pulse;
            accent = back;
            hat = up || random() < density * 0.72;
            snare = !pulse && cross && random() < density;
            break;
          case 'trance':
            kick = pulse;
            accent = back;
            hat = up || random() < density * 0.48;
            break;
          case 'garage':
            // Let an anticipated or delayed second kick answer a steady backbeat.
            kick ||= i === anchor || (turn && random() < 0.58);
            snare = back;
            hat = up || random() < density * 0.55;
            accent = (cross && !snare) || turn;
            break;
          case 'breaks':
            kick ||= i === anchor || turn || (i === n - 1 && random() < 0.32);
            snare = back || (!pulse && !kick && random() < 0.15);
            hat = pulse || random() < density;
            accent = cross && !snare;
            break;
          case 'down':
            kick ||= turn || (i === syncopated && random() < 0.54);
            snare = (bpm > 103 || phase === 0) ? i === middle : back;
            hat = random() < density * (pulse ? 0.65 : 0.84);
            accent = up && cross;
            break;
          case 'synthwave':
            kick ||= i === middle || (turn && random() < density);
            snare = back;
            hat = pulse || random() < density;
            accent = bar === 3 && i >= n - 2;
            break;
          case 'dnb':
            // Displace the second kick on occasional answer bars.
            kick ||= i === (bar % 2 && phase === 1 ? middle - 1 : anchor) || (turn && random() < 0.27);
            snare = back;
            hat = up || random() < density;
            accent = !snare && (cross || i === n - 1);
            break;
        }
        kicks.push(kick && !snare);
        snares.push(snare);
        hats.push(hat);
        accents.push(accent);
      }
      return { kicks, snares, hats, accents };
    });
    return { anchor, pickup };
  }

  function play(id, { drums, skin, hitNoise, drumOutput, air, between, wobble },
    { scene, when, position: i, duration, pulse, bar, energy, intro, ending }) {
    if (intro) return { kick: false, snare: false };
    const { song: { groove }, drumSet: kit, bpm } = scene;
    const pattern = groove.drums[bar];
    const kick = pattern.kicks[i] && (energy > 0 || !i);
    const accent = energy > 0 && pattern.accents[i];
    const snare = energy > 0 && pattern.snares[i];
    const hat = energy > 0 && pattern.hats[i];
    const level = energy === 3 ? 1 : energy === 2 ? 0.92 : energy === 1 ? 0.80 : 0.52;
    const profile = profiles[id];
    const strength = profile.kick * (pulse ? 1 : between(0.63, 0.82)) * (energy ? 1 : level);
    const at = when + (id === 'down' ? 0.013 + wobble(0.008) : 0);
    const touch = level * between(0.78, 0.94);
    if (kick) {
      const low = profile.pitch + kit.kick.pitch * 0.24;
      const hard = id === 'techno' || id === 'breaks' || id === 'dnb';
      const soft = id === 'deep' || id === 'down';
      skin(when, low * (hard ? 4.6 : 3.7), low, hard ? 0.029 : 0.045,
        Math.min(duration * 2.45, profile.decay), 0.20 * strength);
      hitNoise(when, soft ? 1150 : 2400, 0.8, 0.038, (soft ? 0.054 : 0.097) * strength, drumOutput);
    }
    const open = id === 'house' || id === 'trance' || id === 'deep' ? !pulse : ending && energy >= 2;
    const hats = hat && id !== 'down' ? touch * (pulse ? 0.51 : 0.84) : 0;
    const backbeat = id === 'dnb' || id === 'breaks' ? 1.22 : id === 'acid' || id === 'techno' ? 0.54 : 1;
    drums(kit, at, snare ? touch * backbeat : 0, hats, duration, open);
    if (hat && id === 'techno' && !pulse) hitNoise(when, 6200, 1.15, 0.205, 0.064 * touch, air);
    if (hat && open && (id === 'house' || id === 'trance')) hitNoise(when, 6700, 1.05, 0.28, 0.062 * touch, air);
    const clap = id === 'garage' ? snare :
      accent && (id === 'house' || id === 'trance' || id === 'deep' || id === 'acid');
    if (clap) {
      const volume = id === 'deep' || id === 'garage' ? 0.076 : 0.113;
      for (const offset of clapOffsets) {
        hitNoise(when + offset, 1520, 0.96, offset < 0.02 ? 0.030 : 0.19, volume * touch, drumOutput);
      }
    }
    if (id === 'techno' && accent) {
      // A metallic pulse cycling in threes against the kick.
      const hz = 380 + kit.snare.tone;
      skin(when, hz * 1.26, hz, 0.016, 0.13, 0.022 * touch);
      skin(when, hz * 2.31, hz * 2.25, 0.01, 0.082, 0.012 * touch);
    } else if (id === 'synthwave') {
      // A hard stop on the noise tail suggests a gated snare without reverb.
      if (snare) {
        skin(when, 276, 149, 0.051, 0.23, 0.055 * touch);
        hitNoise(when + 0.018, 1940, 0.8, 0.177, 0.11 * touch, drumOutput, 0.038);
      }
      if (accent && energy > 1) {
        const tone = ending ? 102 : 168;
        skin(when + duration / 2, tone * 1.86, tone, 0.086, 0.29, 0.111 * touch);
      }
    } else if (id === 'down' && hat) {
      hitNoise(at + 0.009, 3680, 1.1, accent ? 0.21 : 0.10, 0.052 * touch, air);
    } else if ((id === 'breaks' || id === 'dnb') && accent && energy >= 2) {
      drums(kit, when + duration * 0.5, 0.29 * touch, 0, duration);
    } else if (id === 'garage' && accent) {
      hitNoise(when + duration * 0.59, 6900, 1.4, 0.08, 0.052 * touch, air);
    } else if (energy >= 2 && bpm < 180 && (id === 'trance' || (id === 'acid' && !pulse))) {
      hitNoise(when + duration * 0.5, id === 'acid' ? 5200 : 7800, 1.19, 0.085, 0.038 * touch, air);
    }
    return { kick, snare: snare || clap };
  }
  return { write, play };
})();
