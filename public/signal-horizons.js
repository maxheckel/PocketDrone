// Long, quiet horizons. Keep the spacing irregular without letting neighbouring
// structures overlap. All dimensions are in the visualizer's logical pixels.
function horizonSites(width, origin, seed, spacing, draw) {
  const site = i => {
    const random = terrainRandom(seed, i);
    return { x: Math.round((i + 0.37 + random() * 0.26) * spacing) - origin, random };
  };
  let current = site(Math.floor(origin / spacing) - 1);
  for (let i = Math.floor(origin / spacing); current.x < width + spacing; i++) {
    const next = site(i);
    draw(current.x, current.random, next.x, i - 1);
    current = next;
  }
}

function quietHills(ctx, width, y, p, seed, origin, height) {
  const phase = cityRandom(seed)() * 6.28;
  for (const layer of [1, 0.55]) {
    const shade = interpolateColor(p.far, p.haze, layer * 0.43);
    shoreProfile(ctx, width, y, shade, x => {
      const t = (x + origin) / Math.max(12, y * 0.26) / layer + phase;
      const roll = 0.57 + 0.28 * Math.sin(t) + 0.13 * Math.sin(t * 2.4) + 0.05 * Math.cos(t * 4);
      return y - Math.round(roll * height * y * layer);
    });
  }
}

function shoreLamp(ctx, x, y, p, size) {
  ctx.fillStyle = p.shadow;
  ctx.fillRect(x, y - size, 1, size);
  ctx.fillRect(x - 2, y - size - 1, 5, 1);
  ctx.fillStyle = p.light + '22';
  ctx.fillRect(x - 4, y - size - 2, 9, 6);
  ctx.fillStyle = p.light;
  ctx.fillRect(x - 1, y - size, 3, 2);
}

function paintLastStation(ctx, width, y, p, seed, near, origin) {
  if (!near) return quietHills(ctx, width, y, p, seed, origin, 0.32);
  const platform = y - 6;
  const spacing = Math.max(125, Math.round(y * 1.55));
  const trim = interpolateColor(p.far, p.light, 0.42);
  const glass = interpolateColor(p.water, p.light, 0.32);
  ctx.fillStyle = p.building;
  ctx.fillRect(0, platform, width, 7);
  ctx.fillStyle = trim;
  ctx.fillRect(0, platform, width, 1);
  horizonSites(width, origin, seed, spacing, (x, r, next, index) => {
    const w = Math.round(spacing * (0.17 + 0.105 * r()));
    const side = r() < 0.5 ? -1 : 1;
    // Some stretches of platform have only a station clock and a single lamp.
    if (index % 2 && r() < 0.55) {
      shoreLamp(ctx, x - w, platform, p, 19);
      ctx.fillStyle = p.shadow;
      ctx.fillRect(x, platform - 17, 2, 17);
      ctx.fillRect(x - 4, platform - 26, 10, 10);
      ctx.fillStyle = p.light;
      ctx.fillRect(x - 3, platform - 25, 8, 8);
      ctx.fillStyle = p.ink;
      ctx.fillRect(x + 1, platform - 24, 1, 4);
      ctx.fillRect(x - 1, platform - 21, 2, 1);
      return;
    }
    const roof = platform - Math.round(14 + y * (0.065 + r() * 0.056));
    const gap = Math.floor(w * 0.69);
    ctx.fillStyle = p.shadow;
    for (const post of [x - gap, x, x + gap]) {
      ctx.fillRect(post, roof, 2, platform - roof);
      for (let i = 0; i < 6; i++) ctx.fillRect(post - 5 + i, roof + 2 + i, 12 - i * 2, 1);
    }
    ctx.fillRect(x - w, roof, 2 * w, 4);
    ctx.fillStyle = trim;
    ctx.fillRect(x - w - 1, roof - 1, 2 * w + 2, 1);
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(side, 1);
    ctx.translate(-x, 0);
    ctx.fillStyle = glass + '82';
    ctx.fillRect(x + 2, roof + 4, gap - 2, platform - roof - 5);
    ctx.fillStyle = p.light;
    for (const sign of [x - gap + 4, x + 4]) ctx.fillRect(sign, roof + 4, gap - 7, 1);
    ctx.fillStyle = p.ink;
    ctx.fillRect(x + 4, roof + 7, gap - 7, 6);
    ctx.fillStyle = p.neon;
    ctx.fillRect(x + 6, roof + 9, gap - 11, 1);
    ctx.fillStyle = p.shadow;
    ctx.fillRect(x - gap + 3, platform - 6, gap - 6, 2);
    ctx.fillRect(x - gap + 2, platform - 3, gap - 4, 1);
    for (const leg of [x - gap + 4, x - 5]) ctx.fillRect(leg, platform - 2, 1, 2);
    ctx.restore();
    shoreLamp(ctx, x - w - 11, platform, p, platform - roof - 2);
    const rail = x + w + 5;
    const end = Math.min(rail + 23, next - Math.round(spacing * 0.31) - 14);
    ctx.fillStyle = p.building;
    for (let i = rail; i < end; i += 5) ctx.fillRect(i, platform - 4, 1, 4);
    ctx.fillRect(rail, platform - 4, end - rail, 1);
  });
}

