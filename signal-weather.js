const landscapeWeather = [
  { description: 'clear skies', cloudCount: 4, cloudOpacity: 0.48, starVisibility: 1, sunVisibility: 1, chop: 0.8 },
  { description: 'rain', cloudCount: 9, cloudOpacity: 0.9, starVisibility: 0.08, sunVisibility: 0.57, chop: 1.95 },
  { description: 'fog', cloudCount: 6, cloudOpacity: 0.62, starVisibility: 0.3, sunVisibility: 0.75, chop: 0.57 },
  { description: 'snow', cloudCount: 7, cloudOpacity: 0.73, starVisibility: 0.35, sunVisibility: 0.83, chop: 0.9 }
];

function drawShootingStar(ctx, time, width, horizon, seed, visibility, camera) {
  const windowLength = 14;
  const interval = Math.floor(time / windowLength);
  // Pick a time and trajectory once per window, even if the canvas is resized.
  const random = cityRandom(seed ^ Math.imul(interval + 1, 0x9e3779b9));
  const start = 2.5 + random() * 8.5;
  const duration = 0.65 + random() * 0.4;
  const progress = (time % windowLength - start) / duration;
  if (progress <= 0 || progress >= 1) return;

  const direction = random() < 0.5 ? -1 : 1;
  const origin = random() * 0.24 + 0.13;
  const x = (direction > 0 ? origin : 1 - origin) * width + camera.x * 2;
  const y = horizon * (0.15 + random() * 0.32) + camera.y;
  const span = width * (0.19 + random() * 0.15);
  const drop = Math.min(span * (0.23 + random() * 0.14), horizon * 0.38);
  const glow = Math.sin(progress * Math.PI) ** 0.72 * (0.24 + visibility * 0.76);
  const trail = Math.max(1, Math.ceil(span * 0.33));
  for (let offset = Math.min(trail, Math.floor(progress * span)); offset > 0; offset--) {
    const distance = progress - offset / span;
    ctx.fillStyle = '#9db9ef';
    ctx.globalAlpha = glow * (1 - offset / (trail + 1)) ** 2;
    ctx.fillRect(Math.round(x + distance * span * direction), Math.round(y + distance * drop), 1, 1);
  }
  ctx.fillStyle = '#f5fbff';
  ctx.globalAlpha = glow;
  ctx.fillRect(Math.round(x + progress * span * direction), Math.round(y + progress * drop), 2, 1);
  ctx.globalAlpha = 1;
}

function makeCloud(width, height, palette, random) {
  const layer = cityLayer(width, height);
  const ctx = layer.getContext('2d');
  const puffs = Array.from({ length: 5 }, (_, index) => ({
    x: width * (0.18 + index * 0.156 + random() * 0.025),
    y: height * (0.43 + random() * 0.13),
    rx: width * (0.11 + random() * 0.06),
    ry: height * (0.25 + random() * 0.17)
  }));

  for (let row = 0; row < height; row++) {
    let left = width;
    let right = 0;
    for (const puff of puffs) {
      const depth = (row - puff.y) / puff.ry;
      if (Math.abs(depth) >= 1) continue;
      const span = Math.sqrt(1 - depth ** 2) * puff.rx;
      left = Math.min(left, Math.floor(puff.x - span));
      right = Math.max(right, Math.ceil(puff.x + span));
    }
    if (right <= left) continue;
    ctx.fillStyle = row < height * 0.57 ? palette.far : palette.sky;
    ctx.fillRect(left, row, right - left, 1);
    if (row % 3 === 0 && row > height * 0.43) {
      ctx.fillStyle = palette.haze + '55';
      ctx.fillRect(left + 2, row, (right - left) * 0.67, 1);
    }
  }
  return layer;
}

function createWeatherView(width, height, horizon, palette, weather, random) {
  const clouds = Array.from({ length: weather.cloudCount }, (_, index) => {
    const span = Math.max(21, Math.round(width * (0.18 + random() * 0.23)));
    const cloudHeight = Math.max(5, Math.round(horizon * (0.05 + random() * 0.12)));
    return {
      sprite: makeCloud(span, cloudHeight, palette, random),
      x: (index + random()) / weather.cloudCount,
      y: Math.round(horizon * (0.09 + random() * 0.73)),
      speed: 2.5 + random() * 6,
      depth: index % 2,
      opacity: weather.cloudOpacity * (0.62 + random() * 0.38)
    };
  });
  const rain = weather.description === 'rain';
  const snow = weather.description === 'snow';
  const particles = Array.from({ length: rain ? width : snow ? Math.floor(width * 0.55) : 0 }, () => ({
    x: random() * width,
    y: random() * height,
    speed: random(),
    phase: random() * 6.28
  }));
  const fog = weather.description === 'fog' ? cityLayer(width, height) : null;
  if (fog) {
    const ctx = fog.getContext('2d');
    const veil = ctx.createLinearGradient(0, horizon * 0.69, 0, horizon * 1.15);
    veil.addColorStop(0, palette.voice + '00');
    veil.addColorStop(0.54, palette.voice + '47');
    veil.addColorStop(1, palette.voice + '00');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = palette.voice + '21';
    for (let y = Math.round(horizon * 0.8); y < horizon * 1.1; y += 3) {
      const span = width * (0.2 + random() * 0.65);
      ctx.fillRect(random() * (width - span), y, span, 1);
    }
  }

  return {
    drawClouds(ctx, time, camera) {
      for (const cloud of clouds) {
        const length = width + cloud.sprite.width;
        const offset = (cloud.x * length + time * cloud.speed) % length;
        const x = Math.round(offset - cloud.sprite.width + camera.x * (2 + cloud.depth * 3));
        const y = cloud.y + Math.round(camera.y * (cloud.depth + 1));
        ctx.globalAlpha = cloud.opacity;
        ctx.drawImage(cloud.sprite, x, y);
      }
      ctx.globalAlpha = 1;
    },
    drawAir(ctx, time, bass) {
      if (fog) ctx.drawImage(fog, Math.round(Math.sin(time * 0.21) * 4), 0);
      ctx.fillStyle = palette.voice;
      for (const particle of particles) {
        const y = Math.floor((particle.y + time * (rain ? 105 + particle.speed * 42 : 9 + particle.speed * 16)) % height);
        const drift = rain ? -y * 0.46 : Math.sin(time * 0.54 + particle.phase) * 7;
        const x = Math.floor(((particle.x + drift) % width + width) % width);
        ctx.globalAlpha = rain ? 0.15 + particle.speed * 0.24 + bass * 0.1 : 0.24 + particle.speed * 0.55;
        if (rain) {
          const length = 3 + Math.floor(particle.speed * 6);
          for (let offset = 0; offset < length; offset++) {
            ctx.fillRect(x - Math.floor(offset / 2), y + offset, 1, 1);
          }
        } else {
          const size = particle.speed > 0.76 ? 2 : 1;
          ctx.fillRect(x, y, size, size);
        }
      }
      ctx.globalAlpha = 1;
    }
  };
}
