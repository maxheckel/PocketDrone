function captureWordReflection(caption, canvas, color, position, horizon) {
  caption.style.transform = '';
  const label = caption.getBoundingClientRect();
  const display = canvas.getBoundingClientRect();
  if (!label.width || !display.width || !display.height) return null;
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
  caption.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
  const text = caption.textContent.toUpperCase();
  const sprite = cityLayer(Math.ceil(label.width * scaleX), Math.max(1, Math.ceil(fontSize)));
  const ctx = sprite.getContext('2d');
  ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  const spacing = (parseFloat(style.letterSpacing) || 0) * scaleX;
  const widths = Array.from(text, letter => ctx.measureText(letter).width);
  let x = (sprite.width - widths.reduce((sum, width) => sum + width, 0) - spacing * (text.length - 1)) / 2;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  for (const [index, letter] of Array.from(text).entries()) {
    ctx.fillText(letter, x, sprite.height / 2);
    x += widths[index] + spacing;
  }
  return {
    sprite,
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

function createSignalMonitor(audio, analyser, recording) {
  const canvas = document.querySelector('#visualizer');
  const display = canvas.closest('.display');
  const ctx = canvas.getContext('2d');
  const captionText = document.querySelector('#spoken-word');
  const caption = captionText.parentElement;
  const level = document.querySelector('#level-value');
  const meter = document.querySelector('#level-meter');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const samples = analyser && new Float32Array(analyser.fftSize / 2);
  const frequencies = analyser && new Uint8Array(analyser.frequencyBinCount);
  const segments = Array.from({ length: 36 }, () => meter.appendChild(document.createElement('i')));
  const city = createSignalCity();
  const pointer = { x: 0, y: 0 };
  const camera = { x: 0, y: 0 };
  const energy = { bass: 0, middle: 0, treble: 0 };
  let palette = cityPalettes[0];
  let running = false;
  let frame = 0;
  let lastDraw = -Infinity;
  let lastMeterUpdate = -Infinity;
  let db = -60;
  let sceneWipe;
  let sceneStartedAt = 0;
  const pendingBeats = [];
  let spokenWord;
  let wordReflection;
  let recordedLevels;

  function bandPower(lowHz, highHz) {
    const binsPerHz = analyser.fftSize / audio.sampleRate;
    const start = Math.ceil(lowHz * binsPerHz);
    const end = Math.min(frequencies.length, Math.ceil(highHz * binsPerHz));
    let total = 0;
    for (let i = start; i < end; i++) total += (frequencies[i] / 255) ** 3;
    return Math.cbrt(total / Math.max(1, end - start));
  }

  function drawSceneWipe(width, height) {
    if (!sceneWipe) return;
    const { previous, start } = sceneWipe;
    const progress = (performance.now() - start) / 560;
    if (progress >= 1 || width !== previous.width || height !== previous.height) {
      sceneWipe = null;
      return;
    }
    for (let y = 0; y < height; y += 5) {
      const skew = Math.sin(y * 0.17) * width * 0.07 * Math.sin(progress * Math.PI);
      const edge = Math.max(0, Math.min(width, Math.round(width * progress + skew)));
      const rowHeight = Math.min(5, height - y);
      if (edge < width) ctx.drawImage(previous, edge, y, width - edge, rowHeight, edge, y, width - edge, rowHeight);
      if (edge > 0 && edge < width) {
        ctx.fillStyle = palette.light + '86';
        ctx.fillRect(edge - 1, y, 1, rowHeight);
      }
    }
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
      const horizon = city.waterline(canvas.width, canvas.height);
      wordReflection = captureWordReflection(caption, canvas, palette.voice, spokenWord.position, horizon);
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
    if (recording && running) recordedLevels = recording.sample(signal);
    const reflection = updateWord(now);

    if (running && analyser) {
      analyser.getFloatTimeDomainData(samples);
      analyser.getByteFrequencyData(frequencies);
    }
    const follow = running ? 0.18 : 1;
    camera.x += ((reducedMotion.matches ? 0 : pointer.x) - camera.x) * follow;
    camera.y += ((reducedMotion.matches ? 0 : pointer.y) - camera.y) * follow;
    energy.bass += ((running ? (recording ? recordedLevels?.bass ?? 0 : bandPower(35, 145)) : 0) - energy.bass) * 0.35;
    energy.middle += ((running ? (recording ? recordedLevels?.middle ?? 0 : bandPower(160, 1400)) : 0) - energy.middle) * 0.3;
    energy.treble += ((running ? (recording ? recordedLevels?.treble ?? 0 : bandPower(2100, 10500)) : 0) - energy.treble) * 0.4;
    const animated = running && !reducedMotion.matches;
    const sceneTime = reducedMotion.matches ? 0 : now - sceneStartedAt;
    while (pendingBeats.length && pendingBeats[0].when <= now) {
      const beat = pendingBeats.shift();
      if (animated && beat.when >= sceneStartedAt && now - beat.when <= 0.25) {
        city.beat(beat.when - sceneStartedAt, beat.pulse, beat.hasKick, beat.hasSnare);
      }
    }
    city.draw(ctx, width, height, sceneTime, energy, camera, reflection);
    drawSceneWipe(width, height);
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
    let power = 0;
    if (running) {
      power = recording ? recordedLevels?.power ?? 0 :
        samples.reduce((sum, value) => sum + value * value, 0) / samples.length;
    }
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
  canvas.setAttribute('aria-label', city.description);

  const signal = {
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
        position: { x: Math.random(), y: Math.random() }
      };
      spokenWord = timing;
      document.fonts.ready.then(() => {
        if (spokenWord !== timing) return;
        wordReflection = undefined;
        draw();
      });
    },
    setScene(scene) {
      signal.setWord('');
      if (running && !reducedMotion.matches) {
        const previous = cityLayer(canvas.width, canvas.height);
        previous.getContext('2d').drawImage(canvas, 0, 0);
        sceneWipe = { previous, start: performance.now() };
      }
      palette = city.setScene(scene);
      sceneStartedAt = audio.currentTime;
      pendingBeats.length = 0;
      wordReflection = undefined;
      canvas.setAttribute('aria-label', city.description);
      draw();
    },
    setPlaying(playing) {
      if (running === playing) return;
      running = playing;
      if (!playing) sceneWipe = null;
      cancelAnimationFrame(frame);
      draw();
      updateMeter();
      if (playing) frame = requestAnimationFrame(tick);
    }
  };
  return signal;
}
