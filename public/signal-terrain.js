function paintRidges(ctx, width, horizon, palette, seed, forest, origin) {
  const phase = cityRandom(seed)() * Math.PI * 2;
  const prominence = horizon * (forest ? 0.37 : 0.24);
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer === 0 ? palette.far : palette.building;
    for (let x = 0; x < width; x++) {
      const position = (origin + x) / 400;
      const long = Math.sin(position * (forest ? 11 : 8) + phase + layer * 1.3);
      const detail = Math.cos(position * (forest ? 55 : 24) + phase) * (forest ? 0.18 : 0.1);
      const y = Math.round(horizon - prominence * (0.53 + long * 0.28 + detail - layer * 0.26));
      ctx.fillRect(x, y, 1, horizon + 1 - y);
    }
  }
}

function paintPine(ctx, x, base, height, palette) {
  const peak = base - height;
  ctx.fillStyle = palette.shadow;
  ctx.fillRect(x - 1, peak + 2, 2, height - 1);
  for (let row = 0; row < height - 3; row++) {
    const branch = Math.floor(row / Math.max(4, height / 4));
    const width = Math.floor((row % Math.max(4, Math.floor(height / 4))) * 0.55 + branch * height * 0.045);
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(x - width, peak + row, width * 2 + 1, 1);
    ctx.fillStyle = palette.building;
    ctx.fillRect(x - width, peak + row, Math.max(1, width), 1);
  }
}

function paintForest(ctx, width, horizon, palette, seed, origin) {
  const spacing = 13;
  const margin = Math.ceil(horizon * 0.12) + spacing;
  const first = Math.floor((origin - margin) / spacing);
  const last = Math.floor((origin + width + margin) / spacing);
  for (let index = first; index <= last; index++) {
    const random = terrainRandom(seed, index);
    const worldX = index * spacing;
    const x = worldX - origin + Math.floor(random() * 9);
    const density = 0.9 + Math.sin(worldX * 0.018 + seed % 31) * 0.4;
    const rise = Math.round(horizon * (0.08 + random() * 0.23) * density);
    paintPine(ctx, x, horizon, Math.max(7, rise), palette);
  }
  return [];
}

const ruralBuildings = [
  { width: 1.55, height: 0.76, roof: 0.56, ridge: 0.5, chimney: true, windows: [[0.2, 0.46], [0.75, 0.46]] },
  { width: 2.6, height: 0.9, roof: 0.4, ridge: 0.55, door: 0.28, windows: [[0.17, 0.36], [0.82, 0.36]] },
  { width: 1.45, height: 1.32, roof: 0.49, ridge: 0.42, chimney: true,
    windows: [[0.21, 0.22], [0.59, 0.22], [0.23, 0.61]] },
  { width: 2.2, height: 0.58, roof: 0.28, ridge: 0.77, windows: [[0.39, 0.43]] }
];

function paintRuralBuilding(ctx, x, base, size, palette, profile, random) {
  const width = Math.round(size * profile.width);
  const wallHeight = Math.round(size * profile.height);
  const roofHeight = Math.max(2, Math.round(size * profile.roof));
  const ridge = x + Math.round(width * profile.ridge);
  const y = base - wallHeight;
  if (profile.chimney) {
    const stackHeight = Math.max(4, Math.round(roofHeight * 1.15));
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(x + Math.round(width * 0.7), y - stackHeight, 3, stackHeight);
  }
  ctx.fillStyle = palette.building;
  ctx.fillRect(x, y, width, wallHeight);
  ctx.fillStyle = palette.shadow;
  const rightWall = Math.round(width * 0.8);
  ctx.fillRect(x + rightWall, y, width - rightWall, wallHeight);
  const door = Math.max(2, Math.round(width * (profile.door ?? 0.14)));
  const doorHeight = Math.max(3, Math.round(wallHeight * (profile.door ? 0.63 : 0.45)));
  ctx.fillRect(x + Math.round(width * 0.52) - Math.floor(door / 2), base - doorHeight, door, doorHeight);
  for (let row = 0; row < roofHeight; row++) {
    const fraction = (row + 1) / roofHeight;
    const left = ridge - Math.ceil((ridge - x + 2) * fraction);
    const right = ridge + Math.ceil((x + width + 2 - ridge) * fraction);
    ctx.fillRect(left, y - roofHeight + row, right - left, 1);
  }
  ctx.fillStyle = palette.far;
  ctx.fillRect(x - 1, y - 1, width + 2, 1);

  const windows = [];
  for (const [horizontal, vertical] of profile.windows) {
    const lit = random() > 0.28;
    const color = lit ? palette.light : palette.shadow;
    const window = {
      x: Math.round(x + width * horizontal),
      y: Math.round(y + wallHeight * vertical),
      width: Math.max(2, Math.round(size * 0.15)),
      color
    };
    ctx.fillStyle = lit ? color + 'a0' : color;
    ctx.fillRect(window.x, window.y, window.width, 2);
    if (lit) windows.push(window);
  }
  return { width, windows };
}

