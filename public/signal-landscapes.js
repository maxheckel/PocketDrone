// Anchors are indexed in world space so every chunk paints the same part of a feature.
function shoreFeatures(width, origin, seed, spacing, reach, paint) {
  const first = Math.floor((origin - reach) / spacing);
  const last = Math.floor((origin + width + reach) / spacing);
  for (let index = first; index <= last; index++) {
    const random = terrainRandom(seed, index);
    const worldX = Math.round((index + 0.18 + random() * 0.64) * spacing);
    paint(worldX - origin, worldX, random);
  }
}

function shoreProfile(ctx, width, base, color, topAt) {
  ctx.fillStyle = color;
  for (let x = 0; x < width; x++) {
    const top = topAt(x);
    ctx.fillRect(x, top, 1, base + 1 - top);
  }
}

function paintDuneShore(ctx, width, horizon, palette, seed, foreground, origin) {
  const phase = cityRandom(seed)() * Math.PI * 2;
  const sand = interpolateColor(foreground ? palette.building : palette.far, '#d79c63', foreground ? 0.62 : 0.74);
  const shade = interpolateColor(sand, palette.shadow, 0.30);
  const slopingSand = interpolateColor(sand, shade, 0.45);
  const rim = interpolateColor(sand, palette.light, 0.4);
  const rise = horizon * (foreground ? 0.22 : 0.49);
  const frequency = foreground ? 0.051 : 0.024;
  for (let x = 0; x < width; x++) {
    const worldX = origin + x;
    const curve = worldX * frequency + Math.sin(worldX * 0.019 + phase) * 0.94 + phase;
    const shoulder = ((Math.sin(curve) + 1) / 2) ** 1.45;
    const top = horizon - Math.max(2, Math.round(rise * (0.14 + shoulder * 0.86)));
    const slope = Math.cos(curve);
    ctx.fillStyle = slope < -0.31 ? shade : slope < 0.05 ? slopingSand : sand;
    ctx.fillRect(x, top, 1, horizon - top + 1);
    ctx.fillStyle = rim;
    ctx.fillRect(x, top, 1, 1);
    const stripe = Math.round(top + (horizon - top) * 0.42);
    if (Math.sin(curve + 0.35) > -0.4 && stripe > top + 2) {
      ctx.fillStyle = rim + '61';
      ctx.fillRect(x, stripe, 1, 1);
    }
  }
  if (!foreground) return;
  shoreFeatures(width, origin, seed, 23, 8, (x, _worldX, random) => {
    if (random() < 0.29) return;
    const reed = 2 + Math.floor(random() * horizon * 0.056);
    const bottom = horizon - 1 - Math.floor(random() * 3);
    ctx.fillStyle = shade;
    ctx.fillRect(x, bottom - reed, 1, reed + 1);
    ctx.fillRect(x - 2, bottom - reed, 2, 1);
    ctx.fillRect(x + 2, bottom - reed + 2, 1, Math.max(1, reed - 2));
  });
}

function paintRedCanyon(ctx, width, horizon, palette, seed, foreground, origin) {
  if (foreground) {
    const phase = seed % 55;
    const ridge = x => horizon - Math.max(2, Math.round(horizon * (0.06 + 0.032 * Math.sin((origin + x) * 0.08 + phase))));
    const clay = interpolateColor(palette.shadow, '#805344', 0.54);
    shoreProfile(ctx, width, horizon, clay, ridge);
    ctx.fillStyle = interpolateColor(clay, palette.light, 0.28);
    for (let x = 0; x < width; x++) ctx.fillRect(x, ridge(x), 1, 1);
    return;
  }
  const sandstone = interpolateColor(palette.far, '#bc624c', 0.7);
  const strata = [
    sandstone, interpolateColor(sandstone, '#eaa477', 0.56), interpolateColor(sandstone, '#673948', 0.48)
  ];
  const spacing = Math.max(49, Math.round(horizon * 0.75));
  shoreFeatures(width, origin, seed, spacing, spacing * 1.7, (x, _worldX, random) => {
    const height = Math.round(horizon * (0.27 + random() * 0.35));
    const crest = 3 + Math.floor(random() * spacing * 0.33);
    const flare = spacing * (0.28 + random() * 0.47);
    const tilt = (random() - 0.5) * 0.34;
    for (let row = 0; row <= height; row++) {
      const ledge = Math.floor(row / 3) * 1.1;
      const half = crest + Math.floor(flare * (row / height) ** 2.2 + ledge * 0.35);
      const center = x + Math.round(row * tilt);
      const y = horizon - height + row;
      ctx.fillStyle = strata[row % 9 < 2 ? 1 : row % 9 > 6 ? 2 : 0];
      ctx.fillRect(center - half, y, half * 2 + 1, 1);
      ctx.fillStyle = palette.shadow + '66';
      ctx.fillRect(center + Math.round(half * 0.32), y, Math.ceil(half * 0.68) + 1, 1);
    }
  });
}

