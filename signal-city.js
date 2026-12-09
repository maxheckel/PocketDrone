const cityPalettes = [
  {
    family: 'amber', ink: '#070e17', sky: '#18203b', dusk: '#694064', haze: '#c36562', nightGlow: '#663a59',
    water: '#263d59', far: '#383657', building: '#181c35', shadow: '#0b1324',
    neon: '#ff8664', light: '#ffe3a2', voice: '#91f5e4'
  },
  {
    family: 'pink', ink: '#130916', sky: '#3c1748', dusk: '#96305a', haze: '#ed717a', nightGlow: '#672243',
    water: '#155963', far: '#504667', building: '#172c37', shadow: '#0b1b23',
    neon: '#ff71c6', light: '#ffd1ef', voice: '#adf9e8'
  },
  {
    family: 'blue', ink: '#080f1d', sky: '#173854', dusk: '#4f84a8', haze: '#b7d9e0', nightGlow: '#285b7a',
    water: '#365974', far: '#506881', building: '#26344d', shadow: '#141c30',
    neon: '#80d7f2', light: '#e2f5ff', voice: '#ffcfa1'
  },
  {
    family: 'green', ink: '#11150b', sky: '#354021', dusk: '#6d853d', haze: '#c2be59', nightGlow: '#4c6725',
    water: '#404f31', far: '#646843', building: '#333728', shadow: '#202516',
    neon: '#bbec63', light: '#efffa9', voice: '#ffd0a1'
  },
  {
    family: 'violet', ink: '#120c22', sky: '#322766', dusk: '#7159a4', haze: '#cc9cc8', nightGlow: '#4a337e',
    water: '#3a365f', far: '#555587', building: '#242343', shadow: '#191633',
    neon: '#ab8cff', light: '#ead8ff', voice: '#ffcabb'
  },
  {
    family: 'amber', ink: '#151a13', sky: '#594432', dusk: '#bb7447', haze: '#efb96c', nightGlow: '#775134',
    water: '#315f58', far: '#52604c', building: '#253e37', shadow: '#132720',
    neon: '#ffad56', light: '#ffe5a1', voice: '#bcf6ce'
  },
  {
    family: 'blue', ink: '#070b22', sky: '#152f82', dusk: '#3179a9', haze: '#97bfab', nightGlow: '#163f86',
    water: '#204087', far: '#394b8d', building: '#1a2452', shadow: '#10172f',
    neon: '#ffe665', light: '#fff2b6', voice: '#b5f0ff'
  },
  {
    family: 'red', ink: '#180911', sky: '#4f162f', dusk: '#95394a', haze: '#d85c54', nightGlow: '#7e1a37',
    water: '#3e253f', far: '#5e3b51', building: '#382031', shadow: '#241323',
    neon: '#ff785f', light: '#ffceb5', voice: '#a7f2df'
  },
  {
    family: 'green', ink: '#071a19', sky: '#164744', dusk: '#437973', haze: '#a5b6a4', nightGlow: '#146155',
    water: '#225a57', far: '#416963', building: '#253c37', shadow: '#112b29',
    neon: '#71f1c1', light: '#dbffe9', voice: '#e8caff'
  },
  {
    family: 'neutral', ink: '#0d0e12', sky: '#2e3239', dusk: '#676b73', haze: '#a9a9ab', nightGlow: '#484a52',
    water: '#3c424b', far: '#595861', building: '#30333a', shadow: '#1a1b22',
    neon: '#c9cdcc', light: '#f2efe8', voice: '#f2c6cb'
  },
  {
    family: 'daylight', daylight: true, ink: '#102536', sky: '#2373c5', dusk: '#61bdec', haze: '#c2e9f0',
    water: '#4a9dbb', far: '#719e8c', building: '#3e745e', shadow: '#225043',
    neon: '#ffe286', light: '#fff5be', voice: '#ffe0ad'
  }
];

function cityRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function terrainRandom(seed, index) {
  const mixed = Math.imul(index ^ (index >>> 16), 0x45d9f3b);
  return cityRandom(seed ^ mixed ^ (mixed >>> 16));
}

function cityLayer(width, height) {
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  return layer;
}