function paintCountryside(ctx, width, horizon, palette, seed, origin) {
  const phase = cityRandom(seed)() * Math.PI * 2;
  const fieldTopAt = x => Math.round(horizon - horizon * (0.08 + 0.038 * Math.sin((origin + x) * 0.02 + phase)));
  ctx.fillStyle = palette.shadow;
  for (let x = 0; x < width; x++) {
    const top = fieldTopAt(x);
    ctx.fillRect(x, top, 1, horizon - top + 1);
  }
  ctx.fillStyle = palette.far + '75';
  const firstTuft = Math.floor((origin - 14) / 3);
  const lastTuft = Math.floor((origin + width) / 3);
  for (let index = firstTuft; index <= lastTuft; index++) {
    const random = terrainRandom(seed ^ 0x55fe2a21, index);
    const x = index * 3 - origin + Math.floor(random() * 3);
    const top = fieldTopAt(x);
    const y = Math.round(top + (horizon - top) * random());
    ctx.fillRect(x, y, 2 + Math.floor(random() * 11), 1);
  }

  const spacing = 560;
  const scale = Math.max(9, Math.min(29, horizon * 0.105));
  const firstFarm = Math.floor((origin - 185) / spacing);
  const lastFarm = Math.floor((origin + width + 80) / spacing);
  const windows = [];
  for (let index = firstFarm; index <= lastFarm; index++) {
    const random = terrainRandom(seed, index);
    if (random() < 0.22) continue;
    const x = index * spacing - origin + 32 + Math.floor(random() * 100);
    const profile = ruralBuildings[(ruralBuildings.length + (index + (seed >>> 24)) % ruralBuildings.length) % ruralBuildings.length];
    const size = Math.round(scale * (0.72 + random() * 0.42));
    const base = horizon - 3 - Math.round(random() * 5);
    const building = paintRuralBuilding(ctx, x, base, size, palette, profile, random);
    for (const window of building.windows) {
      if (window.x >= 0 && window.x < width) windows.push(window);
    }
    if (random() < 0.45) continue;
    ctx.fillStyle = palette.far;
    const fenceLength = 16 + Math.floor(random() * 34);
    const fenceStart = random() < 0.5 ? x + building.width + 4 : x - fenceLength - 4;
    const fenceEnd = fenceStart + fenceLength;
    for (let post = fenceStart; post < fenceEnd; post += 5) ctx.fillRect(post, base - 4, 1, 4);
    ctx.fillRect(fenceStart, base - 2, fenceEnd - fenceStart, 1);
  }
  return windows;
}

