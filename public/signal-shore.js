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
  return {
    center: start + (longest - 1) / 2,
    range: Math.min(32, Math.floor((longest - 1) / 2) - 5),
    phase: random() * Math.PI * 2
  };
}

// Residents last for the scene. Boats and gusts follow independent schedules.
function createShoreEvents(seed, palette, windDirection) {
  const foam = interpolateColor(palette.haze, '#e1f8f9', 0.76);
  const hull = interpolateColor(palette.ink, '#382a35', 0.38);
  const sail = interpolateColor(palette.light, '#fff0d6', 0.57);
  const shirt = interpolateColor(palette.neon, '#ffa342', 0.52);
  const glow = interpolateColor(palette.light, '#fff88c', 0.68);
  const random = cityRandom(seed ^ 0x43ca1bd7);
  const walkers = random() < 0.38;
  const bugs = random() < 0.42;
  const pair = random() < 0.37;
  const phase = random() * Math.PI * 2;
  const pace = 2.7 + random() * 1.5;
  let boat, gust;

  function weatherEvent(index) {
    const r = terrainRandom(seed ^ 0x3425a11d, index);
    const draw = r() < 0.5 ? breakers : spray;
    const duration = 4.5 + r() * 2;
    return {
      index, draw, duration, start: index * 14 + 1 + r() * (12 - duration),
      direction: windDirection, anchor: 0.2 + r() * 0.6,
      phase: r() * 6.28
    };
  }

  function walk(ctx, width, y, time, center, range, angle) {
    const position = center + range * Math.sin(angle + time * pace / range);
    for (let i = 0; i < (pair ? 2 : 1); i++) {
      const x = Math.round(position) + (pair ? i * 6 - 3 : 0);
      if (x < -1 || x > width) continue;
      const stride = Math.sin(time * 5.7 + i * 1.9);
      const spread = Math.abs(stride) > 0.52 ? 1 : 0;
      const top = y - (width < 200 ? 7 : 8) + (i && spread);
      ctx.fillStyle = hull;
      ctx.fillRect(x - 1, top, 2, 2);
      ctx.fillRect(x - spread, y - 3, 1, 3);
      ctx.fillRect(x + spread, y - 3, 1, 3);
      ctx.fillStyle = i ? palette.light : shirt;
      ctx.fillRect(x - 1, top + 2, 2, y - 4 - top);
      if (spread) ctx.fillRect(x + Math.sign(stride), top + 3, 1, 1);
      ctx.fillStyle = palette.light;
      ctx.fillRect(x - 1, y + 2, 2, 1);
      ctx.fillStyle = (i ? palette.light : shirt) + '74';
      ctx.fillRect(x, y + 4, 2, 1);
    }
  }

  // Each leg curves toward or away from shore, always moving downwind.
  const crossingPeriod = 54;
  function voyage(index) {
    const r = terrainRandom(seed ^ 0x5bf03635, index);
    if (r() < 0.36) return { index };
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
      return { x: 0.5 + windDirection * (progress - 0.5) * 1.24, depth };
    }
    return { index, start, duration, position };
  }

  function sailboat(ctx, course, age, width, y) {
    const water = ctx.canvas.height - y;
    const now = course.position(age);
    const past = course.position(age - 0.15);
    const ahead = course.position(age + 0.15);
    const dx = (ahead.x - past.x) * width;
    const dy = (ahead.depth - past.depth) * water;
    const heading = dx / Math.max(0.001, Math.hypot(dx, dy * 2));
    const x = Math.round(now.x * width);
    const base = y + Math.round(now.depth * water + 0.65 * Math.sin(age * 2.1));
    const size = Math.max(16, Math.min(32, y * 0.20));
    const h = Math.round(size * (0.9 + now.depth * 0.44));
    const half = Math.round(h * (0.21 + 0.32 * Math.abs(heading)));
    const hullHeight = Math.max(4, Math.round(h * 0.16));

    // Start the wake at the waterline edge of the tapered hull.
    const stern = (half - hullHeight + 1) * windDirection;
    for (let i = 1; i <= 10; i++) {
      const wake = course.position(age - i * 0.15);
      const wx = Math.round(wake.x * width) - stern;
      const wy = y + Math.round(wake.depth * water);
      ctx.globalAlpha = (11 - i) * 0.066;
      ctx.fillStyle = foam;
      ctx.fillRect(wx - 1, wy + (i % 2), 3, 1);
      if (i % 2) ctx.fillRect(wx - 1, wy + 2, 2, 1);
    }
    ctx.globalAlpha = 1;
    const row = (a, b, height, color) => {
      const left = x + a;
      ctx.fillStyle = color;
      ctx.fillRect(left, base - height, b - a + 1, 1);
      if (height % 3 === 1) return;
      ctx.fillStyle = color + '60';
      ctx.fillRect(left + Math.round(Math.sin(height + age * 3) * 2), base + 2 + height, b - a + 1, 1);
    };
    for (let i = hullHeight; i < h; i++) {
      const spread = (h - i) * 0.45;
      const main = Math.round(spread * (0.52 + 0.48 * Math.abs(heading)));
      const jib = Math.round(spread * Math.abs(heading) * 0.75);
      row(heading > 0 ? -main : 0, heading > 0 ? 0 : main, i, sail);
      if (jib >= 2) row(heading > 0 ? 2 : -jib, heading > 0 ? jib : -2, i, palette.neon);
    }
    const flag = Math.max(3, Math.round(h / 8)) * windDirection;
    row(Math.min(0, flag), Math.max(0, flag), h, shirt);
    for (let i = 0; i < hullHeight; i++) {
      row(-half + i, half - i, hullHeight - 1 - i, hull);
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
      const p = phase + i * 2.4;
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

  function breakers(ctx, e, age, width, y, offset, coast, chop) {
    const alpha = ctx.globalAlpha;
    const anchor = Math.round(e.anchor * width - (offset - e.origin));
    const strength = Math.min(1.45, 0.68 + chop * 0.34);
    for (let wave = 0; wave < 3; wave++) {
      const center = anchor + (wave - 1) * e.direction * 16;
      for (let i = -23; i <= 23; ++i) {
        const x = center + i;
        if (x < 0 || x >= width) continue;
        const phase = age - wave * 1.22 - 1.05 - i * e.direction * 0.016 - i * i * 0.0006;
        if (phase < -1 || phase > 1.5) continue;
        const crest = Math.sin(i * 0.84 + wave) + Math.sin(i * 0.36 + e.phase);
        const depth = Math.round(y + 1 + Math.abs(phase) * 5 + phase * phase * 3 + crest);
        const envelope = alpha * (1 - Math.abs(i) / 24) * Math.max(0, 1 - Math.abs(phase) * 0.78);
        ctx.globalAlpha = envelope * 0.74;
        ctx.fillStyle = foam;
        ctx.fillRect(x, depth, 1, phase < 0 || crest < 0 ? 1 : 2);
        if (phase < 0 || phase > 0.74 || (coast && !coast.land[x])) continue;
        const arc = 4 * phase * (0.74 - phase) * strength;
        const lift = Math.round(arc * (5 + crest * 2.7));
        ctx.globalAlpha = envelope * 0.63;
        ctx.fillRect(x, y - lift, 1, lift + 1);
        if (crest > 0.7) ctx.fillRect(x + Math.round(phase * 4) * e.direction, y - lift * 2, 1, 1);
      }
    }
  }

  function spray(ctx, e, age, width, y, offset, coast, chop) {
    const alpha = ctx.globalAlpha;
    const center = width * (e.anchor + (age / e.duration - 0.5) * e.direction);
    ctx.fillStyle = foam;
    for (let i = 0; i < 32; i++) {
      const t = (i * 0.618 + age * 0.69) % 1;
      const x = Math.round(center + Math.sin(i * 2.37 + e.phase) * 43);
      const base = y + 5 + (i * 17 % 21);
      ctx.globalAlpha = 0.55 * alpha * Math.sin(t * Math.PI);
      ctx.fillRect(x, base, 2 + i % 5, 1);
      ctx.fillRect(x + (3 + i % 5) * e.direction, base - Math.round(t * (1 - t) * 13 * chop), 1, 1);
    }
  }

  return function draw(ctx, width, horizon, time, offset, coast, chop) {
    if (walkers) {
      if (coast) {
        for (const path of coast.paths) walk(ctx, width, horizon, time, path.center, path.range, path.phase);
      } else {
        walk(ctx, width, horizon, time, width / 2, Math.max(1, width * 0.32), phase);
      }
    }
    if (bugs) fireflies(ctx, width, horizon, time, offset);
    const crossing = Math.floor(time / crossingPeriod);
    if (boat?.index !== crossing) boat = voyage(crossing);
    if (boat.position && time >= boat.start && time < boat.start + boat.duration) {
      sailboat(ctx, boat, time - boat.start, width, horizon);
    }
    const interval = Math.floor(time / 14);
    if (gust?.index !== interval) gust = weatherEvent(interval);
    const age = time - gust.start;
    if (age < 0 || age >= gust.duration) return;
    if (gust.origin === undefined) gust.origin = offset;
    ctx.globalAlpha = Math.min(1, age, gust.duration - age);
    gust.draw(ctx, gust, age, width, horizon, offset, coast, chop);
    ctx.globalAlpha = 1;
  };
}