function paintGlacialFjord(ctx, width, horizon, palette, seed, foreground, origin) {
  const ice = interpolateColor(palette.light, '#b4edf6', 0.69);
  const deepIce = interpolateColor(palette.building, '#406f9d', 0.65);
  const blueIce = interpolateColor(ice, deepIce, 0.39);
  const spacing = Math.max(38, Math.round(horizon * (foreground ? 0.73 : 0.95)));
  shoreFeatures(width, origin, seed, spacing, spacing * 1.4, (x, _worldX, random) => {
    const height = Math.max(5, Math.round(horizon * (foreground ? 0.09 + random() * 0.2 : 0.32 + random() * 0.28)));
    const span = Math.round(spacing * (0.17 + random() * (foreground ? 0.38 : 0.72)));
    const face = 0.27 + random() * 0.43;
    const cracks = 3 + Math.floor(random() * 4);
    for (let column = -span; column <= span; column++) {
      const offset = column / span;
      const slope = Math.max(0, Math.min(1, 1.05 - Math.abs(offset + 0.12) ** 2 * 0.91));
      const fissure = Math.sin(column * 0.29 + face * 12);
      const rise = Math.round(height * slope + fissure * 1.8);
      if (rise < 2) continue;
      const top = horizon - rise;
      const shadow = offset > face - 0.58 + fissure * 0.08;
      ctx.fillStyle = shadow ? deepIce : blueIce;
      ctx.fillRect(x + column, top, 1, rise + 1);
      ctx.fillStyle = shadow ? blueIce : ice;
      ctx.fillRect(x + column, top, 1, Math.max(1, Math.round(rise * (shadow ? 0.15 : 0.30))));
      if (fissure > 0.70 && column % cracks !== 0) {
        ctx.fillStyle = deepIce;
        ctx.fillRect(x + column, top + Math.floor(rise * 0.32), 1, Math.max(1, Math.floor(rise * 0.53)));
      }
    }
  });
}

function paintVolcanicCaldera(ctx, width, horizon, palette, seed, foreground, origin) {
  const phase = (seed >>> 24) * 0.27;
  if (foreground) {
    shoreProfile(ctx, width, horizon, interpolateColor(palette.shadow, '#24202e', 0.48), x => (
      horizon - Math.max(2, Math.round(horizon * (0.06 + Math.sin((x + origin) * 0.066 + phase) * 0.04)))
    ));
    shoreFeatures(width, origin, seed, 26, 12, (x, _worldX, random) => {
      const height = 2 + Math.floor(random() * horizon * 0.065);
      ctx.fillStyle = interpolateColor(palette.building, '#483641', 0.48);
      ctx.fillRect(x, horizon - height, 2 + Math.floor(random() * 8), height);
      ctx.fillRect(x + 2, horizon - height - 1, 3, 1);
    });
    return;
  }
  const ash = interpolateColor(palette.far, '#503b55', 0.52);
  const lava = interpolateColor(palette.neon, '#ff552b', 0.82);
  const spacing = Math.max(83, Math.round(horizon * 1.5));
  shoreFeatures(width, origin, seed, spacing, spacing * 1.25, (x, _worldX, random) => {
    const height = Math.round(horizon * (0.35 + random() * 0.3));
    const brim = 5 + Math.floor(random() * spacing * 0.12);
    const widthScale = spacing * (0.34 + random() * 0.24);
    const vent = random() < 0.5 ? -1 : 1;
    for (let row = 0; row <= height; row++) {
      const depth = row / height;
      const half = brim + Math.floor(widthScale * depth ** 1.6 + Math.sin(row * 0.34 + phase) * 2);
      const y = horizon - height + row;
      ctx.fillStyle = ash;
      ctx.fillRect(x - half, y, half * 2 + 1, 1);
      ctx.fillStyle = palette.shadow + 'a2';
      const shadow = Math.round(depth * half * 0.35);
      ctx.fillRect(x + shadow, y, half - shadow + 1, 1);
      const channel = x + Math.round(vent * half * 0.49 + Math.sin(row * 0.32 + phase) * depth * 4);
      if (depth < 0.76) {
        ctx.fillStyle = row % 5 === 0 ? lava : lava + 'aa';
        ctx.fillRect(channel, y, row < height * 0.28 ? 2 : 1, 1);
        if (row < 2) ctx.fillRect(x - brim, y, brim * 2, 1);
      }
    }
  });
}

