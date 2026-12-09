function createMurmuration(seed) {
  const random = cityRandom(seed);
  const stepRate = 30;
  const neighborRadiusSquared = 38 ** 2;
  const separationRadiusSquared = 9 ** 2;
  const empty = [];
  let flock;
  let nextArrival = 3 + random() * 8;
  let lastStep = 0;
  let previousWidth;
  let previousHorizon;

  function startFlock(width, horizon, time, viewportLeft) {
    const direction = random() < 0.5 ? 1 : -1;
    const edge = viewportLeft + (direction > 0 ? 0 : width);
    const altitude = horizon * (0.28 + random() * 0.26);
    flock = {
      targetX: viewportLeft + width * (0.36 + random() * 0.28),
      targetY: altitude,
      turnAt: time + 5 + random() * 4,
      turnPending: false,
      leaveAt: time + 20 + random() * 17,
      exit: 0,
      birds: Array.from({ length: 30 + Math.floor(random() * 21) }, () => {
        const speed = 21 + random() * 13;
        const heading = (random() - 0.5) * 0.65;
        return {
          x: edge - direction * (8 + random() * 49),
          y: altitude + (random() - 0.5) * 35,
          vx: direction * Math.cos(heading) * speed,
          vy: Math.sin(heading) * speed,
          speed,
          drift: 0,
          wingspan: random() < 0.25 ? 2 : 1,
          flap: 6 + random() * 9,
          phase: random() * Math.PI * 2
        };
      })
    };
  }

  function advanceFlock(width, horizon, time, viewportLeft) {
    if (time >= flock.leaveAt && !flock.exit) {
      flock.exit = random() < 0.5 ? -1 : 1;
      flock.targetX = viewportLeft + (flock.exit < 0 ? -90 : width + 90);
    } else if (!flock.exit && flock.turnPending) {
      flock.targetX = viewportLeft + width * (0.16 + random() * 0.68);
      flock.targetY = horizon * (0.2 + random() * 0.39);
      flock.turnAt = time + 2.8 + random() * 4.2;
      flock.turnPending = false;
    }

    for (const bird of flock.birds) {
      let neighbors = 0;
      let centerX = 0, centerY = 0;
      let headingX = 0, headingY = 0;
      let repelX = 0, repelY = 0;
      for (const neighbor of flock.birds) {
        if (bird === neighbor) continue;
        const dx = neighbor.x - bird.x;
        const dy = neighbor.y - bird.y;
        const distanceSquared = dx * dx + dy * dy;
        if (distanceSquared >= neighborRadiusSquared) continue;
        neighbors++;
        centerX += dx;
        centerY += dy;
        headingX += neighbor.vx;
        headingY += neighbor.vy;
        if (distanceSquared < separationRadiusSquared) {
          const weight = 1 - distanceSquared / separationRadiusSquared;
          repelX -= dx * weight;
          repelY -= dy * weight;
        }
      }

      const targetX = flock.targetX - bird.x;
      const targetY = flock.targetY - bird.y;
      const distance = Math.max(15, Math.hypot(targetX, targetY));
      bird.drift = bird.drift * 0.91 + (random() - 0.5) * 7;
      let steerX = targetX / distance * 23 + repelX * 4 - bird.vy / bird.speed * bird.drift;
      let steerY = targetY / distance * 23 + repelY * 4 + bird.vx / bird.speed * bird.drift;
      if (neighbors) {
        steerX += centerX / neighbors * 0.95 + (headingX / neighbors - bird.vx) * 1.5;
        steerY += centerY / neighbors * 0.95 + (headingY / neighbors - bird.vy) * 1.5;
      }
      steerY += Math.max(0, horizon * 0.12 - bird.y) * 2;
      steerY -= Math.max(0, bird.y - horizon * 0.68) * 2;
      const vx = bird.vx + steerX / stepRate;
      const vy = bird.vy + steerY / stepRate;
      const speed = Math.hypot(vx, vy) || 1;
      const limitedSpeed = Math.max(bird.speed * 0.58, Math.min(bird.speed * 1.32, speed));
      bird.nextVx = vx / speed * limitedSpeed;
      bird.nextVy = vy / speed * limitedSpeed;
    }

    // Read everyone's old position before moving any bird.
    for (const bird of flock.birds) {
      bird.vx = bird.nextVx;
      bird.vy = bird.nextVy;
      bird.x += bird.vx / stepRate;
      bird.y += bird.vy / stepRate;
    }
    if (flock.exit && (time > flock.leaveAt + 23 || flock.birds.every(bird =>
      flock.exit < 0 ? bird.x < viewportLeft - 7 : bird.x > viewportLeft + width + 7))) {
      flock = undefined;
      nextArrival = time + 8 + random() * 18;
    }
  }

  function sample(time, width, horizon, scrollSpeed = 0) {
    const currentStep = Math.floor(time * stepRate);
    if (currentStep <= 0 || currentStep < lastStep) return empty;
    if (flock && (width !== previousWidth || horizon !== previousHorizon)) {
      const scaleX = width / previousWidth;
      const scaleY = horizon / previousHorizon;
      const viewportLeft = time * scrollSpeed;
      flock.targetX = viewportLeft + (flock.targetX - viewportLeft) * scaleX;
      flock.targetY *= scaleY;
      for (const bird of flock.birds) {
        bird.x = viewportLeft + (bird.x - viewportLeft) * scaleX;
        bird.y *= scaleY;
      }
    }
    previousWidth = width;
    previousHorizon = horizon;
    // Bound catch-up after a background tab has stopped drawing.
    lastStep = Math.max(lastStep, currentStep - 15);
    while (lastStep < currentStep) {
      const stepTime = ++lastStep / stepRate;
      const viewportLeft = stepTime * scrollSpeed;
      if (!flock && stepTime >= nextArrival) startFlock(width, horizon, stepTime, viewportLeft);
      if (flock) advanceFlock(width, horizon, stepTime, viewportLeft);
    }
    return flock?.birds ?? empty;
  }

  return {
    sample,
    accent(time) {
      if (flock && !flock.exit && time >= flock.turnAt) flock.turnPending = true;
    }
  };
}
