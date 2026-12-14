// Two independent rhythms leave quiet stretches between passing visitors and
// short bursts of weather. Everything moves on the player's pausable clock.
function createShoreEvents(seed, palette) {
  const foam = interpolateColor(palette.haze, '#e1f8f9', 0.76);
  const hull = interpolateColor(palette.ink, '#382a35', 0.38);
  const sail = interpolateColor(palette.light, '#fff0d6', 0.57);
  const shirt = interpolateColor(palette.neon, '#ffa342', 0.52);
  const glow = interpolateColor(palette.light, '#fff88c', 0.68);
  const visitors = [walk, sailboat, fireflies];
  const gusts = [breakers, spray];
  let visitor, gust;

  function event(time, choices, period, salt, last) {
    const index = Math.floor(time / period);
    if (last?.index === index) return last;
    const random = terrainRandom(seed ^ salt, index);
    const draw = choices[Math.floor(random() * choices.length)];
    const duration = draw === sailboat ? 21 + random() * 4 :
      choices === visitors ? 9 + random() * 6 : 4.5 + random() * 2;
    return {
      index, draw, duration, start: index * period + 1 + random() * (period - duration - 2),
      direction: random() < 0.5 ? -1 : 1, anchor: 0.2 + random() * 0.6,
      phase: random() * 6.28, pair: random() < 0.37, speed: 2.7 + random() * 1.5
    };
  }

  // Find a continuous stretch of the moving foreground, never a gap between islands.
  function footpath(land, width, target, length) {
    if (!land) return Math.max(length, Math.min(width - length, target));
    let best, run = 0;
    for (let x = 0; x < width; x++) {
      run = land[x] ? run + 1 : 0;
      if (run < length * 2 + 1) continue;
      const mid = x - length;
      if (best === undefined || Math.abs(mid - target) < Math.abs(best - target)) best = mid;
    }
    return best;
  }

  function walk(ctx, e, age, width, y, offset, land) {
    const half = Math.min(Math.floor(width / 6), Math.ceil(e.duration * e.speed / 2));
    const group = e.pair ? 2 : 1;
    if (e.center === undefined) {
      let mid;
      for (e.range = half; e.range >= 6; e.range -= 3) {
        mid = footpath(land, width, e.anchor * width, e.range + 4 * group);
        if (mid !== undefined) break;
      }
      if (mid === undefined) return;
      e.center = mid + offset;
    }
    for (let i = 0; i < group; i++) {
      const x = Math.round(e.center - offset + e.direction * (e.range * (age * 2 / e.duration - 1) - 6 * i));
      if (x < 1 || x >= width - 1 || (land && !land[x])) continue;
      const stride = Math.sin(age * 5.7 + i * 1.9);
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

  function sailboat(ctx, e, age, width, y) {
    const t = age / e.duration;
    const dir = e.direction;
    const h = Math.max(9, Math.min(18, Math.round(y * 0.115)));
    const half = Math.round(h * 0.51);
    const x = Math.round((dir > 0 ? t : 1 - t) * (width + h * 2) - h);
    const base = y + Math.round(5 + h * e.anchor + 0.7 * Math.sin(age * 2.1));
    const row = (a, b, height, color) => {
      const left = x + (dir > 0 ? a : -b);
      ctx.fillStyle = color;
      ctx.fillRect(left, base - height, b - a + 1, 1);
      if (height % 3 === 1) return;
      ctx.fillStyle = color + '60';
      ctx.fillRect(left + Math.round(Math.sin(height + age * 3) * 2), base + 2 + height, b - a + 1, 1);
    };
    for (let i = 3; i < h; i++) {
      const spread = Math.floor((h - i) * 0.41);
      row(-spread, 0, i, sail);
      if (spread > 1) row(2, spread, i, palette.neon);
    }
    row(0, 2, h, shirt);
    row(-half, half, 2, hull);
    row(-half + 1, half - 1, 1, hull);
    row(-half + 2, half - 2, 0, hull);
    ctx.fillStyle = foam + 'ab';
    for (let j = 0; j < 4; j++) {
      ctx.fillRect(x - dir * (half + j * 4) - 2, base + (j % 2) + 1, 3, 1);
    }
  }

  function fireflies(ctx, e, age, width, y, offset) {
    const alpha = ctx.globalAlpha;
    ctx.fillStyle = glow;
    for (let i = 0; i < 23; i++) {
      const p = e.phase + i * 2.4;
      const x = Math.round(width * e.anchor - (offset - e.origin) + Math.sin(p) * 26 + Math.cos(p + age * 0.67) * 9);
      const dy = Math.round(4 + (0.5 + 0.5 * Math.sin(i * 7.2 + age * 0.47)) * 17 + 3 * Math.cos(age * 1.9 + i));
      const pulse = Math.max(0, Math.sin(p + age * (1.6 + i % 3 * 0.23)));
      ctx.globalAlpha = alpha * pulse * 0.18;
      ctx.fillRect(x - 1, y - dy - 1, 3, 3);
      ctx.globalAlpha = alpha * pulse;
      ctx.fillRect(x, y - dy, 1, 1);
      ctx.globalAlpha *= 0.4;
      ctx.fillRect(x + Math.round(Math.sin(i + age * 2)), y + Math.round(dy * 0.62), 2, 1);
    }
  }

  function breakers(ctx, e, age, width, y, offset, land, chop) {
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
        if (phase < 0 || phase > 0.74 || (land && !land[x])) continue;
        const arc = 4 * phase * (0.74 - phase) * strength;
        const lift = Math.round(arc * (5 + crest * 2.7));
        ctx.globalAlpha = envelope * 0.63;
        ctx.fillRect(x, y - lift, 1, lift + 1);
        if (crest > 0.7) ctx.fillRect(x + Math.round(phase * 4) * e.direction, y - lift * 2, 1, 1);
      }
    }
  }

  function spray(ctx, e, age, width, y, offset, land, chop) {
    const alpha = ctx.globalAlpha;
    const center = e.anchor * width - (offset - e.origin) + (age / e.duration - 0.5) * width * e.direction;
    ctx.fillStyle = foam;
    for (let i = 0; i < 32; i++) {
      const t = (i * 0.618 + age * 0.69) % 1;
      const x = Math.round(center + Math.sin(i * 2.37 + e.phase) * 43 + e.direction * t * 9);
      const base = y + 5 + (i * 17 % 21);
      ctx.globalAlpha = 0.55 * alpha * Math.sin(t * Math.PI);
      ctx.fillRect(x, base, 2 + i % 5, 1);
      ctx.fillRect(x + Math.round(t * 7) * e.direction, base - Math.round(t * (1 - t) * 13 * chop), 1, 1);
    }
  }

  return function draw(ctx, width, horizon, time, offset, land, chop) {
    visitor = event(time, visitors, 29, 0x5bf03635, visitor);
    gust = event(time, gusts, 14, 0x3425a11d, gust);
    for (const e of [gust, visitor]) {
      const age = time - e.start;
      if (age < 0 || age >= e.duration) continue;
      if (e.origin === undefined) e.origin = offset;
      ctx.globalAlpha = Math.min(1, age, e.duration - age);
      e.draw(ctx, e, age, width, horizon, offset, land, chop);
      ctx.globalAlpha = 1;
    }
  };
}