function paintCypressBayou(ctx, width, horizon, palette, seed, foreground, origin) {
  const foliage = interpolateColor(foreground ? palette.building : palette.far, '#437355', foreground ? 0.64 : 0.43);
  const highlights = interpolateColor(foliage, '#91ac6c', 0.47);
  const trunk = interpolateColor(palette.shadow, '#354d3e', 0.52);
  if (!foreground) {
    const ridge = x => horizon - Math.round(horizon * (0.053 + 0.043 * Math.sin((origin + x) * 0.019 + seed % 41)));
    shoreProfile(ctx, width, horizon, foliage, ridge);
  }
  const spacing = Math.max(23, Math.round(horizon * (foreground ? 0.31 : 0.26)));
  shoreFeatures(width, origin, seed, spacing, spacing * 1.3, (x, _worldX, random) => {
    const height = Math.round(horizon * (0.16 + random() * 0.25) * (foreground ? 1 : 0.71));
    const top = horizon - height;
    const lean = (random() - 0.5) * 10;
    const canopy = Math.max(4, Math.round(height * (0.24 + random() * 0.24)));
    const root = Math.max(2, Math.round(height * 0.19));
    for (let row = 0; row < height; row++) {
      const offset = Math.round(lean * (1 - row / height));
      const flare = Math.max(1, row - height + root);
      ctx.fillStyle = trunk;
      ctx.fillRect(x + offset - flare, top + row, flare * 2 + 1, 1);
    }
    for (let lobe = 0; lobe < 4; lobe++) {
      const center = x + Math.round(lean + (lobe - 1.5) * canopy * 0.48);
      const half = Math.round(canopy * (0.52 + random() * 0.45));
      const crown = top + Math.round(random() * height * 0.22) - 2;
      const rows = Math.max(3, Math.round(half * 0.64));
      for (let row = 0; row <= rows; row++) {
        const spread = Math.round(half * Math.sin(0.29 + row / rows * 2.48));
        ctx.fillStyle = row > 1 ? foliage : highlights;
        ctx.fillRect(center - spread, crown + row, spread * 2 + 1, 1);
      }
      if (foreground) {
        ctx.fillStyle = highlights + 'ad';
        for (let twig = center - half / 2; twig < center + half / 2; twig += 3) {
          ctx.fillRect(Math.round(twig), crown + rows - 1, 1, 2 + Math.floor(random() * half * 0.42));
        }
      }
    }
  });
}

