// Pick clothes and a gait once, while the path is built. A scrolling
// island gets its own residents even when another island is still in view.
const coatColors = ['#ed8858', '#f3d37b', '#b7dfcd', '#6faaaa', '#7783b7', '#be6782', '#f1e6dc', '#44567a'];

function walkingGroup(random, length = Infinity) {
  const wardrobe = coatColors.map((_, i) => i);
  const roll = random();
  const count = roll < 0.53 ? 1 : (roll < 0.90 || length < 31 ? 2 : 3);
  const spacing = length < 25 ? 6 : 6 + Math.floor(random() * 4);
  const half = Math.round((count - 1) * spacing / 2);
  const people = Array.from({ length: count }, (_, i) => ({
    offset: i * spacing - half,
    height: 7 + Math.floor(random() * 3),
    coat: wardrobe.splice(Math.floor(random() * wardrobe.length), 1)[0],
    style: ['coat', 'parka', 'shirt', 'shirt'][Math.floor(random() * 4)],
    face: Math.floor(random() * 4),
    hair: Math.floor(random() * 4),
    hat: random() < 0.28,
    accessory: ['pack', 'scarf', 'long hair', null, null][Math.floor(random() * 5)],
    cadence: 1.35 + random() * 0.65,
    phase: random() * Math.PI * 2
  }));
  return { people, half, phase: random() * Math.PI * 2, pace: 2.5 + random() * 2.1 };
}

// Pick a continuous stretch of foreground when the terrain tile is built.
// This keeps the same island walk even when only its edge is visible.
function islandFootpath(land, width, seed, index) {
  const random = terrainRandom(seed ^ 0x45a503f1, index);
  let run = 0;
  let longest = 0;
  let start;
  for (let x = 0; x < width; x++) {
    run = land[4 * x + 3] ? run + 1 : 0;
    if (run > longest) {
      longest = run;
      start = x - run + 1;
    }
  }
  if (longest < 19) return;
  const group = walkingGroup(random, longest);
  return {
    center: start + (longest - 1) / 2,
    range: Math.min(32, Math.floor((longest - 1) / 2) - group.half - 3),
    group
  };
}