function paintTidalGates(ctx, width, y, p, seed, near, origin) {
  const distant = interpolateColor(p.far, p.haze, 0.35);
  const red = interpolateColor(p.building, '#dc4731', p.daylight ? 0.85 : 0.56);
  const rim = interpolateColor(red, p.light, 0.4);
  horizonSites(width, origin, seed, Math.max(104, Math.round(y * 1.42)), (x, r) => {
    const h = Math.round((0.24 + r() * 0.19) * y);
    const half = Math.round(h * 0.42);
    const radius = Math.max(22, half * 2 + Math.floor(r() * 12));
    const phase = r() * 6.28;
    for (let i = -radius; i <= radius; i++) {
      const rise = (1 - i * i / (radius * radius)) * (near ? 4 : 7 + 4 * Math.cos(i * 0.13 + phase));
      const top = y - Math.round(rise + r());
      ctx.fillStyle = near ? p.shadow : distant;
      ctx.fillRect(x + i, top, 1, y - top + 1);
      ctx.fillStyle = near ? p.far : p.far + '99';
      ctx.fillRect(x + i, top, 1, 1);
    }
    if (!near) return;
    if (r() < 0.22) {
      for (const post of [x - 7, x + 7]) {
        ctx.fillStyle = p.shadow;
        ctx.fillRect(post - 1, y - 11, 3, 9);
        ctx.fillRect(post - 3, y - 13, 7, 2);
        ctx.fillRect(post - 2, y - 14, 5, 1);
        ctx.fillStyle = p.light;
        ctx.fillRect(post - 1, y - 11, 3, 3);
      }
      return;
    }
    const top = y - h - 4;
    const thick = Math.max(2, Math.round(h * 0.092));
    for (let j = 0; j < h; j++) {
      const dx = Math.round(half * (0.86 + j / h * 0.14));
      for (const left of [x - dx, x + dx - thick]) {
        ctx.fillStyle = j > h * 0.82 ? p.ink : red;
        ctx.fillRect(left, top + j, thick, 1);
        ctx.fillStyle = rim;
        ctx.fillRect(left, top + j, 1, 1);
      }
    }
    ctx.fillStyle = red;
    ctx.fillRect(x - half - 3, top + Math.round(h * 0.23), 2 * half + 6, thick - 1);
    ctx.fillRect(x - 2, top, 4, Math.round(h * 0.23));
    const roof = Math.round(half * 1.55);
    for (let i = -roof; i <= roof; i++) {
      const v = top - Math.round(3 * (i / roof) ** 4);
      ctx.fillStyle = red;
      ctx.fillRect(x + i, v, 1, thick);
      ctx.fillStyle = p.ink;
      ctx.fillRect(x + i, v - 2, 1, 2);
    }
    ctx.fillStyle = p.light;
    ctx.fillRect(x - 1, top + thick, 2, 3);
  });
}