function paintLighthouseCoast(ctx, width, horizon, palette, seed, foreground, origin) {
  const rock = interpolateColor(foreground ? palette.building : palette.far, '#c0b6a1', foreground ? 0.53 : 0.31);
  const cap = interpolateColor(palette.shadow, '#5e785e', 0.61);
  const span = Math.max(65, Math.round(horizon * (foreground ? 1.18 : 1.2)));
  const shadedRock = interpolateColor(rock, palette.shadow, 0.16);
  const windows = [];
  shoreFeatures(width, origin, seed, span, span, (x, _worldX, random) => {
    const reach = Math.round(span * (0.28 + random() * 0.23));
    const rise = Math.round(horizon * (0.15 + random() * 0.23) * (foreground ? 0.73 : 1));
    const top = horizon - rise;
    for (let column = -reach; column <= reach; column++) {
      const edge = Math.abs(column) / reach;
      const ridge = top + Math.round(rise * (edge ** 9 + Math.sin(column * 0.13) * 0.08));
      if (ridge > horizon) continue;
      ctx.fillStyle = column % 9 > 5 ? rock : shadedRock;
      ctx.fillRect(x + column, ridge, 1, horizon + 1 - ridge);
      ctx.fillStyle = cap;
      ctx.fillRect(x + column, ridge, 1, Math.min(3, horizon + 1 - ridge));
    }
    if (!foreground || random() < 0.32) return;
    const striped = random() < 0.57;
    const height = Math.round(horizon * ((striped ? 0.25 : 0.14) + random() * 0.15));
    const beacon = top - height;
    const tower = Math.max(3, Math.round(height * (striped ? 0.15 : 0.26)));
    const paint = interpolateColor(palette.light, '#f2dfca', 0.48);
    const stripe = interpolateColor(palette.neon, '#aa4a45', 0.73);
    for (let row = 0; row < height; row++) {
      const half = Math.round(tower * (0.55 + row / height * 0.45));
      const band = Math.floor(row / Math.max(2, height / 5));
      ctx.fillStyle = (striped ? band % 2 === 1 : band === 0) ? stripe : paint;
      ctx.fillRect(x - half, beacon + row, half * 2 + 1, 1);
      ctx.fillStyle = palette.shadow + '59';
      ctx.fillRect(x + half - 1, beacon + row, 2, 1);
    }
    ctx.fillStyle = cap;
    ctx.fillRect(x - tower - 1, beacon - 3, tower * 2 + 3, 4);
    ctx.fillRect(x - tower, beacon - 5, tower * 2 + 1, 2);
    if (striped) ctx.fillRect(x - 1, beacon - 6, 3, 1);
    const lamp = { x: x - tower + 1, y: beacon - 2, width: tower * 2 - 1, color: '#ffe9a6' };
    ctx.fillStyle = lamp.color;
    ctx.fillRect(lamp.x, lamp.y, lamp.width, 2);
    const left = Math.max(0, lamp.x);
    const right = Math.min(width, lamp.x + lamp.width);
    if (right > left) windows.push({ ...lamp, x: left, width: right - left });
  });
  return windows;
}

