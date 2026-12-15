// Exercise the shared web/Pi drawing code without a browser or LCD.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = vm.createContext({});
for (const file of ['signal-city', 'signal-shore']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public', file + '.js'), 'utf8'), app);
}
const palette = vm.runInContext('cityPalettes[0]', app);
const hull = app.interpolateColor(palette.ink, '#382a35', 0.38);
const glow = app.interpolateColor(palette.light, '#fff88c', 0.68);
const shade = app.interpolateColor(palette.water, palette.ink, 0.65);

// Generate neighboring islands from a single scene. Rebuilding a tile must
// bring back its own walkers, down to their outfits and step timing.
const groups = new Set(), outfits = new Set();
const land = new Uint8Array(4 * 120);
const walkingSeed = 1679714223; // Residents present, no fireflies.
const shore = app.createShoreEvents(walkingSeed, palette, 1);
for (let index = -100; index < 100; index++) {
  const length = 19 + Math.abs(index) % 65;
  land.fill(0);
  land.fill(255, 10 * 4, (10 + length) * 4);
  const path = app.islandFootpath(land, 120, walkingSeed, index);
  assert.deepEqual(app.islandFootpath(land, 120, walkingSeed, index), path);
  const people = path.group.people;
  groups.add(people.length);
  assert.equal(new Set(people.map(p => p.coat)).size, people.length);
  for (const person of people) {
    outfits.add([person.height, person.coat, person.style, person.hat, person.accessory].join(','));
    assert(path.center + person.offset - path.range >= 13);
    assert(path.center + person.offset + path.range <= 10 + length - 4);
  }
  // Before a boat or gust can arrive, every body and reflection stays on its path.
  const pixels = [];
  const ctx = { fillRect(x, y, w, h) {
    assert(x >= 10 && x + w <= 10 + length && w > 0 && h > 0);
    pixels.push([x, y, w, h, this.fillStyle]);
  } };
  shore(ctx, 120, 76, 0, 0, { paths: [path] }, 0);
  assert(pixels.some(([, y]) => y < 76) && pixels.some(([, y]) => y > 76));
}
assert.deepEqual([...groups].sort(), [1, 2, 3]);
assert(outfits.size > 100);

function frame(draw, width, time) {
  const height = width === 120 ? 120 : 250;
  const horizon = Math.floor(height * 0.64);
  const rows = [];
  let bugs = false, reflection = false, waves = 0;
  const ctx = {
    canvas: { height }, globalAlpha: 1,
    fillRect(x, y, w, h) {
      assert([x, y, w, h].every(Number.isInteger) && w > 0 && h > 0);
      assert(this.globalAlpha >= 0 && this.globalAlpha <= 1);
      if (this.fillStyle === glow) bugs = true;
      if (this.fillStyle === shade) waves++;
      if (this.fillStyle === hull && w > 2 && y > horizon) rows.push([x, y, w]);
      if (this.fillStyle === hull + '60' && y > horizon) reflection = true;
    }
  };
  draw(ctx, width, horizon, time, time * 5, null, 1, 5);
  assert.equal(ctx.globalAlpha, 1);
  const bottom = rows.at(-1);
  return { bugs, waves, reflection, rows, center: bottom && bottom[0] + (bottom[2] - 1) / 2 };
}

const random = app.cityRandom(41);
const designs = new Set();
let boats = 0, bugs = 0, breaks = 0;
for (let i = 0; i < 1000; i++) {
  const seed = Math.floor(random() * 2 ** 32);
  const direction = i % 2 ? 1 : -1;
  const draw = app.createShoreEvents(seed, palette, direction);
  // Every voyage in the first 54-second window is under way at its midpoint.
  const mid = frame(draw, 420, 27);
  const later = frame(draw, 120, 400);
  assert.equal(mid.bugs, later.bugs);
  assert.deepEqual(frame(draw, 420, 27), mid);
  if (frame(draw, 120, 7).waves) breaks++;
  if (mid.bugs) bugs++;
  if (!mid.rows.length) continue;
  boats++;
  designs.add(mid.rows.map(row => row[2]).join(','));
  for (const width of [120, 420]) {
    const before = frame(draw, width, 24);
    const after = frame(draw, width, 30);
    assert(before.reflection && after.reflection);
    assert((after.center - before.center) * direction > 0);
  }
}
assert(boats > 330 && boats < 470 && designs.size > 100);
assert(bugs > 190 && bugs < 310 && breaks > 400);
console.log(`1,000 scenes, ${outfits.size} walker outfits, ${boats} crossings, ${designs.size} hull profiles and ${bugs} firefly swarms.`);
