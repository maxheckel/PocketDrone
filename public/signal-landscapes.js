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
  const shade = interpolateColor(sand, palette.shadow, 0.31);
  const rim = interpolateColor(sand, palette.light, 0.37);
  const tones = Array.from({ length: 6 }, (_, index) => interpolateColor(sand, shade, index / 5));
  const spacing = Math.max(38, Math.round(horizon * (foreground ? 1.3 : 2.2)));
  const rise = horizon * (foreground ? 0.19 : 0.35);
  let region;
  let height;
  let crest;
  for (let x = 0; x < width; x++) {
    const worldX = origin + x;
    const warped = worldX / spacing + Math.sin(worldX * 0.013 + phase) * 0.32 +
      Math.sin(worldX * 0.029 + phase) * 0.09;
    const index = Math.floor(warped);
    if (index !== region) {
      region = index;
      const random = terrainRandom(seed, region);
      height = rise * (0.38 + random() * 0.72);
      crest = 0.62 + random() * 0.16;
    }
    const distance = warped - index;
    const windward = distance <= crest;
    const slope = windward ? distance / crest : (1 - distance) / (1 - crest);
    const drift = horizon * (0.029 + Math.sin(worldX * 0.017 + phase) * 0.012);
    const top = horizon - Math.max(2, Math.round(drift + height * Math.sin(slope * Math.PI / 2) ** 1.45));
    const tone = windward ? Math.round(slope * 2) : Math.round(2 + (1 - slope) ** 0.65 * 3);
    ctx.fillStyle = tones[tone];
    ctx.fillRect(x, top, 1, horizon - top + 1);
    if (windward && slope > 0.61) {
      ctx.fillStyle = rim + '9a';
      ctx.fillRect(x, top, 1, 1);
    }
    const ripple = Math.sin(worldX * 0.16 + phase) + Math.sin(worldX * 0.049 - phase);
    if (ripple > 0.37 && horizon - top > 4) {
      ctx.fillStyle = rim + '56';
      ctx.fillRect(x, top + Math.round((horizon - top) * (0.28 + 0.12 * Math.sin(worldX * 0.07))), 1, 1);
    }
  }
  if (!foreground) return;
  shoreFeatures(width, origin, seed, 27, 8, (x, _worldX, random) => {
    if (random() < 0.48) return;
    const stem = 2 + Math.floor(random() * horizon * 0.038);
    const bottom = horizon - 1 - Math.floor(random() * 3);
    ctx.fillStyle = shade;
    ctx.fillRect(x, bottom - stem, 1, stem + 1);
    ctx.fillRect(x - 2, bottom - stem, 2, 1);
    ctx.fillRect(x + 2, bottom - stem + 2, 1, Math.max(1, stem - 2));
  });
}