function paintCitySky(ctx, width, height, horizon, palette, random, weather, stars) {
  const night = Boolean(stars);
  ctx.fillStyle = palette.ink;
  ctx.fillRect(0, 0, width, height);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, palette.daylight ? palette.sky : palette.ink);
  sky.addColorStop(0.34, night ? palette.sky + 'a0' : palette.sky);
  sky.addColorStop(0.76, night ? palette.nightGlow + '80' : palette.dusk);
  sky.addColorStop(1, night ? palette.nightGlow + 'b8' : palette.haze);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = palette.light;
  const starCount = palette.daylight ? 0 : Math.floor(width * 0.95);
  for (let i = 0; i < starCount; i++) {
    const y = Math.floor(random() * horizon);
    ctx.globalAlpha = weather.starVisibility * (night ? 1 : 0.26) *
      (0.07 + random() * (y < horizon * 0.62 ? 0.5 : 0.2));
    const x = Math.floor(random() * width);
    const size = random() < 0.09 ? 2 : 1;
    ctx.fillRect(x, y, size, 1);
    if (stars) stars.push({ x, y, size, brightness: ctx.globalAlpha });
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

function paintCityBuildings(ctx, width, horizon, palette, seed, foreground, origin) {
  const windows = [];
  const scale = Math.max(0.75, horizon / 125);
  const base = horizon + (foreground ? 3 : 1);
  const spacing = foreground ? 24 : 16;
  const first = Math.floor((origin - spacing) / spacing);
  const last = Math.floor((origin + width) / spacing);

  for (let index = first; index <= last; index++) {
    const random = terrainRandom(seed, index);
    const worldX = index * spacing;
    const x = worldX - origin + Math.floor(random() * 4);
    const span = 6 + Math.floor(random() * (spacing - 6));
    const density = 0.73 + Math.cos(worldX * 0.014 + (seed % 29)) * 0.27;
    const rise = Math.max(7, Math.round((10 + random() * (foreground ? 65 : 35)) * density * scale));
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
        if (x + 4 >= 0 && x + 4 < width) windows.push({ x: x + 4, y: top - 10, width: 1, color: palette.light });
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
        if (foreground && random() < 0.24 && vx >= 0 && vx < width) {
          windows.push({ x: vx, y, width: windowWidth, color });
        }
      }
    }
    ctx.globalAlpha = 1;
    if (foreground && span > 14 && rise > 22 && random() > 0.56) {
      ctx.fillStyle = palette.neon;
      ctx.fillRect(x + 3, top + 5, 1, 9);
      ctx.fillStyle = palette.light;
      ctx.fillRect(x + 3, top + 5, 1, 2);
    }
  }
  return windows;
}

function paintCityWater(ctx, width, height, horizon, palette) {
  const water = ctx.createLinearGradient(0, horizon, 0, height);
  water.addColorStop(0, palette.water);
  water.addColorStop(0.58, palette.daylight ? '#286a87' : palette.shadow);
  water.addColorStop(1, palette.daylight ? '#184e6c' : palette.ink);
  ctx.fillStyle = water;
  ctx.fillRect(0, horizon, width, height - horizon);
}

function composeTerrain(frame, strip, offset, time, middle) {
  const ctx = frame.getContext('2d');
  const pixelOffset = Math.floor(offset);
  ctx.clearRect(0, 0, frame.width, frame.height);
  for (const { sprite, left, windows } of strip(frame.width, pixelOffset)) {
    ctx.drawImage(sprite, left, 0);
    for (const window of windows) {
      ctx.fillStyle = window.color;
      ctx.globalAlpha = 0.13 + middle * 0.62 * (0.6 + 0.4 * Math.sin(time * 2.5 + window.x));
      ctx.fillRect(window.x + left, window.y, window.width, 1);
    }
    ctx.globalAlpha = 1;
  }
  // Resample each assembled layer once so fractional scroll doesn't expose tile edges.
  return pixelOffset - offset;
}

const skyReflectionScale = 0.65;

