function paintRidges(ctx, width, horizon, palette, random, forest) {
  const phase = random() * 6.28;
  const prominence = horizon * (forest ? 0.37 : 0.24);
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer === 0 ? palette.far : palette.building;
    for (let x = -8; x < width + 8; x++) {
      const position = x / width;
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

function paintForest(ctx, width, horizon, palette, random) {
  for (let x = -12; x < width + 12;) {
    const edge = Math.abs(x / width - 0.5) * 2;
    const rise = Math.round(horizon * (0.08 + random() * 0.23) * (0.45 + edge * 0.95));
    paintPine(ctx, x, horizon, Math.max(7, rise), palette);
    x += 6 + Math.floor(random() * 14);
  }
  return [];
}

function paintFarmhouse(ctx, x, base, size, palette) {
  const y = base - size;
  ctx.fillStyle = palette.shadow;
  ctx.fillRect(x + size - 4, y - 7, 3, 8);
  ctx.fillStyle = palette.building;
  ctx.fillRect(x, y, size * 2, size);
  ctx.fillStyle = palette.shadow;
  ctx.fillRect(x + size * 1.35, y, size * 0.65, size);
  for (let row = 0; row < size * 0.55; row++) {
    const width = Math.round(3 + row * 2);
    ctx.fillRect(x + size - width, y - Math.ceil(size * 0.55) + row, width * 2, 1);
  }
  ctx.fillStyle = palette.light + 'a0';
  const windows = [];
  for (const offset of [0.24, 0.87]) {
    const window = { x: Math.round(x + size * offset), y: Math.round(y + size * 0.43), width: 3, color: palette.light };
    ctx.fillRect(window.x, window.y, window.width, 2);
    windows.push(window);
  }
  return windows;
}

function paintCountryside(ctx, width, horizon, palette, random) {
  const phase = random() * 6.28;
  const fieldTopAt = x => Math.round(horizon - horizon * (0.08 + 0.038 * Math.sin(x / width * 8 + phase)));
  ctx.fillStyle = palette.shadow;
  for (let x = -10; x < width + 10; x++) {
    const top = fieldTopAt(x);
    ctx.fillRect(x, top, 1, horizon - top + 1);
  }
  ctx.fillStyle = palette.far + '75';
  for (let i = 0; i < Math.floor(width / 3); i++) {
    const x = Math.floor(random() * width);
    const top = fieldTopAt(x);
    const y = Math.round(top + (horizon - top) * random());
    ctx.fillRect(x, y, 2 + Math.floor(random() * 11), 1);
  }

  const x = Math.round(width * (random() < 0.5 ? 0.22 : 0.7));
  const size = Math.max(7, Math.round(Math.min(width * 0.075, horizon * 0.11)));
  const base = horizon - 3;
  const windows = paintFarmhouse(ctx, x, base, size, palette);
  ctx.fillStyle = palette.far;
  const fenceEnd = Math.min(width, x + size * 4);
  for (let post = x + size * 2 + 3; post < fenceEnd; post += 5) ctx.fillRect(post, base - 4, 1, 4);
  ctx.fillRect(x + size * 2 + 3, base - 2, fenceEnd - x - size * 2 - 3, 1);
  return windows;
}