function paintMountains(ctx, width, horizon, palette, seed, foreground, origin) {
  if (foreground) {
    const foothills = {
      ...palette,
      shadow: interpolateColor(palette.shadow, '#17272d', 0.35),
      building: interpolateColor(palette.building, '#23383c', 0.38)
    };
    const phase = (seed >>> 16) / 1000;
    const bankHeight = worldX => horizon * (0.072 + 0.037 * Math.sin(worldX * 0.026 + phase) +
      0.034 * Math.sin(worldX * 0.053 - phase) + 0.018 * Math.cos(worldX * 0.087));
    ctx.fillStyle = foothills.building;
    for (let x = 0; x < width; x++) {
      const rise = Math.max(3, Math.round(bankHeight(origin + x)));
      ctx.fillRect(x, horizon - rise, 1, rise + 2);
    }
    for (let i = Math.floor((origin - 12) / 7); i < (origin + width + 12) / 7; i++) {
      const random = terrainRandom(seed, i);
      const worldX = i * 7 + Math.floor(random() * 6);
      const local = Math.sin(worldX * 0.041 + phase) * 0.5 + 0.5;
      if (random() > 0.22 + local * 0.58) continue;
      const base = horizon - Math.max(2, Math.round(bankHeight(worldX) * (0.15 + random() * 0.65)));
      const height = Math.max(5, Math.round(horizon * (0.021 + random() * 0.044)));
      paintPine(ctx, worldX - origin, base, height, foothills);
    }
    return;
  }

  const spacing = 138;
  const peaks = [];
  for (let i = Math.floor(origin / spacing) - 2; i <= Math.ceil((origin + width) / spacing) + 1; i++) {
    const random = terrainRandom(seed, i);
    const center = i * spacing + (random() - 0.5) * 78;
    const rise = horizon * (0.26 + random() * 0.4);
    const left = 65 + random() * 99;
    const right = 65 + random() * 99;
    const phase = random() * 15;
    const lean = (random() - 0.5) * 0.8;
    peaks.push({ center, rise, left, right, phase, lean });
    peaks.push({ center: center + (random() - 0.5) * 112, rise: rise * (0.60 + random() * 0.37),
      left: left * 0.72, right: right * 0.7, phase: phase + 9, lean: -lean });
  }

  const rock = interpolateColor(palette.far, '#50617a', 0.42);
  const shadow = interpolateColor(palette.building, '#24354e', 0.54);
  const face = interpolateColor(rock, '#9eafba', 0.25);
  const snow = interpolateColor(palette.light, '#d9e8f3', 0.61);
  const shadedSnow = interpolateColor(snow, shadow, 0.48);
  const ridgeLight = interpolateColor(rock, snow, 0.22);
  const baseHaze = interpolateColor(shadow, palette.dusk, 0.42);
  const colors = [shadow, rock, face, shadedSnow, snow, ridgeLight, baseHaze].map(color =>
    [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16)));
  const sprite = ctx.createImageData(width, horizon + 2);
  const snowline = horizon * 0.38;

  for (let x = 0; x < width; x++) {
    const worldX = origin + x;
    let height = 0;
    let peak = peaks[0];
    for (const candidate of peaks) {
      const delta = worldX - candidate.center;
      const distance = Math.abs(delta) / (delta < 0 ? candidate.left : candidate.right);
      if (distance >= 1) continue;
      const ledges = 0.04 * Math.sin(delta * 0.28 + candidate.phase) + 0.062 * Math.cos(delta * 0.11);
      const ridge = candidate.rise * (1 - distance) ** 1.55 * (1 + ledges);
      if (ridge > height) {
        peak = candidate;
        height = ridge;
      }
    }
    const top = Math.max(0, horizon - Math.round(height + horizon * 0.045));
    const snowEdge = snowline + horizon * (0.023 * Math.sin(worldX * 0.2) + 0.028 * Math.sin(worldX * 0.083 + peak.phase));
    for (let y = top; y < sprite.height; y++) {
      const depth = y - top;
      const ridge = worldX - peak.center - (y - horizon + peak.rise) * peak.lean;
      const fold = Math.sin((ridge + depth * 0.52) * 0.16 + peak.phase);
      const seam = Math.cos(y * 0.31 + worldX * 0.13 + peak.phase);
      let index = ridge + fold * 10 > 0 ? 0 : fold > 0.32 ? 2 : 1;
      if (horizon - y > snowEdge && (depth < 3 || fold > -0.43 || seam > -0.46)) {
        index = index === 0 ? 3 : 4;
      } else if (seam > 0.82 && fold > 0.15 && depth < horizon * 0.34) {
        index = 5;
      } else if (horizon - y < horizon * 0.11 && fold > -0.3) {
        index = 6;
      }
      const offset = (y * width + x) * 4;
      const [red, green, blue] = colors[index];
      sprite.data[offset] = red;
      sprite.data[offset + 1] = green;
      sprite.data[offset + 2] = blue;
      sprite.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(sprite, 0, 0);
}

const terrainProfiles = [
  { name: 'city waterfront', paint: paintCityBuildings, urban: true },
  {
    name: 'forest lake',
    paint(ctx, width, horizon, palette, seed, foreground, origin) {
      if (foreground) return paintForest(ctx, width, horizon, palette, seed, origin);
      paintRidges(ctx, width, horizon, palette, seed, true, origin);
    }
  },
  {
    name: 'rural river',
    paint(ctx, width, horizon, palette, seed, foreground, origin) {
      if (foreground) return paintCountryside(ctx, width, horizon, palette, seed, origin);
      paintRidges(ctx, width, horizon, palette, seed, false, origin);
    }
  },
  { name: 'mountain lake', paint: paintMountains },
  { name: 'dune shore', paint: paintDuneShore },
  { name: 'red-rock canyon', paint: paintRedCanyon },
  { name: 'glacial fjord', paint: paintGlacialFjord, openWater: true },
  { name: 'cypress bayou', paint: paintCypressBayou },
  { name: 'lighthouse coast', paint: paintLighthouseCoast, openWater: true, surf: true, beams: true },
  { name: 'flooded observatory', paint: paintFloodedObservatory, openWater: true },
  { name: 'basalt sea stacks', paint: paintBasaltStacks, openWater: true, surf: true },
  { name: 'lakeside station', paint: paintLastStation },
  { name: 'tidal gates', paint: paintTidalGates, openWater: true },
  { name: 'salt flats', paint: paintSaltWires },
  { name: 'willow marsh', paint: paintWillowMarsh },
  { name: 'stone viaduct', paint: paintViaduct },
  { name: 'bamboo inlet', paint: paintBambooInlet },
  { name: 'empty beach', paint: paintEmptyBeach },
  { name: 'offshore turbines', paint: paintWindFarm, animate: paintWindFarm, openWater: true },
  { name: 'misty karst', paint: paintMistPillars }
];

function createTerrainStrip(horizon, palette, seed, terrain, foreground) {
  const chunkWidth = 192;
  const cache = new Map();

  const strip = (width, offset, margin = 0) => {
    const first = Math.floor((offset - margin) / chunkWidth);
    const last = Math.floor((offset + width + margin - 1) / chunkWidth);
    for (const index of cache.keys()) {
      if (index < first - 1 || index > last + 1) cache.delete(index);
    }

    const visible = [];
    for (let index = first; index <= last; index++) {
      const origin = index * chunkWidth;
      if (!cache.has(index)) {
        const sprite = cityLayer(chunkWidth, horizon + 4);
        const ctx = sprite.getContext('2d');
        const beacons = terrain.beams && foreground ? [] : undefined;
        const windows = terrain.paint(ctx, chunkWidth, horizon, palette, seed, foreground, origin, beacons) ?? [];
        const land = terrain.openWater ? ctx.getImageData(0, horizon, chunkWidth, 1).data : undefined;
        const path = land && foreground ? islandFootpath(land, chunkWidth, seed, index) : undefined;
        cache.set(index, { sprite, windows, land, beacons, path });
      }
      visible.push({ ...cache.get(index), left: origin - offset });
    }
    return visible;
  };
  if (terrain.animate) {
    strip.animate = (ctx, width, offset, time) =>
      terrain.animate(ctx, width, horizon, palette, seed, foreground, offset, time);
  }
  return strip;
}