function paintRedCanyon(ctx, width, horizon, palette, seed, foreground, origin) {
  if (foreground) {
    const phase = seed % 55;
    const ridge = x => {
      const worldX = origin + x;
      const shelf = Math.sin(worldX * 0.019 + phase) * 0.021 + Math.sin(worldX * 0.053 - phase) * 0.016;
      const rubble = Math.sin(worldX * 0.21 + phase) * 1.7;
      return horizon - Math.max(2, Math.round(horizon * (0.052 + shelf) + rubble));
    };
    const clay = interpolateColor(palette.shadow, '#805344', 0.54);
    shoreProfile(ctx, width, horizon, clay, ridge);
    ctx.fillStyle = interpolateColor(clay, palette.light, 0.24);
    for (let x = 0; x < width; x++) ctx.fillRect(x, ridge(x), 1, 1);
    return;
  }
  const sandstone = interpolateColor(palette.far, '#bc624c', 0.7);
  const light = interpolateColor(sandstone, '#e6a373', 0.48);
  const dark = interpolateColor(sandstone, palette.shadow, 0.42);
  const spacing = Math.max(48, Math.round(horizon * 0.87));
  shoreFeatures(width, origin, seed, spacing, spacing * 1.55, (x, _worldX, random) => {
    const form = random();
    const height = horizon * (0.19 + random() * 0.36 + (form < 0.23 ? 0.10 : 0));
    const summit = spacing * (form < 0.23 ? 0.025 : 0.09 + random() * 0.20);
    const left = spacing * (0.24 + random() * 0.48);
    const right = spacing * (0.22 + random() * 0.45);
    const fault = (random() - 0.5) * 0.44;
    const phase = random() * Math.PI * 2;
    const bandStep = Math.max(4, Math.round(height * (0.12 + random() * 0.12)));
    for (let column = -Math.ceil(summit + left); column <= summit + right; column++) {
      const beyond = Math.max(0, Math.abs(column) - summit);
      const slope = Math.max(0, 1 - beyond / (column < 0 ? left : right));
      const cap = 0.96 + 0.045 * Math.sin(column * 0.21 + phase) - column * fault / spacing;
      const ledge = slope > 0.77 ? 0.65 + (slope - 0.77) / 0.23 * 0.35 : 0.65 * (slope / 0.77) ** 1.95;
      const rise = Math.round(height * cap * ledge + slope * Math.sin(column * 0.83 + phase) * 1.3);
      if (rise < 2) continue;
      const top = horizon - rise;
      const shadow = column > summit * 0.26 + rise * fault + Math.sin(column * 0.22 + phase) * 2;
      ctx.fillStyle = shadow ? dark : sandstone;
      ctx.fillRect(x + column, top, 1, rise + 1);
      const seam = Math.round(column * fault * 0.17 + Math.sin(column * 0.08 + phase) * 1.2);
      for (let y = horizon - bandStep; y + seam > top; y -= bandStep) {
        if (y + seam >= horizon) continue;
        const broken = Math.sin(column * 0.33 + y * 0.19 + phase);
        ctx.fillStyle = shadow || broken < -0.18 ? sandstone : light;
        if (broken > -0.68) ctx.fillRect(x + column, y + seam, 1, 1);
      }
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

// Draw a headland in island coordinates, including fragments on each side of
// the tideline. Adjacent terrain chunks must agree even on individual cracks.
function paintHeadland(ctx, x, horizon, reach, rise, phase, random, colors, foreground) {
  const { stone, grass, grassLight, soil } = colors;
  const steepSide = random() < 0.5 ? -1 : 1;
  const dip = 0.08 + random() * 0.19;
  const scale = Math.max(0.65, horizon / 150);
  const ridgeAt = column => {
    const distance = Math.abs(column) / reach;
    const steep = column * steepSide > 0;
    const slope = Math.max(0, distance - (steep ? 0.76 : 0.38)) / (steep ? 0.24 : 0.62);
    const lip = distance > (steep ? 0.88 : 0.64) ? 0.11 : 0;
    const contour = 0.064 * Math.sin(column * 0.081 + phase) + 0.038 * Math.cos(column * 0.19 - phase);
    return horizon - Math.round(rise * (1 + contour - lip - distance * dip - 0.85 * slope ** 3));
  };

  // Slabs have different widths, fracture angles and shaded sides.
  const faces = [];
  const lean = (random() - 0.5) * 0.83;
  const tilt = (random() - 0.5) * 0.36;
  const shelf = Math.max(4, Math.round(7 * scale));
  const start = reach + rise;
  while (faces.length <= 2 * start + 16) {
    const breadth = Math.max(4, Math.round((5 + random() * 19) * scale));
    const split = Math.floor(breadth * (0.22 + random() * 0.6));
    const shade = Math.floor(random() * 3);
    for (let i = 0; i < breadth; i++) {
      faces.push(i === 0 ? 1 + shade : i <= split ? 4 + shade : 2 + shade);
    }
  }
  for (let col = -reach; col <= reach; col++) {
    const ridge = ridgeAt(col);
    if (ridge >= horizon) continue;
    const lip = Math.max(1, Math.round(scale * (2.5 + Math.sin(col * 0.24) + random())));
    const turf = Math.abs(col) / reach < 0.83;
    const strata = Math.round(col * tilt + 0.8 * Math.sin(phase + col / 7));
    const fracture = Math.sin(col * 0.11 + phase) * 0.27;
    const ledgeHeight = rise * (0.38 + 0.17 * Math.cos(col * 0.085 + phase));
    const foot = horizon - Math.round(scale * (2 + random() * 2 + Math.sin(col / 4)));
    let last, run = ridge;
    for (let y = ridge; y <= horizon; y++) {
      const depth = horizon - y;
      const row = depth + strata + reach;
      const ledge = row % shelf;
      const fault = Math.round(depth * (lean + fracture) + Math.sin(row * 0.65 + col / 9) * 0.8);
      const plane = start + col + fault;
      const rubble = depth < ledgeHeight;
      let tone = faces[plane + (rubble ? 7 : 0)];
      if (rubble || col > reach * 0.62) tone--;
      if (ledge === 1 && tone >= 3) tone++;
      if (ledge === 0) tone -= 1;
      if (Math.abs(depth - ledgeHeight) < 0.7) tone = Math.min(6, tone + 2);
      if (y >= foot) tone = y === foot ? 3 : 0;
      let color = stone[Math.max(0, tone)];
      if (turf && y < ridge + lip) color = y === ridge ? grassLight : grass;
      if (turf && y === ridge + lip) color = soil;
      if (color !== last) {
        if (last) {
          ctx.fillStyle = last;
          ctx.fillRect(x + col, run, 1, y - run);
        }
        last = color;
        run = y;
      }
    }
    ctx.fillStyle = last;
    ctx.fillRect(x + col, run, 1, horizon + 1 - run);
  }
  if (foreground) {
    // Low, broken rocks beyond the cliff catch the foam as the waves arrive.
    for (let i = 0; i < 14; i++) {
      const center = x + Math.round((random() - 0.5) * reach * 2.45);
      const half = Math.max(2, Math.round(scale * (2 + random() * 6)));
      const height = 1 + Math.floor(random() * half * 0.9);
      for (let col = -half; col <= half; col++) {
        const h = Math.round(height * Math.min(1, 1.45 - Math.abs(col / half + 0.16) * 1.4));
        if (h <= 0) continue;
        ctx.fillStyle = stone[col < 0 ? 2 : 0];
        ctx.fillRect(center + col, horizon - h, 1, h + 1);
        ctx.fillStyle = stone[col < 0 ? 5 : 2];
        ctx.fillRect(center + col, horizon - h, 1, 1);
      }
    }
  }
  return ridgeAt;
}

function paintLighthouseCoast(ctx, width, horizon, palette, seed, foreground, origin, beacons) {
  const day = palette.daylight;
  const shadow = day ? '#27384e' : interpolateColor(palette.shadow, '#293047', 0.48);
  const sunlit = day ? '#edcda3' : interpolateColor(palette.haze, '#d1b9a4', 0.36);
  const mist = day ? '#9cc4d4' : interpolateColor(palette.far, palette.sky, 0.55);
  const tint = color => foreground ? color : interpolateColor(color, mist, 0.62);
  const stone = [0, 0.1, 0.2, 0.32, 0.44, 0.61, 0.78, 0.95].map(f => tint(interpolateColor(shadow, sunlit, f)));
  const grass = tint(day ? '#538454' : interpolateColor(palette.building, '#528268', 0.43));
  const grassLight = tint(day ? '#aec969' : interpolateColor(grass, palette.light, 0.28));
  const colors = { stone, grass, grassLight, soil: tint(interpolateColor(shadow, '#683d33', 0.48)) };
  const span = Math.max(65, Math.round(horizon * (foreground ? 1.18 : 1.35)));
  const lampColor = interpolateColor(palette.light, '#ffe5a2', 0.7);
  const windows = [];
  shoreFeatures(width, origin, seed, span, span, (x, worldX, random) => {
    const reach = Math.round(span * (0.25 + random() * 0.21));
    const rise = Math.max(5, Math.round(horizon * (foreground ? 0.16 + random() * 0.17 : 0.13 + random() * 0.27)));
    const phase = random() * Math.PI * 2;
    const ridgeAt = paintHeadland(ctx, x, horizon, reach, rise, phase,
      terrainRandom(seed ^ 0xbb67ae85, worldX), colors, foreground);
    if (!foreground || random() < 0.32) return;
    const striped = random() < 0.57;
    const height = Math.round(horizon * ((striped ? 0.25 : 0.14) + random() * 0.15));
    const tower = Math.max(3, Math.round(height * (striped ? 0.15 : 0.26)));
    const foot = Math.max(ridgeAt(-tower), ridgeAt(0), ridgeAt(tower));
    const beacon = foot - height;
    const paint = interpolateColor(palette.light, '#f2dfca', 0.48);
    const stripe = interpolateColor(palette.neon, '#aa4a45', 0.73);
    ctx.fillStyle = stone[1];
    ctx.fillRect(x - tower - 2, foot - 2, tower * 2 + 5, 3);
    for (let row = 0; row < height; row++) {
      const half = Math.round(tower * (0.55 + row / height * 0.45));
      const band = Math.floor(row / Math.max(2, height / 5));
      ctx.fillStyle = (striped ? band % 2 === 1 : band === 0) ? stripe : paint;
      ctx.fillRect(x - half, beacon + row, half * 2 + 1, 1);
      ctx.fillStyle = palette.shadow + '59';
      ctx.fillRect(x + half - 1, beacon + row, 2, 1);
    }
    ctx.fillStyle = shadow;
    for (let row = 4; row < height - 2; row += 7) ctx.fillRect(x, beacon + row, 1, 2);
    ctx.fillRect(x - 1, foot - 4, 3, 3);
    ctx.fillRect(x - tower - 2, beacon + 1, tower * 2 + 5, 1);
    ctx.fillRect(x - tower - 1, beacon - 3, tower * 2 + 3, 4);
    ctx.fillStyle = stripe;
    ctx.fillRect(x - tower, beacon - 4, tower * 2 + 1, 1);
    ctx.fillRect(x - Math.floor(tower / 2), beacon - 5, Math.floor(tower / 2) * 2 + 1, 1);
    ctx.fillStyle = shadow;
    ctx.fillRect(x, beacon - 7, 1, 2);
    const lamp = { x: x - tower + 1, y: beacon - 2, width: tower * 2 - 1, color: lampColor };
    ctx.fillStyle = lamp.color;
    ctx.fillRect(lamp.x, lamp.y, lamp.width, 2);
    const left = Math.max(0, lamp.x);
    const right = Math.min(width, lamp.x + lamp.width);
    if (right > left) windows.push({ ...lamp, x: left, width: right - left });
    if (beacons && x >= 0 && x < width) {
      beacons.push({ x, y: lamp.y, phase: random() * Math.PI * 2, speed: 0.58 + random() * 0.32 });
    }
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

  const bank = interpolateColor(stone, '#81775c', 0.58);
  const rimSoil = interpolateColor(bank, palette.light, 0.26);
  const phase = (seed >>> 22) * 0.13;
  for (let x = 0; x < width; x++) {
    const worldX = origin + x;
    const rise = Math.max(3, Math.round(horizon * (0.039 + Math.sin(worldX * 0.047 + phase) * 0.017) +
      Math.sin(worldX * 0.26 - phase) * 1.4));
    const top = horizon - rise;
    ctx.fillStyle = bank;
    ctx.fillRect(x, top, 1, rise + 1);
    ctx.fillStyle = Math.sin(worldX * 0.38 + phase) > -0.38 ? rimSoil : palette.far;
    ctx.fillRect(x, top, 1, 1);
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(x, horizon, 1, 1);
  }
}

function paintBasaltStacks(ctx, width, horizon, palette, seed, foreground, origin) {
  const face = interpolateColor(foreground ? palette.building : palette.far, '#536472', 0.47);
  const ridge = interpolateColor(face, palette.light, foreground ? 0.31 : 0.23);
  const moss = interpolateColor(face, '#758360', 0.57);
  const rockShelf = interpolateColor(face, '#918273', foreground ? 0.51 : 0.32);
  const wetRock = interpolateColor(rockShelf, palette.shadow, 0.38);
  const spacing = Math.max(38, Math.round(horizon * (foreground ? 0.56 : 0.95)));
  shoreFeatures(width, origin, seed, spacing, spacing * 1.25, (x, _worldX, random) => {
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
    const foot = x + Math.round(height * lean);
    const breadth = cap + Math.round(spacing * 0.42 + random() * spacing * 0.09);
    const apron = Math.max(2, Math.round(horizon * (foreground ? 0.04 : 0.024)));
    for (let column = -breadth; column <= breadth; column++) {
      const contour = (1 - Math.abs(column) / breadth) ** 0.5 * apron + Math.sin(column * 0.72 + height);
      const rise = Math.max(1, Math.round(contour));
      ctx.fillStyle = wetRock;
      ctx.fillRect(foot + column, horizon - rise, 1, rise + 1);
      ctx.fillStyle = rockShelf;
      ctx.fillRect(foot + column, horizon - rise, 1, 1);
    }
  });
}

function drawLighthouseBeams(ctx, coast, width, horizon, time, palette, visibility) {
  const color = interpolateColor(palette.light, '#ffe5a2', 0.7);
  for (const { x, y, phase, speed } of coast.beacons) {
    const angle = phase + time * speed;
    const sweep = Math.sin(angle);
    const facing = (Math.cos(angle) + 1) / 2;
    const tip = Math.round(x + sweep * horizon * 0.93);
    const reach = Math.abs(tip - x);
    if (Math.max(x, tip) < -2 || Math.min(x, tip) > width + 2) continue;
    const strength = (palette.daylight ? 0.46 : 0.94) * (0.54 + facing * 0.46) * (0.55 + visibility * 0.45);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 3 + facing * 3);
    glow.addColorStop(0, color + 'ec');
    glow.addColorStop(1, color + '00');
    ctx.globalAlpha = strength;
    ctx.fillStyle = glow;
    ctx.fillRect(x - 6, y - 6, 12, 12);
    if (reach < 2) continue;

    const beam = ctx.createLinearGradient(x, 0, tip, 0);
    beam.addColorStop(0, color + 'a8');
    beam.addColorStop(0.27, color + '69');
    beam.addColorStop(1, color + '00');
    const spread = Math.max(1, Math.round(reach * (0.08 + facing * 0.035)));
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x, y - 0.5);
    ctx.lineTo(tip, y - spread);
    ctx.lineTo(tip, y + spread * 0.60);
    ctx.lineTo(x, y + 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = strength * 0.56;
    ctx.fillRect(Math.min(x, tip), y, reach, 1);
  }
  ctx.globalAlpha = 1;
}

function drawCoastalSurf(ctx, land, width, horizon, time, offset, chop, palette) {
  const foam = interpolateColor(palette.haze, '#d7f3ee', 0.64);
  const swell = time * (0.78 + chop * 0.18);
  ctx.fillStyle = foam;
  for (let x = 0; x < width; x++) {
    if (!land[x]) continue;
    const worldX = x + offset;
    const crest = Math.sin(swell * 5.4 + worldX * 0.09);
    if (crest > 0.28 && Math.sin(worldX * 0.32 - swell * 2.1) > -0.48) {
      ctx.globalAlpha = 0.16 + crest * 0.21;
      ctx.fillRect(x, horizon + 1 + Math.round((1 - crest) * 2 * chop), 1, 1);
    }
    for (let side = -1; side <= 1; side += 2) {
      if (x + side < 0 || x + side >= width || land[x + side]) continue;
      const phase = swell * 0.68 + Math.sin(worldX * 0.031) * 0.22;
      const progress = phase - Math.floor(phase);
      const spread = Math.min(12, 5 + Math.round(chop * 4));
      for (let step = 1; step <= spread && !land[x + side * step]; step++) {
        const fraction = step / spread;
        const row = horizon + Math.round(1 + (1 - progress) * 4 + fraction * fraction * 2);
        ctx.globalAlpha = Math.sin(progress * Math.PI) * (1 - fraction * 0.78) * 0.61;
        ctx.fillRect(x + side * step, row, 1, 1);
      }
      if (progress > 0.74) {
        ctx.globalAlpha = (1 - progress) * 1.8;
        ctx.fillRect(x + side, horizon - 1, 1, 1);
        ctx.fillRect(x + side * 3, horizon - 2, 1, 1);
      }
    }
  }
  ctx.globalAlpha = 1;
}
