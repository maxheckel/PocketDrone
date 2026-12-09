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

function createTerrainStrip(horizon, palette, seed, terrainIndex, foreground) {
  const chunkWidth = 192;
  const cache = new Map();

  return (width, offset) => {
    const first = Math.floor(offset / chunkWidth);
    const last = Math.floor((offset + width - 1) / chunkWidth);
    for (const index of cache.keys()) {
      if (index < first - 1 || index > last + 1) cache.delete(index);
    }

    const visible = [];
    for (let index = first; index <= last; index++) {
      const origin = index * chunkWidth;
      if (!cache.has(index)) {
        const sprite = cityLayer(chunkWidth, horizon + 4);
        const ctx = sprite.getContext('2d');
        let windows = [];
        if (terrainIndex === 0) {
          windows = paintCityBuildings(ctx, chunkWidth, horizon, palette, seed, foreground, origin);
        } else if (!foreground) {
          paintRidges(ctx, chunkWidth, horizon, palette, seed, terrainIndex === 1, origin);
        } else if (terrainIndex === 1) {
          paintForest(ctx, chunkWidth, horizon, palette, seed, origin);
        } else {
          windows = paintCountryside(ctx, chunkWidth, horizon, palette, seed, origin);
        }
        cache.set(index, { sprite, windows });
      }
      visible.push({ ...cache.get(index), left: origin - offset });
    }
    return visible;
  };
}