function paintFloodedObservatory(ctx, width, horizon, palette, seed, foreground, origin) {
  const stone = interpolateColor(palette.building, '#526783', 0.48);
  const dome = interpolateColor(palette.far, '#909ab8', 0.57);
  const rim = interpolateColor(dome, palette.light, 0.39);
  if (!foreground) {
    paintRidges(ctx, width, horizon, palette, seed, false, origin);
    return;
  }
  const spacing = Math.max(76, Math.round(horizon * 1.19));
  shoreFeatures(width, origin, seed, spacing, spacing, (x, _worldX, random) => {
    const radius = Math.max(8, Math.round(horizon * (0.11 + random() * 0.14)));
    const height = Math.round(radius * (1.08 + random() * 0.9));
    const spring = horizon - height;
    const wing = Math.round(radius * (0.94 + random() * 0.9));
    if (random() < 0.34) {
      ctx.fillStyle = stone;
      ctx.fillRect(x - radius, spring + Math.round(height * 0.51), radius * 2 + 1, 3);
      for (let post = -radius; post <= radius; post += Math.max(5, Math.round(radius * 0.65))) {
        const top = spring + Math.round(height * (0.21 + random() * 0.29));
        ctx.fillRect(x + post, top, 3, horizon - top + 1);
      }
      ctx.fillStyle = rim;
      ctx.fillRect(x - radius - 1, spring + Math.round(height * 0.51), radius * 2 + 3, 1);
      return;
    }
    ctx.fillStyle = stone;
    ctx.fillRect(x - radius, spring, radius * 2 + 1, height + 1);
    for (let row = 0; row <= radius; row++) {
      const half = Math.round(Math.sqrt(radius * radius - row * row));
      const y = spring - row;
      ctx.fillStyle = dome;
      ctx.fillRect(x - half, y, half * 2 + 1, 1);
      ctx.fillStyle = rim;
      ctx.fillRect(x - half, y, Math.max(1, Math.round(half * 0.66)), 1);
      ctx.fillStyle = stone;
      ctx.fillRect(x + Math.round(half * 0.74), y, Math.max(1, Math.round(half * 0.26)), 1);
    }
    ctx.fillStyle = stone;
    ctx.fillRect(x + Math.round(radius * 0.16), spring - radius - 3, 2, radius + 2);
    ctx.fillStyle = rim;
    ctx.fillRect(x - radius - 2, spring, radius * 2 + 5, 2);
    ctx.fillRect(x - radius - Math.round(wing * 0.57), spring + Math.round(height * 0.34),
      Math.round(wing * 0.57), 2);
    ctx.fillRect(x + radius, spring + Math.round(height * 0.34), wing, 2);
    const columns = [[x - radius - Math.round(wing * 0.55), 0.42], [x + radius + Math.round(wing * 0.36), 0.42],
      [x + radius + wing - 2, 0.38], [x - Math.round(radius * 0.62), 0.27], [x + Math.round(radius * 0.61), 0.27]];
    for (const [column, drop] of columns) {
      const top = spring + Math.round(height * drop);
      ctx.fillStyle = palette.shadow;
      ctx.fillRect(column, top, 3, horizon + 1 - top);
      ctx.fillRect(column - 1, top, 5, 2);
    }
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(x - 2, horizon - Math.round(height * 0.53), 5, Math.round(height * 0.53));
    ctx.fillStyle = palette.neon + 'a3';
    ctx.fillRect(x - 1, spring + 5, 3, 2);
  });
}

function paintBasaltStacks(ctx, width, horizon, palette, seed, foreground, origin) {
  const face = interpolateColor(foreground ? palette.building : palette.far, '#536472', 0.47);
  const ridge = interpolateColor(face, palette.light, foreground ? 0.31 : 0.23);
  const moss = interpolateColor(face, '#758360', 0.57);
  const spacing = Math.max(38, Math.round(horizon * (foreground ? 0.56 : 0.95)));
  shoreFeatures(width, origin, seed, spacing, spacing, (x, _worldX, random) => {
    const height = Math.round(horizon * (0.17 + random() * 0.32) * (foreground ? 1 : 0.66));
    const cap = 2 + Math.floor(random() * spacing * 0.18);
    const lean = (random() - 0.5) * 0.51;
    const fractureStep = 3 + Math.floor(random() * 3);
    for (let row = 0; row <= height; row++) {
      const depth = row / height;
      const ledge = Math.sin(row * 0.44) * 1.8;
      const center = x + Math.round(row * lean);
      const half = cap + Math.round(depth ** 2 * spacing * 0.34 + ledge);
      const y = horizon - height + row;
      ctx.fillStyle = face;
      ctx.fillRect(center - half, y, half * 2 + 1, 1);
      ctx.fillStyle = ridge;
      ctx.fillRect(center - half + 1, y, Math.max(1, Math.floor(half * 0.26)), 1);
      ctx.fillStyle = palette.shadow + 'a6';
      const left = center - half;
      const fractureOffset = Math.floor((left - x - row * lean * 0.4) / fractureStep) * fractureStep;
      for (let crack = x + fractureOffset + Math.round(row * lean * 0.4); crack <= center + half - 1; crack += fractureStep) {
        if (crack > left + 1) ctx.fillRect(crack, y, crack > center ? 2 : 1, 1);
      }
      if (row === 0) {
        ctx.fillStyle = moss;
        ctx.fillRect(center - half + 1, y - 1, half * 2 - 1, 1);
      }
    }
  });
}