function drawReflectedStars(ctx, view, palette, time, bass, farShift, nearShift) {
  const { stars, starReflection, width, horizon, weather, farFrame, nearFrame } = view;
  const surface = starReflection.getContext('2d');
  const waterHeight = starReflection.height;
  surface.clearRect(0, 0, width, waterHeight);
  surface.fillStyle = palette.light;
  for (const star of stars) {
    const row = Math.round((horizon - star.y) * skyReflectionScale);
    if (row >= waterHeight) continue;
    const depth = row / waterHeight;
    const ripple = Math.sin(time * 2.2 + row * 0.26);
    const x = star.x + Math.round(ripple * (1 + depth * 3 + bass * 2) * weather.chop);
    const shimmer = 0.85 + 0.15 * Math.sin(time * 1.8 + star.x * 0.37 + row * 0.19);
    surface.globalAlpha = Math.min(0.58, star.brightness * 1.55 * (1 - depth * 0.48) * shimmer);
    surface.fillRect(x, row, star.size + (star.brightness > 0.4 ? 1 : 0), 1);
  }

  // The same shoreline that blocks stars above the water blocks their reflections.
  surface.globalAlpha = 1;
  surface.save();
  surface.globalCompositeOperation = 'destination-out';
  surface.setTransform(1, 0, 0, -skyReflectionScale, 0, horizon * skyReflectionScale);
  surface.drawImage(farFrame, farShift, 0);
  surface.drawImage(nearFrame, nearShift, 0);
  surface.restore();
  ctx.globalAlpha = 1;
  ctx.drawImage(starReflection, 0, horizon);
}

