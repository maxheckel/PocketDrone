const lunarMaria = [
  [-0.5, -0.25, 0.36, 0.44], [-0.36, 0.2, 0.31, 0.14], [-0.25, -0.45, 0.28, 0.18],
  [0.06, -0.3, 0.22, 0.22], [0.31, -0.11, 0.26, 0.18], [0.3, 0.11, 0.15, 0.2],
  [0.62, -0.29, 0.14, 0.11], [-0.48, 0.41, 0.16, 0.13], [-0.18, 0.36, 0.12, 0.095]
];

function moonColors(palette) {
  const light = Number.parseInt(palette.neon.slice(1), 16);
  const shadow = Number.parseInt(palette.sky.slice(1), 16);
  return [0.24, 0.35, 0.47, 0.59, 0.71, 0.83].map(weight => {
    const channels = [16, 8, 0].map(shift => {
      const dark = (shadow >> shift) & 255;
      const color = (light >> shift) & 255;
      const pale = color * 0.65 + 220 * 0.35;
      return Math.round(dark + (pale - dark) * weight).toString(16).padStart(2, '0');
    });
    return '#' + channels.join('');
  });
}

function moonNoise(seed, x, y) {
  const left = Math.floor(x);
  const top = Math.floor(y);
  const cell = (column, row) => {
    const index = Math.imul(column, 0x1f123bb5) ^ Math.imul(row, 0x5f356495);
    return terrainRandom(seed, index)();
  };
  const u = (x - left) ** 2 * (3 - 2 * (x - left));
  const v = (y - top) ** 2 * (3 - 2 * (y - top));
  const upper = cell(left, top) * (1 - u) + cell(left + 1, top) * u;
  const lower = cell(left, top + 1) * (1 - u) + cell(left + 1, top + 1) * u;
  return upper * (1 - v) + lower * v;
}

function moonRowSpan(radius, row) {
  if (Math.abs(row) > radius) return -1;
  return Math.floor(Math.sqrt((radius + 0.35) ** 2 - row * row));
}

function makeMoonSprite(radius, seed, palette) {
  const sprite = cityLayer(radius * 2 + 1, radius * 2 + 1);
  const ctx = sprite.getContext('2d');
  const shades = moonColors(palette);
  const random = cityRandom(seed);
  const tilt = (random() - 0.5) * 0.7;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  const craters = [[0.54, -0.28, 0.07], [-0.23, 0.53, 0.09], [0.19, 0.69, 0.045], [-0.56, 0.15, 0.055]];

  for (let row = -radius; row <= radius; row++) {
    const y = row / radius;
    const span = moonRowSpan(radius, row);
    for (let column = -span; column <= span; column++) {
      const x = column / radius;
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const u = x * cos - y * sin;
      const v = x * sin + y * cos;
      const broad = moonNoise(seed, u * 4, v * 4);
      let mare = 0;
      for (const [cx, cy, sx, sy] of lunarMaria) {
        const distance = ((u - cx) / sx) ** 2 + ((v - cy) / sy) ** 2;
        mare += Math.max(0, 1.05 - distance);
      }
      const basin = mare + broad * 0.4;
      const darkPlain = basin > 0.83 ? 0.25 : basin > 0.66 ? 0.13 : 0;
      const crater = craters.some(([cx, cy, size]) => (u - cx) ** 2 + (v - cy) ** 2 < size ** 2);
      const surface = 0.66 + z * 0.21 - x * 0.13 - y * 0.08 + broad * 0.07 - darkPlain - (crater ? 0.12 : 0);
      const shade = Math.max(0, Math.min(shades.length - 1, Math.floor(surface * shades.length)));
      ctx.fillStyle = shades[shade];
      ctx.fillRect(column + radius, row + radius, 1, 1);
    }
  }
  return sprite;
}
