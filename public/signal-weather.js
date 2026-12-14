const landscapeWeather = [
  { description: 'clear skies', cloudCount: 4, cloudOpacity: 0.48, starVisibility: 1, sunVisibility: 1, chop: 0.8 },
  { description: 'rain', cloudCount: 9, cloudOpacity: 0.9, starVisibility: 0.08, sunVisibility: 0.57, chop: 1.95 },
  { description: 'fog', cloudCount: 6, cloudOpacity: 0.62, starVisibility: 0.3, sunVisibility: 0.75, chop: 0.57 },
  { description: 'snow', cloudCount: 7, cloudOpacity: 0.73, starVisibility: 0.35, sunVisibility: 0.83, chop: 0.9 }
];

function drawShootingStar(ctx, time, width, horizon, seed, visibility, camera, moon) {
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
  const outsideMoon = (px, py) => Math.abs(px - moon.x) > moonRowSpan(moon.radius, py - moon.y);
  ctx.fillStyle = '#9db9ef';
  for (let offset = Math.min(trail, Math.floor(progress * span)); offset > 0; offset--) {
    const distance = progress - offset / span;
    const px = Math.round(x + distance * span * direction);
    const py = Math.round(y + distance * drop);
    if (!outsideMoon(px, py)) continue;
    ctx.globalAlpha = glow * (1 - offset / (trail + 1)) ** 2;
    ctx.fillRect(px, py, 1, 1);
  }
  const headX = Math.round(x + progress * span * direction);
  const headY = Math.round(y + progress * drop);
  ctx.fillStyle = '#f5fbff';
  ctx.globalAlpha = glow;
  if (outsideMoon(headX, headY)) ctx.fillRect(headX, headY, 1, 1);
  if (outsideMoon(headX + 1, headY)) ctx.fillRect(headX + 1, headY, 1, 1);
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
    const aboveShadow = row < height * 0.57;
    ctx.fillStyle = palette.daylight
      ? (aboveShadow ? '#f5fcff' : '#c0dff1')
      : (aboveShadow ? palette.far : palette.sky);
    ctx.fillRect(left, row, right - left, 1);
    if (row % 3 === 0 && row > height * 0.43) {
      ctx.fillStyle = palette.haze + '55';
      ctx.fillRect(left + 2, row, (right - left) * 0.67, 1);
    }
  }
  return layer;
}

function drawWaterImpact(ctx, drop, x, progress, rain, strength) {
  const { impactY: y, depth } = drop;
  if (rain) {
    const radius = 1 + Math.floor(progress * (2 + depth * 5));
    const edge = Math.max(0, Math.floor(radius * 0.27));
    ctx.globalAlpha = (0.25 + depth * 0.32) * (1 - progress) * strength;
    ctx.fillRect(x - radius, y, 2, 1);
    ctx.fillRect(x + radius - 1, y, 2, 1);
    ctx.fillRect(x - Math.floor(radius / 2), y + edge, radius, 1);
    if (progress < 0.23 && depth > 0.37) {
      ctx.fillRect(x, y - 2, 1, 2);
      ctx.fillRect(x - 1, y - 1, 3, 1);
    }
  } else {
    ctx.globalAlpha = (0.35 + depth * 0.4) * (1 - progress) * strength;
    ctx.fillRect(x - 1, y, depth > 0.35 ? 3 : 2, 1);
    if (progress < 0.28 && depth > 0.55) ctx.fillRect(x, y - 1, 1, 1);
  }
}

function drawFishSplash(ctx, x, y, age, size, strength, palette) {
  if (age < 0 || age >= 1.1) return;
  const progress = age / 1.1;
  const radius = Math.round((3 + progress * 12) * size);
  const edge = Math.max(1, Math.round(radius * 0.22));
  ctx.fillStyle = palette.haze;
  ctx.globalAlpha = strength * (1 - progress) * 0.62;
  ctx.fillRect(x - radius, y, 3 * size, 1);
  ctx.fillRect(x + radius - 3 * size, y, 3 * size, 1);
  ctx.fillRect(x - Math.floor(radius / 2), y + edge, radius, 1);
  ctx.fillRect(x - Math.floor(radius / 3), y - edge, Math.floor(radius * 0.65), 1);
  if (age < 0.36) {
    const spray = age / 0.36;
    const lift = 4 * spray * (1 - spray) * 6 * size;
    ctx.fillStyle = palette.light;
    ctx.globalAlpha = strength * (1 - spray) * 0.85;
    for (const direction of [-1, 1]) {
      ctx.fillRect(Math.round(x + direction * spray * 10 * size), Math.round(y - lift), size, 1);
    }
    ctx.fillRect(x, Math.round(y - lift * 1.3), 1, size);
  }
}