function createSignalCity() {
  const terrains = ['city waterfront', 'forest lake', 'rural river'];
  let palette = cityPalettes[0];
  let seed = 64421;
  let terrainIndex = 0;
  let weatherIndex = 0;
  let sunSlot = 1;
  let sunHeightSlot = 1;
  let night = false;
  let tempo = 88;
  let scrollDirection = 1;
  let view;
  let flock;

  function rebuild(width, height) {
    const random = cityRandom(seed);
    const weather = landscapeWeather[weatherIndex];
    const horizon = Math.round(height * (0.62 + random() * 0.043));
    const sunX = Math.round(width * (0.285 + sunSlot * 0.215 + (random() - 0.5) * 0.045));
    const radiusScale = night ? 0.54 : palette.daylight ? 0.58 : 1;
    const radius = Math.max(1, Math.round(Math.min(width * 0.238, height * (0.19 + random() * 0.072)) * radiusScale));
    const moon = night ? makeMoonSprite(radius, seed ^ 0xb5ad4ece, palette) : null;
    const sunElevation = palette.daylight ? 0.19 + sunHeightSlot * 0.045 : 0.3 + sunHeightSlot * 0.075;
    const sunY = Math.round(height * (sunElevation + random() * 0.035));
    const sky = cityLayer(width, height);
    const stars = night ? [] : null;
    const water = cityLayer(width, height);
    paintCitySky(sky.getContext('2d'), width, height, horizon, palette, random, weather, stars);
    const far = createTerrainStrip(horizon, palette, seed ^ 0x558d73bb, terrainIndex, false);
    const near = createTerrainStrip(horizon, palette, seed ^ 0x13c6b5b9, terrainIndex, true);
    const farFrame = cityLayer(width + 1, horizon + 4);
    const nearFrame = cityLayer(width + 1, horizon + 4);
    const flight = cityLayer(width, horizon);
    const flightContext = flight.getContext('2d');
    paintCityWater(water.getContext('2d'), width, height, horizon, palette);
    const reflection = cityLayer(width, Math.max(1, height - horizon));
    const flightReflection = cityLayer(width, reflection.height);
    const starReflection = stars ? cityLayer(width, reflection.height) : null;
    const reflectionContext = reflection.getContext('2d');
    const motes = Array.from({ length: palette.daylight ? 0 : Math.floor(width / 6) }, () => ({
      x: random(), y: random(), drift: 0.2 + random() * 0.8, phase: random() * 6.28
    }));
    const reflections = Array.from({ length: Math.floor(width / 2.6) }, () => ({
      x: random() * 2 - 1, depth: random(), size: 0.3 + random() * 0.7, phase: random() * 6.28
    }));
    const atmosphere = createWeatherView(width, height, horizon, palette, weather, random);
    view = {
      width, height, horizon, sunX, radius, sunY, sky, stars, moon, far, near, farFrame,
      nearFrame, flight, flightContext, water, motes, reflections, reflection, reflectionContext,
      flightReflection, starReflection, weather, atmosphere
    };
  }

  function drawSkyLight(ctx, center, y, radius, bass, visibility, moon) {
    ctx.globalAlpha = visibility;
    const halo = ctx.createRadialGradient(center, y, radius * 0.6, center, y, radius * (1.78 + bass * 0.28));
    const haloColor = palette.neon;
    halo.addColorStop(0, haloColor + (moon || palette.daylight ? '78' : 'ce'));
    halo.addColorStop(1, haloColor + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(center - radius * 2.1, y - radius * 2.1, radius * 4.2, radius * 4.2);

    if (moon) {
      ctx.drawImage(moon, center - radius, y - radius);
    } else {
      const face = ctx.createLinearGradient(0, y - radius, 0, y + radius);
      face.addColorStop(0, palette.light);
      face.addColorStop(0.44, palette.neon);
      face.addColorStop(1, palette.daylight ? '#ffc660' : palette.haze);
      ctx.fillStyle = face;
      for (let row = -radius; row <= radius; row++) {
        const depth = (row + radius) / (radius * 2);
        if (!palette.daylight && depth > 0.38 && (row + radius) % 7 >= 4 - Math.floor(depth * 3)) continue;
        const half = Math.round(Math.sqrt(radius * radius - row * row));
        ctx.fillRect(center - half, y + row, half * 2 + 1, 1);
      }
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
    if (elapsed < 0 || elapsed >= duration || (interval > 0 && random() < 0.25)) return false;

    const direction = random() < 0.5 ? -1 : 1;
    const progress = elapsed / duration;
    const travel = width + 72;
    const distance = progress * travel - 20;
    const altitude = horizon * (0.17 + random() * 0.27);
    const climb = (random() - 0.5) * horizon * 0.12;
    const x = Math.round((direction > 0 ? distance : width - distance) + pointer.x * 3);
    const y = Math.round(altitude + climb * progress + pointer.y * 2);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction, 1);
    ctx.fillStyle = palette.haze;
    for (let trail = 12; trail < 48; trail += 3) {
      ctx.globalAlpha = (1 - trail / 48) * visibility * 0.33;
      const trailY = -Math.round(climb * trail / travel);
      ctx.fillRect(-trail, trailY, 2, 1);
      ctx.fillRect(-trail - 1, trailY + 1, 2, 1);
    }

    // Draw the same silhouette facing either direction.
    ctx.globalAlpha = 0.48 + visibility * 0.4;
    ctx.fillStyle = palette.far;
    ctx.fillRect(-7, 0, 14, 2);
    ctx.fillRect(7, 0, 1, 1);
    ctx.fillRect(-7, -3, 1, 3);
    ctx.fillRect(-6, -2, 3, 2);
    ctx.fillRect(-3, 2, 5, 1);
    ctx.fillRect(-4, 3, 4, 1);
    ctx.fillStyle = palette.haze;
    ctx.globalAlpha = visibility * 0.63;
    ctx.fillRect(-7, -3, 1, 2);
    ctx.fillRect(-5, 0, 13, 1);
    ctx.fillRect(-3, 2, 3, 1);
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(5, 0, 2, 1);
    if (elapsed % 1.8 < 0.15) {
      ctx.fillStyle = palette.neon;
      ctx.fillRect(-4, 3, 1, 1);
      ctx.fillStyle = palette.light;
      ctx.fillRect(-7, 0, 1, 1);
    }
    ctx.restore();
    return true;
  }

  function drawFlock(ctx, width, horizon, time, visibility, pointer) {
    const intervalLength = 31;
    const interval = Math.floor(time / intervalLength);
    if (flock?.interval !== interval) {
      const random = cityRandom(seed ^ Math.imul(interval + 1, 0x27d4eb2f));
      const count = 4 + Math.floor(random() * 6);
      flock = {
        interval, passes: random() > 0.28,
        departure: 2 + random() * 10,
        duration: 9 + random() * 9,
        direction: random() < 0.5 ? -1 : 1,
        altitude: 0.23 + random() * 0.31,
        lift: (random() - 0.5) * 0.17,
        birds: Array.from({ length: count }, (_, index) => ({
          trail: index * 4 + random() * 5,
          offset: (index % 2 ? -1 : 1) * Math.ceil(index / 2) * 3 + (random() - 0.5) * 8,
          wingspan: random() < 0.7 ? 2 : 1,
          flap: 6 + random() * 7,
          phase: random() * Math.PI * 2
        }))
      };
    }
    const elapsed = time % intervalLength - flock.departure;
    if (!flock.passes || elapsed < 0 || elapsed >= flock.duration) return false;
    const progress = elapsed / flock.duration;
    const travel = (width + 64) * progress - 10;
    const centerX = (flock.direction > 0 ? travel : width - travel) + pointer.x * 3;
    const centerY = horizon * (flock.altitude + flock.lift * Math.sin(progress * Math.PI)) + pointer.y * 2;
    ctx.fillStyle = night ? palette.haze : palette.shadow;
    ctx.globalAlpha = 0.54 + visibility * 0.32;
    for (const bird of flock.birds) {
      const x = Math.round(centerX - flock.direction * bird.trail);
      const y = Math.round(centerY + bird.offset + Math.sin(elapsed * 1.7 + bird.phase) * 2);
      const wing = Math.round(Math.sin(elapsed * bird.flap + bird.phase));
      ctx.fillRect(x - bird.wingspan + 1, y, bird.wingspan * 2 - 1, 1);
      ctx.fillRect(x - bird.wingspan, y + wing, 1, 1);
      ctx.fillRect(x + bird.wingspan, y + wing, 1, 1);
    }
    ctx.globalAlpha = 1;
    return true;
  }

  function waterline(width, height) {
    if (!view || width !== view.width || height !== view.height) rebuild(width, height);
    return view.horizon;
  }

  function draw(ctx, width, height, time, energy, pointer, wordReflection) {
    const horizon = waterline(width, height);
    const {
      sunX, radius, sunY, sky, stars, moon, far, near, farFrame, nearFrame, water,
      flight, flightContext, flightReflection, motes, reflections, reflection, reflectionContext, weather, atmosphere
    } = view;
    const { bass, middle, treble } = energy;
    const scrollSpeed = scrollDirection * (4 + (Math.min(tempo, 140) - 48) * 0.025);
    const distance = time * scrollSpeed;
    const farShift = composeTerrain(farFrame, far, distance * 0.48 - pointer.x * 3, time, middle);
    const nearShift = composeTerrain(nearFrame, near, distance - pointer.x * 7, time, middle);
    ctx.drawImage(sky, 0, 0);
    drawSkyLight(ctx, sunX, sunY, radius, bass, weather.sunVisibility, moon);
    if (night) drawShootingStar(ctx, time, width, horizon, seed, weather.starVisibility, pointer);
    flightContext.clearRect(0, 0, width, horizon);
    const hasPlane = terrainIndex === 0 && drawPlane(flightContext, width, horizon, time, weather.sunVisibility, pointer);
    const hasFlock = drawFlock(flightContext, width, horizon, time, weather.sunVisibility, pointer);
    const flightVisible = hasPlane || hasFlock;
    if (flightVisible) ctx.drawImage(flight, 0, 0);
    atmosphere.drawClouds(ctx, time, pointer);

    ctx.fillStyle = palette.voice;
    for (const mote of motes) {
      const x = Math.round(((mote.x + time * 0.005 * mote.drift) % 1) * width);
      const y = Math.round(mote.y * (horizon - 2));
      ctx.globalAlpha = (0.13 + treble * 0.48) * (0.5 + 0.5 * Math.sin(time * 1.5 + mote.phase));
      ctx.fillRect(x, y, 1 + Math.round(treble * 2), 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(farFrame, farShift, 0);
    ctx.drawImage(nearFrame, nearShift, 0);
    reflectionContext.setTransform(1, 0, 0, 1, 0, 0);
    reflectionContext.clearRect(0, 0, reflection.width, reflection.height);
    if (stars) {
      reflectionContext.setTransform(1, 0, 0, -skyReflectionScale, 0, horizon * skyReflectionScale);
      drawSkyLight(reflectionContext, sunX, sunY, radius, bass, weather.sunVisibility * 0.75, moon);
      drawShootingStar(reflectionContext, time, width, horizon, seed, weather.starVisibility, pointer);
    }
    reflectionContext.setTransform(1, 0, 0, -0.8, 0, (horizon + 1) * 0.8);
    reflectionContext.drawImage(farFrame, farShift, 0);
    reflectionContext.drawImage(nearFrame, nearShift, 0);
    if (palette.daylight) {
      reflectionContext.save();
      reflectionContext.resetTransform();
      reflectionContext.globalCompositeOperation = 'source-atop';
      reflectionContext.globalAlpha = 0.72;
      reflectionContext.fillStyle = '#397b9a';
      reflectionContext.fillRect(0, 0, reflection.width, reflection.height);
      reflectionContext.restore();
    }
    if (flightVisible) {
      // Reflect the visible silhouettes, excluding anything behind the terrain.
      flightContext.globalCompositeOperation = 'destination-out';
      flightContext.drawImage(farFrame, farShift, 0);
      flightContext.drawImage(nearFrame, nearShift, 0);
      flightContext.globalCompositeOperation = 'source-over';
      const surface = flightReflection.getContext('2d');
      const flightReflectionScale = 0.45;
      surface.resetTransform();
      surface.clearRect(0, 0, flightReflection.width, flightReflection.height);
      surface.setTransform(1, 0, 0, -flightReflectionScale, 0, horizon * flightReflectionScale);
      surface.drawImage(flight, 0, 0);
    }
    ctx.globalAlpha = 1;
    if (terrainIndex === 0) drawTransit(ctx, width, horizon, time, middle);
    ctx.drawImage(water, 0, 0);

    const waterHeight = height - horizon;
    for (let row = 0; row < waterHeight; row++) {
      const depth = row / waterHeight;
      const shift = Math.round(Math.sin(time * 2.2 + row * 0.26) * (1 + depth * 6 + bass * 4) * weather.chop);
      const left = Math.max(0, shift);
      const right = Math.min(width, width + shift);
      if (right <= left) continue;
      const opacity = (night ? 0.62 : 0.52) * (1 - depth) ** 2;
      ctx.globalAlpha = row % 2 === 0 ? opacity : opacity * 0.48;
      const span = right - left;
      ctx.drawImage(reflection, left - shift, row, span, 1, left, horizon + row, span, 1);
      if (flightVisible) {
        ctx.globalAlpha = (row % 2 === 0 ? 0.58 : 0.38) * (1 - depth * 0.7);
        ctx.drawImage(flightReflection, left - shift, row, span, 1, left, horizon + row, span, 1);
      }
    }
    if (stars) drawReflectedStars(ctx, view, palette, time, bass, farShift, nearShift);
    const glint = palette.daylight ? '#9cd7ed' : palette.neon;
    const brightGlint = palette.daylight ? '#e0f7ff' : palette.light;
    for (const reflection of reflections) {
      const depth = reflection.depth;
      const ripple = Math.sin(time * (2 + bass * 0.8) - depth * 26 + reflection.phase);
      const spread = radius * (0.65 + depth * 1.8);
      const x = sunX + reflection.x * spread + ripple * (2 + depth * 6);
      const y = horizon + depth * waterHeight;
      const length = Math.round(reflection.size * (2 + depth * 10) * (1 + bass * 1.5));
      ctx.fillStyle = reflection.size > 0.83 ? brightGlint : glint;
      ctx.globalAlpha = weather.sunVisibility * (0.3 + bass * 0.42) * (1 - depth * 0.72) * (0.6 + 0.4 * ripple);
      ctx.fillRect(Math.round(x), Math.round(y), length, depth > 0.72 ? 2 : 1);
    }
    ctx.globalAlpha = (terrainIndex === 0 ? 0.45 : 0.22) + bass * 0.35;
    ctx.fillStyle = glint;
    ctx.fillRect(0, horizon, width, 1);
    ctx.globalAlpha = 1;
    if (wordReflection) drawWordReflection(ctx, wordReflection, horizon, time, bass, weather.chop);
    atmosphere.drawAir(ctx, time, bass, scrollSpeed);
  }

  return {
    draw, waterline,
    get description() {
      const timeOfDay = palette.daylight ? 'in daylight' : night ? 'at night' : 'at dusk';
      return `Audio-reactive pixel-art ${terrains[terrainIndex]} ${timeOfDay} with ${landscapeWeather[weatherIndex].description}`;
    },
    setScene(scene) {
      const pitchClass = scene.tonic % 12;
      const shapeCode = ['sine', 'triangle', 'sawtooth', 'square'].indexOf(scene.leadShape);
      const alternatives = cityPalettes.filter(candidate => candidate.family !== palette.family);
      const colorRoll = Math.floor(Math.random() * alternatives.length);
      palette = alternatives[(pitchClass + shapeCode + colorRoll) % alternatives.length];
      terrainIndex = (terrainIndex + 1 + Math.floor(Math.random() * (terrains.length - 1))) % terrains.length;
      weatherIndex = palette.daylight
        ? 0
        : (weatherIndex + 1 + Math.floor(Math.random() * (landscapeWeather.length - 1))) % landscapeWeather.length;
      sunSlot = (sunSlot + 1 + Math.floor(Math.random() * 2)) % 3;
      sunHeightSlot = (sunHeightSlot + 1 + Math.floor(Math.random() * 2)) % 3;
      scrollDirection = Math.random() < 0.5 ? -1 : 1;
      night = !palette.daylight && Math.random() < 0.48;
      tempo = scene.bpm;
      seed = (scene.bpm << 20) ^ (scene.tonic << 12) ^ Math.floor(Math.random() * 0xffffffff);
      view = null;
      flock = null;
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