function paintSaltWires(ctx, width, y, p, seed, near, origin) {
  if (!near) quietHills(ctx, width, y, p, seed, origin, 0.10);
  const spacing = Math.max(54, Math.round(y * (near ? 1.05 : 0.47)));
  const height = r => Math.round(y * (0.32 + r() * 0.12) * (near ? 1 : 0.37));
  const color = near ? p.shadow : interpolateColor(p.far, p.haze, 0.26);
  const arm = near ? 6 : 2;
  // Heights derive from the pole's world index on both sides of the span.
  const top = i => y - height(terrainRandom(seed ^ 0x3572be, i));
  horizonSites(width, origin, seed, spacing, (x, r, next, index) => {
    const a = top(index), b = top(index + 1);
    const sag = spacing * (0.055 + r() * 0.04);
    ctx.fillStyle = color;
    ctx.fillRect(x, a - 2, near ? 2 : 1, y - a + 3);
    for (const k of near ? [0, 5] : [0]) {
      ctx.fillRect(x - arm, a + k, 2 * arm + 1, 1);
      for (const i of [-arm, arm]) ctx.fillRect(x + i, a + k - 2, 1, 2);
      ctx.fillStyle = color + (near ? 'bc' : '88');
      for (let i = x; i < next; i++) {
        const t = (i - x) / (next - x);
        const v = a + (b - a) * t + 4 * t * (1 - t) * (sag + k * 0.43);
        ctx.fillRect(i, Math.round(v) + k - 1, 1, 1);
      }
      ctx.fillStyle = color;
    }
    if (near) {
      ctx.fillStyle = p.neon;
      ctx.fillRect(x, a + 9, 2, 2);
      ctx.fillStyle = p.light + '66';
      ctx.fillRect(x + 4, y - 2, Math.floor(spacing * 0.37), 1);
    }
  });
}

function paintWillowMarsh(ctx, width, y, p, seed, near, origin) {
  if (!near) quietHills(ctx, width, y, p, seed, origin, 0.21);
  const leaf = interpolateColor(near ? p.building : p.far, '#628868', near ? 0.34 : 0.17);
  const light = interpolateColor(leaf, p.haze, 0.35);
  const bark = near ? p.shadow : p.far;
  const gap = Math.max(72, Math.round(y * (near ? 1.22 : 0.58)));
  horizonSites(width, origin, seed, gap, (x, r) => {
    const h = Math.max(13, Math.round(y * (0.29 + 0.21 * r()) * (near ? 1 : 0.44)));
    const lean = h * (r() - 0.5) * 0.46;
    const crown = x + Math.round(lean);
    const radius = Math.round(h * (0.47 + r() * 0.21));
    ctx.fillStyle = bark;
    for (let i = 0; i < h * 0.83; i++) {
      const trunk = x + Math.round(lean * i / h + Math.sin(i / h * 7) * h * 0.04);
      ctx.fillRect(trunk - 1, y - i, Math.ceil((h - i) * 0.084), 1);
      if (i > h * 0.38) {
        const fork = Math.round((i - h * 0.38) * 0.72);
        for (const d of [-1, 1]) ctx.fillRect(trunk + d * fork, y - i, 2, 1);
      }
    }
    for (let i = -radius; i <= radius; i++) {
      const arch = Math.sqrt(1 - (i / radius) ** 2);
      const top = y - Math.round(h * (0.61 + arch * 0.39 + Math.sin(i * 0.42) * 0.035 + r() * 0.05));
      const fringe = 0.23 * Math.sin(i * 0.47) + Math.abs(i / radius) * 0.42;
      const drop = Math.max(1, Math.round(h * (arch * 0.28 + fringe * 0.57 + r() * 0.25)));
      ctx.fillStyle = r() < 0.26 ? bark : leaf;
      ctx.fillRect(crown + i, top, 1, Math.min(drop, y - top - 2));
      ctx.fillStyle = light;
      ctx.fillRect(crown + i, top, 1, 1 + Math.floor(r() * arch * h * 0.13));
      if (r() < 0.24) ctx.fillRect(crown + i, top + Math.floor(drop * 0.62), 1, 2);
    }
  });
  if (!near) return;
  shoreFeatures(width, origin, seed ^ 443, 24, 8, (x, world, r) => {
    for (let i = -7; i < 8; i++) {
      const height = Math.round(1 + r() * (9 - Math.abs(i)));
      ctx.fillStyle = leaf;
      ctx.fillRect(x + i, y - height, 1, height + 1);
      if (height < 5) continue;
      ctx.fillStyle = interpolateColor(p.far, '#ba7743', 0.55);
      ctx.fillRect(x + i, y - height - 3, 1, 3);
    }
  });
}

