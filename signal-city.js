const cityPalettes = [
  { ink: '#070e17', sky: '#18203b', haze: '#b45561', far: '#383657', building: '#181c35', shadow: '#0b1324', neon: '#ff8664', light: '#ffe3a2', voice: '#91f5e4' },
  { ink: '#0a0921', sky: '#292054', haze: '#b14286', far: '#523967', building: '#211a43', shadow: '#110e29', neon: '#ff71c6', light: '#ffc4ec', voice: '#a4bdff' },
  { ink: '#07151a', sky: '#123047', haze: '#3b979e', far: '#225163', building: '#142b3c', shadow: '#0b1827', neon: '#56efd8', light: '#c4ffda', voice: '#ffc587' },
  { ink: '#0d120b', sky: '#272c1e', haze: '#819b45', far: '#414d37', building: '#202b22', shadow: '#121c17', neon: '#bddd66', light: '#ebffad', voice: '#a3ece1' },
  { ink: '#100d1d', sky: '#332750', haze: '#6b7bca', far: '#4b4b79', building: '#262041', shadow: '#181228', neon: '#a994ff', light: '#e5d9ff', voice: '#fbad8f' }
];

function cityRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function cityLayer(width, height) {
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  return layer;
}

function paintCitySky(ctx, width, height, horizon, palette, random, weather, night) {
  ctx.fillStyle = palette.ink;
  ctx.fillRect(0, 0, width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, palette.ink);
  sky.addColorStop(0.55, night ? palette.sky + 'a0' : palette.sky);
  sky.addColorStop(1, night ? palette.haze + '64' : palette.haze);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = palette.light;
  for (let i = 0; i < width * 0.95; i++) {
    const y = Math.floor(random() * horizon);
    ctx.globalAlpha = weather.starVisibility * (night ? 1 : 0.26) *
      (0.07 + random() * (y < horizon * 0.62 ? 0.5 : 0.2));
    ctx.fillRect(Math.floor(random() * width), y, random() < 0.09 ? 2 : 1, 1);
  }

  ctx.fillStyle = palette.neon;
  for (let i = 0; i < width / 5; i++) {
    const y = Math.floor(horizon * (0.45 + random() * 0.54));
    const x = Math.floor(random() * width);
    ctx.globalAlpha = 0.05 + random() * 0.1;
    ctx.fillRect(x, y, 5 + Math.floor(random() * width * 0.15), 1);
  }
  ctx.globalAlpha = 1;
}

function paintCityBuildings(ctx, width, horizon, palette, random, foreground) {
  const windows = [];
  const scale = Math.max(0.75, horizon / 125);
  const base = horizon + (foreground ? 3 : 1);

  for (let x = -24; x < width + 24;) {
    const span = Math.round(6 + random() * (foreground ? 20 : 13));
    const distanceFromCenter = Math.abs((x + span / 2) / width - 0.5) * 2;
    const centerClearance = foreground ? 0.25 + distanceFromCenter * 1.05 : 0.55 + distanceFromCenter * 0.5;
    const rise = Math.max(7, Math.round((10 + random() * (foreground ? 59 : 36)) * centerClearance * scale));
    const top = base - rise;
    ctx.fillStyle = foreground ? palette.building : palette.far;
    ctx.fillRect(x, top, span, rise);
    ctx.fillRect(x + 2, top - 2, Math.max(2, span - 5), 2);

    if (foreground) {
      ctx.fillStyle = palette.shadow;
      ctx.fillRect(x + Math.floor(span * 0.67), top, Math.ceil(span * 0.33), rise);
      ctx.fillStyle = palette.far;
      ctx.fillRect(x + 1, top, 1, rise - 2);
      if (rise > 24 && random() > 0.42) {
        ctx.fillStyle = palette.shadow;
        ctx.fillRect(x + 3, top - 6, 3, 6);
        ctx.fillRect(x + 4, top - 10, 1, 5);
        windows.push({ x: x + 4, y: top - 10, width: 1, color: palette.light });
      }
    }

    for (let y = top + 4; y < base - 3; y += foreground ? 5 : 4) {
      for (let vx = x + 3; vx < x + span - 2; vx += foreground ? 4 : 3) {
        if (random() < (foreground ? 0.56 : 0.69)) continue;
        const color = random() < 0.24 ? palette.voice : palette.neon;
        const windowWidth = foreground && random() > 0.75 ? 2 : 1;
        ctx.globalAlpha = foreground ? 0.46 : 0.25;
        ctx.fillStyle = color;
        ctx.fillRect(vx, y, windowWidth, 1);
        if (foreground && random() < 0.24) windows.push({ x: vx, y, width: windowWidth, color });
      }
    }
    ctx.globalAlpha = 1;
    if (foreground && span > 14 && rise > 22 && random() > 0.56) {
      ctx.fillStyle = palette.neon;
      ctx.fillRect(x + 3, top + 5, 1, 9);
      ctx.fillStyle = palette.light;
      ctx.fillRect(x + 3, top + 5, 1, 2);
    }
    x += span + Math.floor(random() * (foreground ? 5 : 3));
  }
  return windows;
}