const fishPixels = [
  '......SS....',
  'S....SHSS...',
  'SS..SHHHHS..',
  '.SSSHHHHHHSS',
  '..SHHHHHHESB',
  '.SSSBBBBBBSS',
  'SS..SSSSSS..',
  'S.....S.....'
];

function createFishJumps(seed) {
  const random = cityRandom(seed);
  let nextJump = 1.8 + random() * 6.2;
  let jump;
  return {
    beat(time) {
      if (time < nextJump) return;
      const depth = 0.21 + random() * 0.65;
      const direction = random() < 0.5 ? -1 : 1;
      jump = {
        startsAt: time,
        duration: 0.58 + random() * 0.45,
        depth,
        direction,
        travel: direction * (10 + depth * 19) * (0.75 + random() * 0.5),
        lift: 8 + depth * 18 + random() * 5,
        origin: 0.14 + random() * 0.72
      };
      nextJump = time + 5 + random() * 12;
    },
    current(time) {
      return jump && time < jump.startsAt + jump.duration + 1.1 ? jump : null;
    }
  };
}

function drawFishJump(ctx, width, height, horizon, time, scrollSpeed, jump, palette) {
  if (!jump) return;
  const { startsAt, duration, depth, direction, travel, lift, origin } = jump;
  const elapsed = time - startsAt;
  if (elapsed < 0) return;
  const waterHeight = height - horizon;
  const y = Math.round(horizon + waterHeight * depth);
  const size = depth > 0.56 ? 2 : 1;
  const heightAtPeak = Math.min(waterHeight * depth * 0.78, lift);
  const startX = width * origin - elapsed * scrollSpeed;
  drawFishSplash(ctx, Math.round(startX), y, elapsed, size, 0.56, palette);
  drawFishSplash(ctx, Math.round(startX + travel), y, elapsed - duration, size, 0.9, palette);
  if (elapsed < duration) {
    const progress = elapsed / duration;
    const jumpHeight = 4 * progress * (1 - progress) * heightAtPeak;
    const pitch = progress * 2 - 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, horizon, width, y - horizon + 1);
    ctx.clip();
    ctx.translate(Math.round(startX + travel * progress), Math.round(y - jumpHeight));
    ctx.scale(direction * size, size);
    ctx.globalAlpha = 0.92;
    const colors = { S: palette.shadow, H: palette.neon, B: palette.light, E: palette.ink };
    const tail = Math.round(Math.sin(progress * Math.PI * 5));
    for (let row = 0; row < fishPixels.length; row++) {
      for (let col = 0; col < fishPixels[row].length; col++) {
        const color = colors[fishPixels[row][col]];
        if (!color) continue;
        const x = col - 6;
        const y = row - 4 + Math.round(x * pitch * 0.48) + (col < 3 ? tail : 0);
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function createStormIntensity(seed) {
  let random;
  let startedAt, endsAt, from, to;

  function transition(time) {
    startedAt = time;
    endsAt = time + 14 + random() * 17;
    from = to;
    to = from > 0.5 ? 0.08 + random() * 0.16 : 0.83 + random() * 0.17;
  }

  function reset() {
    random = cityRandom(seed);
    to = 0.1 + random() * 0.84;
    transition(0);
  }

  reset();
  return time => {
    if (time < startedAt) reset();
    while (time >= endsAt) transition(endsAt);
    const progress = (time - startedAt) / (endsAt - startedAt);
    return from + (to - from) * progress * progress * (3 - 2 * progress);
  };
}

function createWeatherView(width, height, horizon, palette, weather, random, seed, windDirection) {
  const clouds = Array.from({ length: weather.cloudCount }, (_, index) => {
    const span = Math.max(21, Math.round(width * (0.18 + random() * 0.23)));
    const cloudHeight = Math.max(5, Math.round(horizon * (0.05 + random() * 0.12)));
    return {
      sprite: makeCloud(span, cloudHeight, palette, random),
      x: (index + random()) / weather.cloudCount,
      y: Math.round(horizon * (0.09 + random() * 0.73)),
      speed: 2.5 + random() * 6,
      depth: index % 2,
      opacity: (palette.daylight ? 0.88 : weather.cloudOpacity) * (0.62 + random() * 0.38)
    };
  });
  const rain = weather.description === 'rain';
  const snow = weather.description === 'snow';
  const stormIntensity = rain || snow ? createStormIntensity(seed ^ 0x45602051) : null;
  const calm = { ...weather, intensity: 0 };
  const particleCount = Math.round(width * (rain ? 1.65 : snow ? 1.24 : 0));
  const particles = Array.from({ length: particleCount }, () => {
    const depth = random() * 0.98;
    const x = random() * width;
    const impactY = Math.min(height - 1, Math.round(horizon + depth * (height - horizon)));
    const size = random();
    const speed = rain ? 105 + size * 42 : 9 + size * 16;
    const fallTime = impactY / speed;
    const impactTime = rain ? 0.4 + depth * 0.15 : 0.55;
    const cycle = fallTime + impactTime;
    return { x, impactY, depth, size, speed, fallTime, impactTime, cycle, start: random() * cycle, sway: random() * Math.PI * 2 };
  });
  const wrapX = x => ((x % width + width) % width);
  const fogDrift = 4;
  const fog = weather.description === 'fog' ? cityLayer(width + fogDrift * 2, height) : null;
  const stormVeil = stormIntensity ? cityLayer(width, height) : null;
  if (stormVeil) {
    const ctx = stormVeil.getContext('2d');
    const veil = ctx.createLinearGradient(0, 0, 0, height);
    const tone = snow ? palette.light : palette.haze;
    veil.addColorStop(0, tone + '09');
    veil.addColorStop(horizon / height, tone + (snow ? '58' : '36'));
    veil.addColorStop(1, tone + '0d');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, width, height);
  }
  if (fog) {
    const ctx = fog.getContext('2d');
    const veil = ctx.createLinearGradient(0, horizon * 0.69, 0, horizon * 1.15);
    veil.addColorStop(0, palette.voice + '00');
    veil.addColorStop(0.54, palette.voice + '47');
    veil.addColorStop(1, palette.voice + '00');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, fog.width, height);
    ctx.fillStyle = palette.voice + '21';
    for (let y = Math.round(horizon * 0.8); y < horizon * 1.1; y += 3) {
      const span = fog.width * (0.2 + random() * 0.65);
      ctx.fillRect(random() * (fog.width - span), y, span, 1);
    }
  }

  return {
    conditionsAt(time) {
      if (!stormIntensity) return calm;
      const intensity = stormIntensity(time);
      return {
        intensity,
        starVisibility: (rain ? 0.62 : 0.73) * (1 - intensity * 0.96),
        sunVisibility: 0.96 - intensity * (rain ? 0.54 : 0.47),
        chop: 0.7 + intensity * (rain ? 1.82 : 1.05)
      };
    },
    drawClouds(ctx, time, camera, intensity) {
      const cover = stormIntensity ? 0.55 + intensity * 0.72 : 1;
      for (const cloud of clouds) {
        const length = width + cloud.sprite.width;
        const offset = ((cloud.x * length + time * cloud.speed * windDirection) % length + length) % length;
        const x = Math.round(offset - cloud.sprite.width + camera.x * (2 + cloud.depth * 3));
        const y = cloud.y + Math.round(camera.y * (cloud.depth + 1));
        ctx.globalAlpha = Math.min(1, cloud.opacity * cover);
        ctx.drawImage(cloud.sprite, x, y);
      }
      ctx.globalAlpha = 1;
    },
    drawAir(ctx, time, bass, scrollSpeed, intensity) {
      if (fog) ctx.drawImage(fog, Math.round(Math.sin(time * 0.21) * fogDrift) - fogDrift, 0);
      if (stormVeil) {
        ctx.globalAlpha = intensity ** 1.7;
        ctx.drawImage(stormVeil, 0, 0);
      }
      ctx.fillStyle = palette.voice;
      const density = 0.08 + intensity * 0.92;
      const wind = windDirection * (rain ? 0.26 + intensity * 0.47 : intensity ** 2 * 0.32);
      for (let i = 0; i < particles.length; i++) {
        const strength = Math.min(1, (density - i / particleCount) * 12);
        if (strength <= 0) break;
        const particle = particles[i];
        const phase = (particle.start + time) % particle.cycle;
        if (phase >= particle.fallTime) {
          const age = phase - particle.fallTime;
          const landingX = wrapX(particle.x - (time - age) * scrollSpeed);
          const x = Math.round(landingX - age * scrollSpeed);
          drawWaterImpact(ctx, particle, x, age / particle.impactTime, rain, strength);
          continue;
        }
        const y = Math.floor(phase * particle.speed);
        const remaining = particle.impactY - y;
        const sway = rain ? 0 : (Math.sin(remaining * 0.05 + particle.sway) - Math.sin(particle.sway)) * 5;
        const drift = sway - remaining * wind;
        const x = wrapX(Math.round(particle.x + drift - time * scrollSpeed));
        const opacity = rain ? 0.15 + particle.size * 0.24 + bass * 0.1 : 0.24 + particle.size * 0.55;
        ctx.globalAlpha = opacity * strength * (0.58 + intensity * 0.42);
        if (rain) {
          const length = 2 + Math.floor(particle.size * (3 + intensity * 10));
          for (let offset = 0; offset < Math.min(remaining, length); offset++) {
            ctx.fillRect(wrapX(x + Math.round(offset * wind)), y + offset, 1, 1);
          }
        } else {
          const size = particle.size > 0.92 - intensity * 0.29 ? 2 : 1;
          ctx.fillRect(x, y, size, Math.min(remaining, size));
        }
      }
      ctx.globalAlpha = 1;
    }
  };
}