function paintViaduct(ctx, width, y, p, seed, near, origin) {
  if (!near) return quietHills(ctx, width, y, p, seed, origin, 0.41);
  const spacing = Math.max(34, Math.round(y * (0.38 + cityRandom(seed)() * 0.18)));
  const deck = y - Math.round(spacing * 0.72);
  const stone = interpolateColor(p.building, '#957e6a', 0.32);
  const trim = interpolateColor(stone, p.haze, 0.44);
  horizonSites(width, origin, seed, spacing, (x, r, next) => {
    const span = next - x;
    const radius = Math.floor(span * 0.41);
    for (let i = 0; i < span; i++) {
      const dx = i - span / 2;
      const arch = Math.sqrt(Math.max(0, 1 - (dx / radius) ** 2));
      const foot = Math.abs(dx) >= radius ? y : deck + 6 + Math.round((1 - arch) * (y - deck - 8));
      ctx.fillStyle = p.shadow;
      ctx.fillRect(x + i, deck, 1, foot - deck + 1);
      ctx.fillStyle = stone;
      ctx.fillRect(x + i, deck, 1, foot - deck - 2);
      ctx.fillStyle = i % 5 ? trim : stone;
      ctx.fillRect(x + i, foot - deck > 6 ? foot - 4 : deck + 2, 1, 2);
      if (i % 4 === 0) ctx.fillRect(x + i, deck - 3, 1, 3);
    }
    ctx.fillStyle = p.shadow;
    ctx.fillRect(x, deck - 3, span, 1);
    ctx.fillRect(x, deck, span, 2);
    ctx.fillStyle = trim;
    ctx.fillRect(x, deck + 2, span, 1);
    ctx.fillRect(x - 4, y - 6, 8, 1);
    if (r() < 0.42) shoreLamp(ctx, x, deck, p, 9);
  });
}

function paintBambooInlet(ctx, width, y, p, seed, near, origin) {
  const dark = near ? p.shadow : interpolateColor(p.far, p.haze, 0.39);
  const stem = interpolateColor(dark, '#769b65', near ? 0.31 : 0.13);
  const rim = interpolateColor(stem, p.haze, near ? 0.36 : 0.17);
  const gap = Math.max(46, Math.round(y * (near ? 0.82 : 0.44)));
  horizonSites(width, origin, seed, gap, (x, r) => {
    const count = Math.floor(3 + r() * 5);
    for (let i = 0; i < count; i++) {
      const base = x + Math.round((r() - 0.5) * gap * 0.54);
      const h = Math.max(10, Math.round(y * (near ? 1 : 0.54) * (0.33 + r() * 0.47)));
      const lean = (r() - 0.5) * 0.38;
      const segment = Math.max(5, Math.round(h * 0.16));
      const girth = near && h > 32 ? 3 : 2;
      for (let j = 0; j < h; j++) {
        const left = base + Math.round(lean * j);
        ctx.fillStyle = j % segment ? stem : dark;
        ctx.fillRect(left, y - j, girth, 1);
        ctx.fillStyle = rim;
        ctx.fillRect(left, y - j, j % segment === 1 ? girth : 1, 1);
        if ((j % segment || j < h * 0.32) && j !== h - 1) continue;
        const dir = r() < 0.5 ? 1 : -1;
        const reach = Math.floor(5 + r() * (near ? 15 : 7));
        for (let k = 0; k < reach; k++) {
          const tip = y - j - Math.round(0.58 * k - 0.018 * k * k);
          ctx.fillStyle = dark;
          ctx.fillRect(left + k * dir, tip, 1, 1);
          if (k % 3 === 0) {
            const side = r() < 0.3 ? -1 : 1;
            ctx.fillStyle = near && r() < 0.65 ? dark : stem;
            for (let s = 0; s < 7; s++) {
              ctx.fillRect(left + (k + s) * dir, tip + side * Math.round(s * 0.66), 1, s === 0 || s > 4 ? 1 : near ? 3 : 2);
            }
          }
        }
      }
    }
  });
}