function paintCityWater(ctx, width, height, horizon, center, palette) {
  const water = ctx.createLinearGradient(0, horizon, 0, height);
  water.addColorStop(0, palette.sky);
  water.addColorStop(0.45, palette.shadow);
  water.addColorStop(1, palette.ink);
  ctx.fillStyle = water;
  ctx.fillRect(0, horizon, width, height - horizon);

  const shore = ctx.createLinearGradient(0, horizon, 0, height);
  shore.addColorStop(0, palette.building);
  shore.addColorStop(1, palette.ink);
  ctx.fillStyle = shore;
  for (let y = horizon; y < height; y++) {
    const depth = (y - horizon) / (height - horizon);
    const halfCanal = Math.round(width * (0.28 + depth * 0.47));
    ctx.fillRect(0, y, Math.max(0, center - halfCanal), 1);
    ctx.fillRect(center + halfCanal, y, width, 1);
  }
}

function createSignalCity() {
  const terrains = ['city waterfront', 'forest lake', 'rural river'];
  let palette = cityPalettes[0];
  let seed = 64421;
  let paletteIndex = 0;
  let terrainIndex = 0;
  let weatherIndex = 0;
  let sunSlot = 1;
  let sunHeightSlot = 1;
  let night = false;
  let tempo = 88;
  let view;

  function rebuild(width, height) {
    const random = cityRandom(seed);
    const weather = landscapeWeather[weatherIndex];
    const horizon = Math.round(height * (0.62 + random() * 0.043));
    const sunX = Math.round(width * (0.285 + sunSlot * 0.215 + (random() - 0.5) * 0.045));
    const radiusScale = night ? 0.54 : 1;
    const radius = Math.max(1, Math.round(Math.min(width * 0.238, height * (0.19 + random() * 0.072)) * radiusScale));
    const sunY = Math.round(height * (0.3 + sunHeightSlot * 0.075 + random() * 0.035));
    const sky = cityLayer(width, height);
    const far = cityLayer(width, height);
    const near = cityLayer(width, height);
    const water = cityLayer(width, height);
    paintCitySky(sky.getContext('2d'), width, height, horizon, palette, random, weather, night);
    const farContext = far.getContext('2d');
    const nearContext = near.getContext('2d');
    let windows;
    if (terrainIndex === 0) {
      paintCityBuildings(farContext, width, horizon, palette, random, false);
      windows = paintCityBuildings(nearContext, width, horizon, palette, random, true);
    } else {
      const forest = terrainIndex === 1;
      paintRidges(farContext, width, horizon, palette, random, forest);
      windows = forest
        ? paintForest(nearContext, width, horizon, palette, random)
        : paintCountryside(nearContext, width, horizon, palette, random);
    }
    paintCityWater(water.getContext('2d'), width, height, horizon, Math.round(width / 2), palette);
    const waterHeight = height - horizon;
    const reflection = cityLayer(width, waterHeight);
    const reflectionContext = reflection.getContext('2d');
    reflectionContext.translate(0, 0.8);
    reflectionContext.scale(1, -0.8);
    reflectionContext.drawImage(far, 0, -horizon);
    reflectionContext.drawImage(near, 0, -horizon);
    const motes = Array.from({ length: Math.floor(width / 6) }, () => ({
      x: random(), y: random(), drift: 0.2 + random() * 0.8, phase: random() * 6.28
    }));
    const reflections = Array.from({ length: Math.floor(width / 2.6) }, () => ({
      x: random() * 2 - 1, depth: random(), size: 0.3 + random() * 0.7, phase: random() * 6.28
    }));
    const atmosphere = createWeatherView(width, height, horizon, palette, weather, random);
    view = { width, height, horizon, sunX, radius, sunY, sky, far, near, water, windows, motes, reflections, reflection, weather, atmosphere };
  }

  function drawSkyLight(ctx, center, y, radius, bass, visibility) {
    ctx.globalAlpha = visibility;
    const halo = ctx.createRadialGradient(center, y, radius * 0.6, center, y, radius * (1.78 + bass * 0.28));
    const haloColor = night ? '#a4bdf6' : palette.neon;
    halo.addColorStop(0, haloColor + (night ? '78' : 'ce'));
    halo.addColorStop(1, haloColor + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(center - radius * 2.1, y - radius * 2.1, radius * 4.2, radius * 4.2);

    const face = ctx.createLinearGradient(0, y - radius, 0, y + radius);
    face.addColorStop(0, night ? '#e5edff' : palette.light);
    face.addColorStop(0.44, night ? '#b6c8ed' : palette.neon);
    face.addColorStop(1, night ? '#7684b3' : palette.haze);
    ctx.fillStyle = face;
    for (let row = -radius; row <= radius; row++) {
      const depth = (row + radius) / (radius * 2);
      if (!night && depth > 0.38 && (row + radius) % 7 >= 4 - Math.floor(depth * 3)) continue;
      const half = Math.round(Math.sqrt(radius * radius - row * row));
      ctx.fillRect(center - half, y + row, half * 2 + 1, 1);
    }
    if (night) {
      ctx.fillStyle = '#6679a9';
      ctx.globalAlpha = visibility * 0.28;
      for (const [dx, dy, size] of [[-0.32, -0.26, 0.16], [0.32, -0.06, 0.22], [-0.12, 0.44, 0.26]]) {
        const craterRadius = Math.floor(radius * size);
        for (let row = -craterRadius; row <= craterRadius; row++) {
          const half = Math.floor(Math.sqrt(craterRadius ** 2 - row ** 2));
          ctx.fillRect(Math.round(center + dx * radius) - half, Math.round(y + dy * radius + row * 0.7), half * 2 + 1, 1);
        }
      }
    } else {
      ctx.fillStyle = palette.light;
      ctx.globalAlpha = visibility * (0.35 + bass * 0.48);
      ctx.fillRect(center - radius - 3, y, radius * 2 + 7, 1);
    }
    ctx.globalAlpha = 1;
  }

  function drawTransit(ctx, width, horizon, time, transitGlow) {
    const route = (0.71 + time * tempo / 9300) % 1;
    const x = Math.round(route * (width + 42) - 25);
    const y = horizon - 8;
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(0, y + 4, width, 2);
    ctx.fillStyle = palette.haze;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, y + 4, width, 1);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.far;
    ctx.fillRect(x, y, 18, 4);
    ctx.fillRect(x + 2, y - 1, 13, 1);
    ctx.fillStyle = palette.light;
    ctx.globalAlpha = 0.65 + transitGlow * 0.35;
    ctx.fillRect(x + 3, y + 1, 2, 1);
    ctx.fillRect(x + 7, y + 1, 2, 1);
    ctx.fillRect(x + 11, y + 1, 2, 1);
    ctx.fillRect(x + 16, y + 2, 3, 1);
    ctx.fillStyle = palette.neon;
    ctx.globalAlpha = 0.2 + transitGlow * 0.45;
    ctx.fillRect(x - 6, y + 2, 8, 1);
    ctx.globalAlpha = 1;
  }

  function drawPlane(ctx, width, horizon, time, visibility, pointer) {
    const intervalLength = 32;
    const interval = Math.floor(time / intervalLength);
    const random = cityRandom(seed ^ Math.imul(interval + 1, 0x85ebca6b));
    const departure = 3 + random() * 9;
    const duration = 10 + random() * 8;
    const elapsed = time % intervalLength - departure;
    if (elapsed < 0 || elapsed >= duration || (interval > 0 && random() < 0.25)) return;

    const direction = random() < 0.5 ? -1 : 1;
    const progress = elapsed / duration;
    const distance = progress * (width + 112) - 24;
    const altitude = horizon * (0.17 + random() * 0.27);
    const climb = (random() - 0.5) * horizon * 0.12;
    const x = Math.round((direction > 0 ? distance : width - distance) + pointer.x * 3);
    const y = Math.round(altitude + climb * progress + pointer.y * 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction, 1);
    ctx.fillStyle = night ? '#a9c5f5' : palette.voice;
    for (let trail = 18; trail < 76; trail += 4) {
      ctx.globalAlpha = (1 - trail / 76) * visibility * 0.46;
      const trailY = -Math.round(climb * trail / (width + 112));
      ctx.fillRect(-trail, trailY, 3, 1);
      ctx.fillRect(-trail - 1, trailY + 2, 3, 1);
    }

    // Draw the same silhouette facing either direction.
    ctx.globalAlpha = 0.35 + visibility * 0.65;
    ctx.fillStyle = palette.ink;
    ctx.fillRect(-11, -1, 21, 4);
    ctx.fillRect(-10, -5, 3, 4);
    ctx.fillRect(-5, 1, 8, 4);
    ctx.fillStyle = night ? '#91a7ca' : palette.light;
    ctx.fillRect(-10, 0, 19, 2);
    ctx.fillRect(9, 0, 2, 1);
    ctx.fillRect(-9, -4, 2, 4);
    ctx.fillRect(-6, -2, 4, 2);
    ctx.fillRect(-2, 1, 5, 2);
    ctx.fillRect(-4, 3, 5, 2);
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(6, 0, 2, 1);
    ctx.fillRect(-2, 1, 2, 1);
    if (elapsed % 1.8 < 0.15) {
      ctx.fillStyle = '#ff8874';
      ctx.fillRect(-4, 4, 1, 1);
      ctx.fillStyle = '#f0fbff';
      ctx.fillRect(-10, 0, 1, 1);
    }
    ctx.restore();
  }

  function draw(ctx, width, height, time, energy, pointer, wordReflection) {
    if (!view || width !== view.width || height !== view.height) rebuild(width, height);
    const { horizon, radius, sunY, sky, far, near, water, windows, motes, reflections, reflection, weather, atmosphere } = view;
    const { bass, middle, treble } = energy;
    const nearShift = Math.round(pointer.x * 7);
    const farShift = Math.round(pointer.x * 3);
    const sunX = view.sunX - Math.round(pointer.x * 5);
    ctx.drawImage(sky, 0, 0);
    drawSkyLight(ctx, sunX, sunY - Math.round(pointer.y * 4), radius, bass, weather.sunVisibility);
    if (night) drawShootingStar(ctx, time, width, horizon, seed, weather.starVisibility, pointer);
    if (terrainIndex === 0) drawPlane(ctx, width, horizon, time, weather.sunVisibility, pointer);
    atmosphere.drawClouds(ctx, time, pointer);

    ctx.fillStyle = palette.voice;
    for (const mote of motes) {
      const x = Math.round(((mote.x + time * 0.005 * mote.drift) % 1) * width);
      const y = Math.round(mote.y * (horizon - 2));
      ctx.globalAlpha = (0.13 + treble * 0.48) * (0.5 + 0.5 * Math.sin(time * 1.5 + mote.phase));
      ctx.fillRect(x, y, 1 + Math.round(treble * 2), 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(far, farShift, 0);
    ctx.drawImage(near, nearShift, 0);

    for (let i = 0; i < windows.length; i++) {
      const window = windows[i];
      ctx.fillStyle = window.color;
      ctx.globalAlpha = 0.13 + middle * 0.62 * (0.6 + 0.4 * Math.sin(time * 2.5 + i));
      ctx.fillRect(window.x + nearShift, window.y, window.width, 1);
    }
    ctx.globalAlpha = 1;
    if (terrainIndex === 0) drawTransit(ctx, width, horizon, time, middle);
    ctx.drawImage(water, 0, 0);

    const waterHeight = height - horizon;
    for (let row = 0; row < waterHeight; row += 2) {
      const depth = row / waterHeight;
      const shift = Math.round(Math.sin(time * 2.2 + row * 0.26) * (1 + depth * 6 + bass * 4) * weather.chop);
      ctx.globalAlpha = 0.52 * (1 - depth) ** 2;
      ctx.drawImage(reflection, 0, row, width, 1, shift, horizon + row, width, 1);
    }
    for (const reflection of reflections) {
      const depth = reflection.depth;
      const ripple = Math.sin(time * (2 + bass * 0.8) - depth * 26 + reflection.phase);
      const spread = radius * (0.65 + depth * 1.8);
      const x = sunX + reflection.x * spread + ripple * (2 + depth * 6);
      const y = horizon + depth * waterHeight;
      const length = Math.round(reflection.size * (2 + depth * 10) * (1 + bass * 1.5));
      ctx.fillStyle = night
        ? (reflection.size > 0.83 ? '#e5edff' : '#a4bdf6')
        : (reflection.size > 0.83 ? palette.light : palette.neon);
      ctx.globalAlpha = weather.sunVisibility * (0.3 + bass * 0.42) * (1 - depth * 0.72) * (0.6 + 0.4 * ripple);
      ctx.fillRect(Math.round(x), Math.round(y), length, depth > 0.72 ? 2 : 1);
    }
    ctx.globalAlpha = (terrainIndex === 0 ? 0.45 : 0.22) + bass * 0.35;
    ctx.fillStyle = palette.neon;
    ctx.fillRect(0, horizon, width, 1);
    ctx.globalAlpha = 1;
    if (wordReflection) drawWordReflection(ctx, wordReflection, horizon, time, bass, weather.chop);
    atmosphere.drawAir(ctx, time, bass);
  }

  return {
    draw,
    get description() {
      return `Audio-reactive pixel-art ${terrains[terrainIndex]} at ${night ? 'night' : 'dusk'} with ${landscapeWeather[weatherIndex].description}`;
    },
    setScene(scene) {
      const pitchClass = scene.tonic % 12;
      const shapeCode = ['sine', 'triangle', 'sawtooth', 'square'].indexOf(scene.leadShape);
      paletteIndex = (paletteIndex + 1 + (pitchClass + shapeCode) % (cityPalettes.length - 1)) % cityPalettes.length;
      palette = cityPalettes[paletteIndex];
      terrainIndex = (terrainIndex + 1 + Math.floor(Math.random() * (terrains.length - 1))) % terrains.length;
      weatherIndex = (weatherIndex + 1 + Math.floor(Math.random() * (landscapeWeather.length - 1))) % landscapeWeather.length;
      sunSlot = (sunSlot + 1 + Math.floor(Math.random() * 2)) % 3;
      sunHeightSlot = (sunHeightSlot + 1 + Math.floor(Math.random() * 2)) % 3;
      night = Math.random() < 0.48;
      tempo = scene.bpm;
      seed = (scene.bpm << 20) ^ (scene.tonic << 12) ^ Math.floor(Math.random() * 0xffffffff);
      view = null;
      const style = document.documentElement.style;
      style.setProperty('--acid', palette.light);
      style.setProperty('--cyan', palette.voice);
      style.setProperty('--ui-accent', palette.neon);
      style.setProperty('--ink', palette.ink);
      style.setProperty('--panel', palette.shadow);
      return palette;
    }
  };
}