// Residents last for the scene. Boats and gusts follow independent schedules.
function createShoreEvents(seed, palette, windDirection) {
  const foam = interpolateColor(palette.haze, '#e1f8f9', 0.76);
  const shallows = interpolateColor(palette.water, foam, 0.45);
  const deep = interpolateColor(palette.water, palette.ink, 0.65);
  const hull = interpolateColor(palette.ink, '#382a35', 0.38);
  const sail = interpolateColor(palette.light, '#fff0d6', 0.57);
  const pennant = interpolateColor(palette.neon, '#ffa342', 0.52);
  const glow = interpolateColor(palette.light, '#fff88c', 0.68);
  const random = cityRandom(seed ^ 0x43ca1bd7);
  const walkers = random() < 0.38;
  const bugs = random() < 0.25;
  const residentSeed = random() * 2 ** 32;
  const bugPhase = random() * Math.PI * 2;
  const residents = walkers && walkingGroup(cityRandom(residentSeed ^ 0x4eb987c1));
  const coats = coatColors.map(color => {
    const cloth = interpolateColor(color, palette.neon, 0.24);
    return {
      cloth, shade: interpolateColor(cloth, palette.ink, 0.46),
      highlight: interpolateColor(cloth, palette.light, 0.55), reflection: cloth + '91'
    };
  });
  const faces = ['#86503c', '#bd7650', '#df9c65', '#ffd3a0'].map(color => interpolateColor(color, palette.light, 0.16));
  const hair = [hull, palette.ink, interpolateColor('#ad6544', palette.ink, 0.26), interpolateColor('#dbc497', palette.light, 0.2)];
  let boat, gust;

  function weatherEvent(index) {
    const r = terrainRandom(seed ^ 0x3425a11d, index);
    const draw = r() < 0.5 ? breakers : spray;
    const duration = 4.5 + r() * 2;
    return {
      index, draw, duration, start: index * 14 + 1 + r() * (12 - duration),
      direction: windDirection, anchor: 0.2 + r() * 0.6,
      phase: r() * 6.28, span: 23 + Math.round(r() * 15)
    };
  }

  function walk(ctx, width, y, time, center, range, group) {
    const angle = group.phase + time * group.pace / range;
    const distance = range * Math.sin(angle);
    const facing = Math.cos(angle) < 0 ? -1 : 1;
    for (const person of group.people) {
      const x = Math.round(center + distance) + person.offset;
      if (x < -3 || x > width + 2) continue;
      // Step with the distance traveled, so feet slow down at turns.
      const stride = Math.sin(distance * person.cadence + person.phase);
      const spread = Math.abs(stride) > 0.52 ? 1 : 0;
      const height = Math.max(7, person.height - (width < 200 ? 1 : 0));
      const top = y - height;
      const back = x - facing;
      const left = Math.min(x, back);
      const hip = y - (height > 7 ? 3 : 2);
      const coat = coats[person.coat];
      ctx.fillStyle = palette.ink;
      ctx.fillRect(x, hip, 1, y - hip - 1);
      ctx.fillRect(x - facing * spread, y - 1, 1, 1);
      if (spread) ctx.fillRect(x + facing, y - 2, 1, 2);
      ctx.fillStyle = coat.cloth;
      ctx.fillRect(left, top + 2, 2, hip - top - 2);
      if (person.style === 'coat') ctx.fillRect(x - 1, hip, 3, 1);
      if (person.style === 'parka') ctx.fillRect(x + facing, top + 3, 1, hip - top - 3);
      // A lit shoulder and shaded sleeve keep the outline readable as the scenery passes.
      ctx.fillStyle = coat.highlight;
      ctx.fillRect(x, top + 2, 1, 1);
      ctx.fillStyle = coat.shade;
      ctx.fillRect(back, top + 2, 1, hip - top - 2);
      ctx.fillRect(back + Math.round(stride), hip - 1, 1, 1);
      ctx.fillStyle = hair[person.hair];
      ctx.fillRect(left, top, 2, 2);
      ctx.fillStyle = faces[person.face];
      ctx.fillRect(x, top + 1, 1, 1);
      if (person.hat) {
        ctx.fillStyle = coat.shade;
        ctx.fillRect(left, top - 1, 2, 1);
        ctx.fillRect(Math.min(back, x + facing), top, 3, 1);
      }
      if (person.accessory === 'pack') {
        ctx.fillStyle = hull;
        ctx.fillRect(back - facing, top + 2, 1, 2);
      } else if (person.accessory === 'scarf') {
        ctx.fillStyle = palette.light;
        ctx.fillRect(left, top + 2, 2, 1);
        ctx.fillRect(back - facing, top + 3, 1, 1);
      } else if (person.accessory === 'long hair') {
        ctx.fillStyle = hair[person.hair];
        ctx.fillRect(back, top + 1, 1, 3);
      }
      ctx.fillStyle = coat.reflection;
      ctx.fillRect(left, y + 2, 2, 1);
      ctx.fillRect(left + Math.round(Math.sin(time * 3 + x)), y + 4, person.style === 'coat' ? 2 : 1, 1);
    }
  }

  // Each leg curves toward or away from shore, always moving downwind.
  const crossingPeriod = 54;
  function voyage(index) {
    const r = terrainRandom(seed ^ 0x5bf03635, index);
    if (r() < 0.60) return { index }; // 40% of crossings, one voyage per 135s on average.
    const legs = 3 + Math.floor(r() * 3);
    const duration = 25 + legs * 2 + r() * 7;
    const start = index * crossingPeriod + 1 + r() * (crossingPeriod - 2 - duration);
    const nearFirst = r() < 0.5;
    const depths = Array.from({ length: legs + 1 }, (_, i) =>
      (i % 2 === 0) === nearFirst ? 0.39 + r() * 0.15 : 0.11 + r() * 0.13);
    const surge = 0.26 + r() * 0.35;
    function position(age) {
      const t = Math.max(0, Math.min(1, age / duration));
      const i = Math.min(legs - 1, Math.floor(t * legs));
      const angle = (t * legs - i) * Math.PI;
      const depth = depths[i] + (depths[i + 1] - depths[i]) * (1 - Math.cos(angle)) / 2;
      // Speed up on the broadside and slow during turns. surge < 1 keeps x monotonic.
      const progress = t + surge * Math.sin(2 * angle) / (2 * Math.PI * legs);
      return { progress, depth };
    }

    // Choose the design once, after plotting the route. It survives turns,
    // resizes and replay without changing the wind or the next voyage.
    const mizzen = r() < 0.30 ? 0.48 + r() * 0.28 : 0;
    const accent = interpolateColor(r() < 0.6 ? palette.neon : palette.voice, sail, r() * 0.26);
    const rig = {
      scale: 0.87 + r() * 0.35,
      length: 0.46 + r() * 0.14 + (mizzen ? 0.06 : 0),
      freeboard: 0.12 + r() * 0.065,
      bow: 0.18 + r() * 0.26, stern: 0.07 + r() * 0.21,
      mizzen,
      jib: r() < 0.73 ? 0.64 + r() * 0.32 : 0,
      gaff: r() < 0.4 ? 0.42 + r() * 0.32 : 0,
      belly: 0.02 + r() * 0.10,
      stripe: r() < 0.44 ? 0.18 + r() * 0.44 : 0,
      pennant: r() < 0.8 ? 0.09 + r() * 0.08 : 0,
      cloth: interpolateColor(sail, palette.light, r() * 0.7),
      accent, rail: interpolateColor(hull, accent, 0.49 + r() * 0.25)
    };
    return { index, start, duration, position, rig };
  }

  function sailboat(ctx, course, age, width, y) {
    const { rig } = course;
    const water = ctx.canvas.height - y;
    const size = Math.max(16, Math.min(32, y * 0.20)) * rig.scale;
    // Let even the widest hull and its reflection clear the edge in portrait.
    const margin = Math.max(width * 0.12, size * rig.length * 1.14 + 3);
    const screenX = p => width / 2 + windDirection * (p.progress - 0.5) * (width + 2 * margin);
    const now = course.position(age);
    const past = course.position(age - 0.15);
    const ahead = course.position(age + 0.15);
    const dx = Math.abs(screenX(ahead) - screenX(past));
    const dy = (ahead.depth - past.depth) * water;
    const heading = dx / Math.max(0.001, Math.hypot(dx, dy * 2));
    const x = Math.round(screenX(now));
    const base = y + Math.round(now.depth * water + 0.65 * Math.sin(age * 2.1));
    const h = Math.round(size * (0.9 + now.depth * 0.44));
    const half = Math.max(5, Math.round(h * rig.length * (0.46 + 0.54 * heading)));
    const hullHeight = Math.max(3, Math.round(h * rig.freeboard));
    const stern = Math.max(1, Math.round(half * rig.stern));
    const bow = Math.round(half * rig.bow);

    // Start the wake at the waterline edge of the tapered hull.
    const trail = Math.round(h * 0.48);
    for (let i = 1; i <= trail; i++) {
      const t = i / trail;
      const wake = course.position(age - t * 1.5);
      const distance = Math.max(i, Math.round(Math.abs(screenX(wake) - x)));
      const wx = x - (half - stern + distance) * windDirection;
      const wy = base + Math.round((wake.depth - now.depth) * water);
      ctx.globalAlpha = (1 - t) * (0.37 + 0.18 * Math.cos(age * 3 - i));
      ctx.fillStyle = foam;
      ctx.fillRect(wx, wy + Math.round(t * 2), 1, 1);
      if (i % 3) ctx.fillRect(wx, wy - Math.round(t * 3), 1, 1);
    }
    ctx.globalAlpha = 1;
    // Work from stern to bow, then mirror the whole sprite with the wind.
    const row = (a, b, height, color) => {
      const left = x + (windDirection > 0 ? a : -b);
      ctx.fillStyle = color;
      ctx.fillRect(left, base - height, b - a + 1, 1);
      if (height % 3 === 1) return;
      ctx.fillStyle = color + '60';
      ctx.fillRect(left + Math.round(Math.sin(height + age * 3) * 2), base + 2 + height, b - a + 1, 1);
    };
    const mast = Math.round(half * ((rig.mizzen ? 0.29 : 0) + (rig.jib ? 0 : 0.32)));
    const aft = -Math.round(half * 0.39);
    const rise = h - hullHeight;
    function mainsail(at, span, height, cloth) {
      for (let i = 0; i < height; i++) {
        const t = i / height;
        // A gaff supports a wide upper edge. An unsupported sail tapers to a point.
        const taper = rig.gaff ? Math.min(1 - (1 - rig.gaff) * t / 0.76, rig.gaff * (1 - t) / 0.24) : 1 - t;
        const reach = Math.round(span * Math.min(1, taper + rig.belly * 4 * t * (1 - t)));
        const band = rig.stripe && Math.abs(t - rig.stripe) < 0.065;
        row(at - reach, at, hullHeight + i, band ? rig.accent : cloth);
        if (reach > 4) row(at, at, hullHeight + i, rig.rail);
      }
    }
    mainsail(mast, mast - (rig.mizzen ? aft + 2 : -half + 1), rise, rig.cloth);
    if (rig.mizzen) mainsail(aft, half + aft - 1, Math.round(rise * rig.mizzen), rig.cloth);
    if (rig.jib) {
      for (let i = 0; i < rise * rig.jib; i++) {
        const t = i / (rise * rig.jib);
        const reach = Math.round((half - mast) * (1 - t) * (0.91 + rig.belly * 3 * t));
        if (reach >= 2) row(mast + 2, mast + reach, hullHeight + i, rig.accent);
      }
    }
    if (rig.pennant) row(mast, mast + Math.max(2, Math.round(h * rig.pennant)), h, pennant);
    for (let i = 0; i < hullHeight; i++) {
      const t = i / (hullHeight - 1);
      row(-half + Math.round(stern * t), half - Math.round(bow * t), hullHeight - 1 - i, i ? hull : rig.rail);
      if (i === 2 && hullHeight >= 5) {
        for (let port = -1; port <= 1; port++) {
          const p = port * Math.round(half * 0.32);
          row(p, p, hullHeight - 1 - i, rig.rail);
        }
      }
    }
  }

  function fireflies(ctx, width, y, time, offset) {
    // Stagger the lights across the whole shoreline. Wrap beyond the canvas
    // edges so the swarm keeps drifting with the land for the entire song.
    const span = width + 8;
    const count = Math.max(18, Math.ceil(span / 7));
    const drift = (offset % span + span) % span;
    ctx.fillStyle = glow;
    for (let i = 0; i < count; i++) {
      const p = bugPhase + i * 2.4;
      const wander = Math.sin(p) * 12 + Math.cos(p + time * 0.67) * 9;
      const x = Math.round((i * span / count + wander - drift + 2 * span) % span) - 4;
      const dy = Math.round(12 + 8 * Math.sin(i * 7.2 + time * 0.47) + 3 * Math.cos(time * 1.9 + i));
      const pulse = 0.5 + 0.5 * Math.sin(p + time * (1.6 + i % 3 * 0.23));
      const light = 0.26 + 0.74 * pulse * pulse;
      ctx.globalAlpha = light * 0.18;
      ctx.fillRect(x - 1, y - dy - 1, 3, 3);
      ctx.globalAlpha = light;
      ctx.fillRect(x, y - dy, 1, 1);
      ctx.globalAlpha = light * 0.4;
      ctx.fillRect(x + Math.round(Math.sin(i + time * 2)), y + Math.round(dy * 0.62), 2, 1);
    }
    ctx.globalAlpha = 1;
  }

  // A low shadow, translucent face and narrow lip keep the swell readable
  // even when there's only room for a few pixels of water under the shore.
  function waveColumn(ctx, x, foot, rise, opacity, whitecap) {
    ctx.fillStyle = deep;
    ctx.globalAlpha = opacity * 0.54;
    ctx.fillRect(x, foot + 1, 1, 1);
    ctx.fillStyle = shallows;
    ctx.globalAlpha = opacity * 0.74;
    ctx.fillRect(x, foot - rise, 1, rise + 1);
    if (whitecap > 0) {
      ctx.globalAlpha = opacity * whitecap;
      ctx.fillStyle = foam;
      ctx.fillRect(x, foot - rise, 1, 1);
    }
  }

  function breakers(ctx, e, age, width, y, drift, coast, chop) {
    const alpha = ctx.globalAlpha;
    const anchor = Math.round(e.anchor * width - drift);
    const strength = Math.min(1.45, 0.62 + chop * 0.38);
    const distance = Math.min(18, (ctx.canvas.height - y) * 0.23);
    const span = Math.min(e.span, Math.ceil(width * 0.2));
    for (let wave = 0; wave < 3; wave++) {
      const center = anchor + Math.round((wave - 1) * e.direction * span * 0.62);
      const phase = age / e.duration * 2.04 - wave * 0.52;
      if (phase < -0.2 || phase > 1.2) continue;
      for (let i = -span; i <= span; ++i) {
        const x = center + i;
        if (x < 0 || x >= width) continue;
        // Arrive at an angle, curl against land, then drain back out.
        const u = i / span;
        const bend = Math.sin(i * 0.18 + e.phase + wave * 2);
        const t = phase - u * e.direction * 0.13 - u * u * 0.055 + 0.025 * bend;
        if (t <= 0 || t >= 1) continue;
        const swell = Math.sin(t * Math.PI) * (1 - u * u);
        const rush = Math.max(0, 1 - Math.abs(t - 0.48) * 3.6);
        const onShore = !coast || coast.land[x];
        const wash = Math.abs(t - 0.48) * 2;
        const foot = y + 1 + Math.round(distance * wash * wash + (1 - bend) * 0.65);
        const rise = Math.round(swell * (0.85 + rush * strength * (onShore ? 3.8 : 1.1)) * (1 + 0.22 * bend));
        const glint = Math.sin(i * 0.54 - t * 9 + e.phase);
        waveColumn(ctx, x, foot, rise, alpha * swell, 0.21 + rush * 0.53 + glint * 0.23);
        // A broken line of foam outlasts the crest. Only rocks throw droplets.
        if (glint > -0.16 && t > 0.38) {
          ctx.fillStyle = foam;
          ctx.globalAlpha = alpha * swell * (1 - rush * 0.65) * 0.48;
          ctx.fillRect(x, foot + 2 + Math.round((t - 0.38) * (3 + bend)), 1, 1);
        }
        if (onShore && i % 6 === 0 && t > 0.43 && t < 0.71) {
          const flight = (t - 0.43) / 0.28;
          const lift = 4 * flight * (1 - flight) * (4 + 2 * bend) * strength * swell;
          ctx.fillStyle = foam;
          ctx.globalAlpha = alpha * swell * 0.58 * Math.sin(flight * Math.PI);
          ctx.fillRect(x + Math.round(flight * e.direction * 4), y - Math.round(lift), 1, 1);
        }
      }
    }
  }

  // A gust travels downwind, picking up short, offset crests as it passes.
  function spray(ctx, e, age, width, y, _drift, _coast, chop) {
    const alpha = ctx.globalAlpha;
    const center = width * (e.anchor + (age / e.duration - 0.5) * e.direction);
    const depth = Math.min(29, (ctx.canvas.height - y) * 0.4);
    for (let i = 0; i < 9; i++) {
      const t = (i * 0.618 + age * 0.54) % 1;
      const lift = Math.sin(t * Math.PI);
      const x = Math.round(center + Math.sin(i * 2.37 + e.phase) * e.span + (t - 0.5) * e.direction * 13);
      const foot = y + 5 + Math.round(depth * ((i * 0.37) % 1) + 1.4 * Math.sin(e.phase + i * 3.7 + t * 2));
      const span = Math.round(4 + lift * (3 + i % 5));
      for (let j = -span; j <= span; j++) {
        const u = j / span;
        const crest = (1 - u * u) * (0.9 + 0.48 * u);
        const rise = Math.round(crest * lift * (1.35 + chop * 0.62));
        waveColumn(ctx, x + j * e.direction, foot, rise, alpha * lift * crest * 0.76, 0.42 + u * 0.45);
      }
    }
  }

  return function draw(ctx, width, horizon, time, offset, coast, chop, scrollSpeed = 0) {
    if (walkers) {
      if (coast) {
        for (const path of coast.paths) walk(ctx, width, horizon, time, path.center, path.range, path.group);
      } else {
        walk(ctx, width, horizon, time, width / 2, Math.max(1, width * 0.32), residents);
      }
    }
    if (bugs) fireflies(ctx, width, horizon, time, offset);
    const interval = Math.floor(time / 14);
    if (gust?.index !== interval) gust = weatherEvent(interval);
    const age = time - gust.start;
    if (age >= 0 && age < gust.duration) {
      const drift = offset - gust.start * scrollSpeed;
      ctx.globalAlpha = Math.min(1, age, gust.duration - age);
      gust.draw(ctx, gust, age, width, horizon, drift, coast, chop);
      ctx.globalAlpha = 1;
    }
    // Shore breaks and gusts pass behind the sails, even on the small Pi display.
    const crossing = Math.floor(time / crossingPeriod);
    if (boat?.index !== crossing) boat = voyage(crossing);
    if (boat.position && time >= boat.start && time < boat.start + boat.duration) {
      sailboat(ctx, boat, time - boat.start, width, horizon);
    }
  };
}