function paintEmptyBeach(ctx, width, y, p, seed, near, origin) {
  if (!near) return quietHills(ctx, width, y, p, seed, origin, 0.12);
  const sand = interpolateColor(p.far, '#f1cf95', p.daylight ? 0.85 : 0.54);
  const pale = interpolateColor(p.light, '#fff6e4', 0.55);
  const spacing = Math.max(90, Math.round(y * 0.97));
  shoreProfile(ctx, width, y, sand, i => y - 4 - Math.round(1.5 * Math.sin((i + origin) * 0.062)));
  horizonSites(width, origin, seed, spacing, (x, r) => {
    const size = Math.round(6 + y * (0.04 + r() * 0.06));
    const colors = ['#ea6a57', '#4bafb6', '#6578aa', '#e6af51'];
    const paint = interpolateColor(p.building, colors[Math.floor(r() * colors.length)], 0.68);
    const stripe = 2 + Math.floor(r() * 4);
    const floor = y - 10;
    const top = floor - size;
    ctx.fillStyle = p.shadow;
    for (const dx of [-size + 2, size - 3]) ctx.fillRect(x + dx, floor, 2, 8);
    ctx.fillRect(x - size - 1, floor, size * 2 + 2, 2);
    for (let dx = -size; dx <= size; dx++) {
      const rise = Math.floor(0.74 * (size - Math.abs(dx)));
      ctx.fillStyle = Math.floor((dx + size) / stripe) % 2 ? pale : paint;
      ctx.fillRect(x + dx, top - rise, 1, size + rise);
      ctx.fillStyle = p.shadow;
      ctx.fillRect(x + dx, top - rise - 2, 1, 3);
    }
    ctx.fillStyle = p.building;
    ctx.fillRect(x - 3, floor - size + 1, 7, size - 1);
    ctx.fillRect(x - 2, top - 5, 5, 2);
    ctx.fillStyle = pale;
    ctx.fillRect(x + 2, floor - 4, 1, 1);
    if (r() < 0.41) return;
    const pole = x + Math.floor(spacing * (0.34 + r() * 0.07));
    ctx.fillStyle = p.shadow;
    ctx.fillRect(pole, y - 16, 1, 13);
    for (let i = -10; i <= 10; i++) {
      ctx.fillStyle = Math.floor((i + 10) / 4) % 2 ? pale : paint;
      const dy = Math.round(5 * (i / 10) ** 2);
      ctx.fillRect(pole + i, y - 19 + dy, 1, 6 - dy);
    }
  });
}

