function captureWordReflection(caption, canvas, color, position, horizon) {
  const text = caption.firstElementChild;
  const rise = text.style.transform;
  text.style.transform = '';
  caption.style.transform = '';
  const label = caption.getBoundingClientRect();
  const display = canvas.getBoundingClientRect();
  if (!label.width || !display.width || !display.height || !text.firstChild) {
    text.style.transform = rise;
    return null;
  }
  const style = getComputedStyle(caption);
  const scaleX = canvas.width / display.width;
  const scaleY = canvas.height / display.height;
  const fontHeight = parseFloat(style.fontSize);
  const fontSize = fontHeight * scaleY;
  const horizontalRoom = Math.max(0, (display.width - label.width) / 2 - 16);
  const offsetX = (position.x * 2 - 1) * horizontalRoom;
  const lowestSurface = label.bottom + Math.max(0, parseFloat(style.marginBottom) - fontHeight * 0.9);
  const shoreline = display.top + horizon / scaleY;
  const surfaceRoom = Math.max(0, lowestSurface - shoreline);
  const highestSurface = shoreline + Math.min(label.height * 0.45, surfaceRoom * 0.25);
  const offsetY = lowestSurface - label.bottom - Math.max(0, lowestSurface - highestSurface) * (1 - position.y);
  const lines = text.getBoundingClientRect();
  const sprite = cityLayer(Math.ceil(label.width * scaleX), Math.max(1, Math.ceil(lines.height * scaleY)));
  const ctx = sprite.getContext('2d');
  ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  const letters = text.firstChild;
  const range = document.createRange();
  for (let index = 0; index < letters.length; index++) {
    const letter = letters.data[index];
    if (letter === ' ') continue;
    range.setStart(letters, index);
    range.setEnd(letters, index + 1);
    const box = range.getBoundingClientRect();
    ctx.fillText(letter.toUpperCase(), (box.left - label.left) * scaleX,
      (box.top + box.height * 0.5 - lines.top) * scaleY);
  }
  text.style.transform = rise;
  caption.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
  return {
    sprite, color,
    x: Math.round((label.left + offsetX - display.left) * scaleX),
    y: Math.round((label.bottom + offsetY - display.top) * scaleY)
  };
}

function drawWordReflection(ctx, { sprite, x, y, elevation }, horizon, time, bass, chop) {
  const visibleRows = Math.round(sprite.height * elevation);
  const height = Math.ceil(visibleRows * 0.8);
  for (let row = 0; row < height; row++) {
    if (y + row < horizon) continue;
    const depth = row / (sprite.height * 0.8);
    const sourceY = visibleRows - 1 - Math.floor(row / 0.8);
    const ripple = Math.round(Math.sin(time * 2.4 + row * 0.71) * (1 + bass * 3 + depth * 1.5) * chop);
    ctx.globalAlpha = (0.62 + bass * 0.22) * (1 - depth * 0.92) * (row % 4 === 3 ? 0.32 : 1);
    ctx.drawImage(sprite, 0, sourceY, sprite.width, 1, x + ripple, y + row, sprite.width, 1);
  }
  ctx.globalAlpha = 1;
}

function wordElevation(now, { startsAt, sinkStartsAt, riseTime, sinkTime }) {
  const progress = Math.min(1, (now - startsAt) / riseTime, 1 - (now - sinkStartsAt) / sinkTime);
  if (progress <= 0) return 0;
  return progress * progress * (3 - 2 * progress);
}