// Use identical world coordinates for cached towers and live blades. Drawing
// the blades on the composed layer also gives them moving reflections.
function paintWindFarm(ctx, width, y, p, seed, near, origin, time) {
  const gap = Math.max(46, Math.round(y * (near ? 1.1 : 0.54)));
  const tower = interpolateColor(near ? p.building : p.far, p.light, near ? 0.68 : 0.32);
  const shade = near ? p.building : p.far;
  horizonSites(width, origin, seed, gap, (x, r) => {
    const height = Math.round(gap * (0.29 + 0.13 * r()));
    const hub = y - height;
    const radius = Math.floor(height * 0.76);
    if (time === undefined) {
      ctx.fillStyle = shade;
      ctx.fillRect(x - 1, hub, near ? 3 : 2, height);
      ctx.fillStyle = tower;
      ctx.fillRect(x - 1, hub, near ? 2 : 1, height);
      const jetty = Math.floor(gap * (0.16 + 0.13 * r()));
      ctx.fillStyle = shade;
      for (let i = -jetty; i < jetty; i++) {
        const rise = Math.round((1 - Math.abs(i) / jetty) * 3 + r());
        ctx.fillRect(x + i, y - rise, 1, rise + 1);
      }
      return;
    }
    const angle = r() * 6.28 + time * (0.27 + r() * 0.22);
    ctx.fillStyle = tower;
    for (let i = 0; i < 3; i++) {
      const dx = Math.cos(angle + i * 2 * Math.PI / 3);
      const dy = Math.sin(angle + i * 2 * Math.PI / 3);
      for (let j = 0; j < radius; j++) {
        const weight = near && j > 1 && j < radius * 0.49 ? 2 : 1;
        ctx.fillRect(x + Math.round(j * dx), hub + Math.round(j * dy), weight, weight);
      }
    }
    ctx.fillStyle = shade;
    ctx.fillRect(x - 1, hub - 1, 3, 3);
    ctx.fillStyle = p.light;
    ctx.fillRect(x, hub, 1, 1);
  });
}

function paintMistPillars(ctx, width, y, p, seed, near, origin) {
  const gap = Math.max(41, Math.round(y * (near ? 0.97 : 0.59)));
  const rock = interpolateColor(near ? p.building : p.far, p.haze, near ? 0.06 : 0.28);
  const shades = [0, 0.09, 0.18, 0.28].map(t => interpolateColor(rock, p.haze, t));
  const mist = ctx.createLinearGradient(0, y * 0.68, 0, y);
  mist.addColorStop(0, p.haze + '00');
  mist.addColorStop(1, p.haze + (near ? '52' : '9a'));
  horizonSites(width, origin, seed, gap, (x, r) => {
    const count = near ? 2 : 3;
    for (let k = 0; k < count; k++) {
      const center = x + Math.round((r() - 0.5) * gap * 0.58);
      const radius = Math.round(gap * (0.2 + r() * 0.2));
      const height = y * (near ? 0.42 : 0.65) * (0.46 + r() * 0.52);
      const skew = (r() - 0.5) * 0.44;
      for (let i = -radius; i <= radius; i++) {
        const t = i / radius;
        const cap = 1 / (1 + Math.pow(Math.abs(t + skew) * 1.88, 4));
        const ridge = 0.86 + Math.sin(i * 0.48) * 0.048 + Math.cos(i * 0.19) * 0.11;
        const rise = Math.round((height * cap * ridge + y * 0.08) * (1 - t ** 8) + r() * 2);
        const top = y - rise;
        const shade = Math.max(0, Math.min(3, Math.floor(1 - t * 3 + Math.sin(i * 0.71))));
        ctx.fillStyle = shades[shade];
        ctx.fillRect(center + i, top, 1, rise + 1);
        ctx.fillStyle = rock;
        ctx.fillRect(center + i, top, 1, 2 + Math.floor(r() * 4));
        if (rise > height * 0.35 && r() < 0.085) {
          ctx.fillRect(center + i, top - 4, 1, 5);
          ctx.fillRect(center + i - 2, top - 5, 5, 2);
        }
      }
    }
  });
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, width, y + 1);
  if (near) quietHills(ctx, width, y, { ...p, far: p.shadow }, seed ^ 994, origin, 0.09);
}