function createSignalMonitor(audio, analyser) {
  const canvas = document.querySelector('#visualizer');
  const display = canvas.closest('.display');
  const ctx = canvas.getContext('2d');
  const captionText = document.querySelector('#spoken-word');
  const caption = captionText.parentElement;
  const level = document.querySelector('#level-value');
  const meter = document.querySelector('#level-meter');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const samples = new Float32Array(analyser.fftSize / 2);
  const frequencies = new Uint8Array(analyser.frequencyBinCount);
  const segments = Array.from({ length: 36 }, () => meter.appendChild(document.createElement('i')));
  // One base-36 digit keeps the same horizon height across transitions and shares.
  let waterSlot = Math.floor(Math.random() * 36);
  const waterLevel = () => 0.62 + waterSlot * 0.043 / 36;
  let wordRandom;
  const songTransitionSeconds = 42;
  const manualTransitionSeconds = 1.5;
  const blendLayer = cityLayer(1, 1);
  const blendContext = blendLayer.getContext('2d');
  const interruptedLayer = cityLayer(1, 1);
  const themeColors = {
    '--acid': 'light', '--cyan': 'voice', '--ui-accent': 'neon', '--ink': 'ink', '--panel': 'shadow'
  };
  const paletteKeys = ['sky', ...Object.values(themeColors)];
  let landscape = { city: createSignalCity(waterLevel()), start: 0 };
  let incoming;
  let hasSong = false;
  let renderedPalette = cityPalettes[0];
  const pointer = { x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const energy = { bass: 0, middle: 0, treble: 0 };
  let voiceColor = cityPalettes[0].voice;
  let tint = cityPalettes[0].sky;
  let running = false;
  let frame = 0;
  let lastDraw = -Infinity;
  let lastMeterUpdate = -Infinity;
  let db = -60;
  let lastThemeUpdate = -Infinity;
  const pendingBeats = [];
  let spokenWord;
  let wordReflection;

  function bandPower(lowHz, highHz) {
    const binsPerHz = analyser.fftSize / audio.sampleRate;
    const start = Math.ceil(lowHz * binsPerHz);
    const end = Math.min(frequencies.length, Math.ceil(highHz * binsPerHz));
    let total = 0;
    for (let i = start; i < end; i++) total += (frequencies[i] / 255) ** 3;
    return Math.cbrt(total / Math.max(1, end - start));
  }

  function updateTheme(amount, drift) {
    const from = incoming?.snapshot?.palette ?? landscape.city.settings.palette;
    const to = incoming?.city.settings.palette ?? from;
    renderedPalette = Object.fromEntries(paletteKeys.map(key => [key, interpolateColor(from[key], to[key], amount)]));
    tint = interpolateColor(renderedPalette.sky, renderedPalette.neon, drift);
    const root = document.documentElement.style;
    for (const [property, key] of Object.entries(themeColors)) {
      const color = interpolateColor(renderedPalette[key], tint, key === 'voice' ? 0.02 : 0.07);
      root.setProperty(property, color);
      if (key === 'voice') voiceColor = color;
    }
  }

  function captureLandscape(settings) {
    // Start the new fade from the last visible frame, even mid-dissolve.
    interruptedLayer.width = canvas.width;
    interruptedLayer.height = canvas.height;
    interruptedLayer.getContext('2d').drawImage(canvas, 0, 0);
    return { settings, palette: renderedPalette };
  }

  function updateWord(now) {
    if (!spokenWord || now < spokenWord.startsAt) return null;
    const { text, sinkStartsAt, sinkTime } = spokenWord;
    const still = reducedMotion.matches;
    if (now >= sinkStartsAt + (still ? 0 : sinkTime)) {
      spokenWord = undefined;
      captionText.textContent = '';
      wordReflection = undefined;
      return null;
    }
    const elevation = still ? 1 : wordElevation(now, spokenWord);
    if (captionText.textContent !== text) captionText.textContent = text;
    captionText.style.transform = `translateY(${(1 - elevation) * 100}%)`;
    if (wordReflection === undefined) {
      const horizon = Math.round(canvas.height * waterLevel());
      wordReflection = captureWordReflection(caption, canvas, voiceColor, spokenWord.position, horizon);
    }
    if (wordReflection && wordReflection.color !== voiceColor) {
      const { sprite } = wordReflection;
      const spriteContext = sprite.getContext('2d');
      spriteContext.globalCompositeOperation = 'source-in';
      spriteContext.fillStyle = voiceColor;
      spriteContext.fillRect(0, 0, sprite.width, sprite.height);
      spriteContext.globalCompositeOperation = 'source-over';
      wordReflection.color = voiceColor;
    }
    return wordReflection && { ...wordReflection, elevation };
  }

  function draw() {
    if (!ctx) return;
    const pixelScale = Math.max(2, canvas.clientWidth / 420);
    const width = Math.max(1, Math.round(canvas.clientWidth / pixelScale));
    const height = Math.max(1, Math.round(canvas.clientHeight / pixelScale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      wordReflection = undefined;
    }
    const now = audio.currentTime;
    const still = reducedMotion.matches;
    const animated = running && !still;
    if (incoming && (still || now - incoming.start >= incoming.duration)) {
      landscape = { city: incoming.city, start: incoming.start };
      incoming = undefined;
      canvas.setAttribute('aria-label', landscape.city.description);
      lastThemeUpdate = -Infinity;
    }
    const progress = incoming ? Math.max(0, (now - incoming.start) / incoming.duration) : 0;
    const blend = progress * progress * (3 - 2 * progress);
    if (incoming) incoming.blend = blend;
    if (now - lastThemeUpdate >= 0.16) {
      const drift = still ? 0.5 : 0.5 + 0.5 * Math.sin(now * 0.05);
      updateTheme(blend, drift);
      lastThemeUpdate = now;
    }
    const reflection = updateWord(now);

    if (running) {
      analyser.getFloatTimeDomainData(samples);
      analyser.getByteFrequencyData(frequencies);
    }
    const follow = running ? 0.18 : 1;
    camera.x += ((still ? 0 : pointer.x) - camera.x) * follow;
    camera.y += ((still ? 0 : pointer.y) - camera.y) * follow;
    energy.bass += ((running ? bandPower(35, 145) : 0) - energy.bass) * 0.35;
    energy.middle += ((running ? bandPower(160, 1400) : 0) - energy.middle) * 0.3;
    energy.treble += ((running ? bandPower(2100, 10500) : 0) - energy.treble) * 0.4;
    while (pendingBeats.length && pendingBeats[0].when <= now) {
      const beat = pendingBeats.shift();
      if (!animated || now - beat.when > 0.25) continue;
      for (const view of [landscape, incoming]) {
        if (view && beat.when >= view.start) {
          view.city.beat(beat.when - view.start, beat.pulse, beat.hasKick, beat.hasSnare);
        }
      }
    }
    const snapshot = incoming?.snapshot;
    if (snapshot) ctx.drawImage(interruptedLayer, 0, 0, width, height);
    else landscape.city.draw(ctx, width, height, still ? 0 : Math.max(0, now - landscape.start), energy, camera, reflection);
    if (incoming) {
      if (blendLayer.width !== width || blendLayer.height !== height) {
        blendLayer.width = width;
        blendLayer.height = height;
      }
      incoming.city.draw(blendContext, width, height, Math.max(0, now - incoming.start), energy, camera, reflection);
      ctx.globalAlpha = blend;
      ctx.drawImage(blendLayer, 0, 0);
      ctx.globalAlpha = 1;
    }
    if (!still) {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.11 * (snapshot ? blend : 1);
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
  }

  display.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const bounds = display.getBoundingClientRect();
    pointer.x = 2 * (event.clientX - bounds.left) / bounds.width - 1;
    pointer.y = 2 * (event.clientY - bounds.top) / bounds.height - 1;
    if (!running) draw();
  });
  display.addEventListener('pointerleave', () => {
    pointer.x = 0;
    pointer.y = 0;
    if (!running) draw();
  });

  function updateMeter() {
    const power = running ? samples.reduce((sum, value) => sum + value * value, 0) / samples.length : 0;
    const measured = power > 0 ? 10 * Math.log10(power) : -60;
    db = running ? Math.max(-60, measured, db - 5) : -60;
    const active = Math.max(0, Math.round((db + 60) / 60 * segments.length));
    segments.forEach((segment, index) => segment.classList.toggle('lit', index < active));
    const reading = Math.min(0, Math.round(db));
    const label = db <= -60 ? '−∞ dBFS' : `${reading} dBFS`;
    if (level.textContent !== label) {
      level.textContent = label;
      meter.setAttribute('aria-valuenow', reading);
      meter.setAttribute('aria-valuetext', db <= -60 ? 'Silent' : label);
    }
  }

  function tick(now) {
    if (now - lastDraw >= (reducedMotion.matches ? 125 : 1000 / 60 - 1)) {
      draw();
      lastDraw = now;
    }
    if (now - lastMeterUpdate >= 125) {
      updateMeter();
      lastMeterUpdate = now;
    }
    frame = requestAnimationFrame(tick);
  }

  const resize = new ResizeObserver(() => {
    wordReflection = undefined;
    draw();
  });
  resize.observe(canvas);
  canvas.setAttribute('aria-label', landscape.city.description);

  return {
    queueBeat(when, pulse, hasKick, hasSnare) {
      if (when < audio.currentTime - 0.25) return;
      if (pendingBeats.length >= 16) pendingBeats.shift();
      pendingBeats.push({ when, pulse, hasKick, hasSnare });
    },
    setWord(text, startsAt, endsAt) {
      captionText.textContent = '';
      spokenWord = undefined;
      wordReflection = undefined;
      if (!text) return;
      const duration = endsAt - startsAt;
      const timing = {
        text, startsAt,
        sinkStartsAt: endsAt + 3,
        riseTime: Math.min(1.4, duration * 0.72),
        sinkTime: 3,
        position: { x: wordRandom(), y: wordRandom() }
      };
      spokenWord = timing;
      document.fonts.ready.then(() => {
        if (spokenWord !== timing) return;
        wordReflection = undefined;
        draw();
      });
    },
    setScene(scene, start, manual, savedLandscape) {
      const first = !hasSong;
      hasSong = true;
      let previous = incoming && incoming.blend >= 0.5
        ? incoming.city.settings
        : incoming?.snapshot?.settings ?? landscape.city.settings;
      if (first && !savedLandscape) {
        previous = { ...previous, terrainIndex: -1, palette: {}, scrollDirection: Math.random() < 0.5 ? -1 : 1 };
      }
      waterSlot = savedLandscape?.waterSlot ?? waterSlot;
      const city = createSignalCity(waterLevel());
      city.setScene(scene, previous, savedLandscape);
      wordRandom = cityRandom(city.settings.seed ^ 0xc45e12b7);
      if (first || reducedMotion.matches) {
        landscape = { city, start };
        incoming = undefined;
        canvas.setAttribute('aria-label', city.description);
      } else {
        const snapshot = incoming ? captureLandscape(previous) : undefined;
        incoming = { city, start, snapshot, duration: manual ? manualTransitionSeconds : songTransitionSeconds, blend: 0 };
      }
      lastThemeUpdate = -Infinity;
      pendingBeats.length = 0;
      draw();
      return { ...city.settings, waterSlot };
    },
    setPlaying(playing) {
      if (running === playing) return;
      running = playing;
      cancelAnimationFrame(frame);
      draw();
      updateMeter();
      if (playing) frame = requestAnimationFrame(tick);
    }
  };
}
