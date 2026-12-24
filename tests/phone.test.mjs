import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { wheel } from '../src/core/input.js';
import { clamp, createRng, wrapAngle } from '../src/core/math.js';
import { Pace } from '../src/core/pace.js';
import { steady } from '../src/sim/pilot.js';
import { Race } from '../src/sim/race.js';
import { REST, Sleigh, TOP } from '../src/sim/sleigh.js';
import { TRAIL_HALF, Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();

/** A slow thumb: sees everything a quarter of a second late, decides five times a second and misses a little. */
function lap(thumb, help, seed = 3) {
  const game = new Race(valley, { solo: true, seed: 24 });
  const rng = createRng(seed);
  const seen = [];
  let [steer, off, resets] = [0, 0, 0];
  for (let n = 0; n < 120 * 240 && !game.done; n++) {
    const p = game.player;
    const { dist } = game.racers[0];
    const goal = valley.trail(dist + 9 + Math.max(0, p.speed) * 0.55);
    seen.push(wrapAngle(Math.atan2(goal.x - p.x, goal.z - p.z) - p.h) + (rng() - 0.5) * 0.25);
    if (n % 24 === 0) steer = thumb(seen[Math.max(0, n - 30)]);
    const wish = { steer, gas: 1, brake: 0, drift: false, boost: false };
    game.step(DT, help ? steady(p, dist, wish) : wish);
    resets += game.events.splice(0).filter((e) => e.type === 'reset').length;
    if (game.time > 0 && p.away > TRAIL_HALF) off += DT;
  }
  return { done: game.done, time: game.time, off, resets };
}
const arrows = (turn) => (Math.abs(turn) < 0.12 ? 0 : Math.sign(turn));
const slide = (turn) => (Math.abs(turn) < 0.12 ? 0 : wheel(-clamp(turn * 80, -70, 70)));

test('a slow thumb stays on the trail with the new steering', (t) => {
  const sum = (thumb, help) => [1, 2, 3, 4, 5].map((s) => lap(thumb, help, s)).reduce((a, b) => ({ time: a.time + b.time / 5, off: a.off + b.off / 5, done: a.done && b.done }), { time: 0, off: 0, done: true });
  const [before, after] = [sum(arrows, false), sum(slide, true)];
  t.diagnostic(`before: ${before.off.toFixed(1)} s beside the trail, lap ${before.time.toFixed(1)} s`);
  t.diagnostic(`after: ${after.off.toFixed(1)} s beside the trail, lap ${after.time.toFixed(1)} s`);
  assert.ok(after.done && after.off < 3 && after.off <= before.off && after.time <= before.time);
});

test('without a thumb the reindeer follow the trail, with one they obey', (t) => {
  const free = lap(() => 0, true);
  t.diagnostic(`nobody steers: ${free.off.toFixed(1)} s beside the trail, before: ${lap(() => 0, false).off.toFixed(1)} s`);
  assert.ok(free.done);
  const game = new Race(valley, { solo: true, seed: 24 });
  for (let n = 0; n < 120 * 6; n++) game.step(DT, game.auto());
  const wish = { steer: -0.4, gas: 1, brake: 0, drift: false, boost: false };
  assert.equal(steady(game.player, game.racers[0].dist, wish), wish);
  game.player.h += 1.2;
  assert.equal(steady(game.player, game.racers[0].dist, { ...wish, steer: 0 }).steer, 0, 'who turns away may leave');
});

test('the thumb steers gently near the middle and fully outside', () => {
  assert.equal(wheel(0), 0);
  assert.ok(wheel(-15) > 0.1 && wheel(-15) < 0.5, 'left is positive');
  assert.equal(wheel(15), -wheel(-15));
  assert.equal(wheel(300), -1);
});

test('a thumb off the gas stops the sleigh and holds it on every slope', () => {
  const off = { ...REST, brake: 0.3 };
  for (let s = 0; s < valley.length; s += 20) {
    const at = valley.trail(s);
    const still = new Sleigh(valley).place(at.x, at.z, at.h);
    for (let n = 0; n < 360; n++) still.step(DT, off);
    assert.ok(Math.hypot(still.x - at.x, still.z - at.z) < 0.2, `rolls away at ${s}`);
  }
  const at = valley.trail(0);
  const quick = Object.assign(new Sleigh(valley).place(at.x, at.z, at.h), { vx: TOP * Math.sin(at.h), vz: TOP * Math.cos(at.h) });
  let t = 0;
  for (; t < 9 && quick.speed > 0.1; t += DT) quick.step(DT, off);
  assert.ok(t > 1.5 && t < 5, `stops in ${t.toFixed(1)} s`);
});

function drive(frame, steps = 9) {
  let level = 0;
  const log = { back: 0 };
  const pace = new Pace({ slower: () => (level < steps ? Boolean(++level) : false), back: () => { level = Math.max(0, level - 2); log.back++; } });
  for (let t = 0; t < 60;) { const dt = frame(level, t); pace.frame(dt); t += dt; }
  return { level, ...log };
}

test('the picture gets lighter only while that helps', () => {
  assert.deepEqual(drive(() => 1 / 60), { level: 0, back: 0 });
  assert.equal(drive((level) => 0.12 * 0.7 ** level).level, 5, 'also from 8 frames a second');
  assert.deepEqual(drive(() => 1 / 30), { level: 0, back: 1 }, 'a phone that holds 30 frames keeps its picture');
  assert.equal(drive((_, t) => (Math.floor(t * 60) % 120 === 0 ? 0.3 : 1 / 60)).level, 0, 'single hitches do not count');
});

test('the light models use at most two fifths of the triangles', () => {
  for (const name of ['reindeer', 'sleigh', 'driver']) {
    const { index, light } = JSON.parse(readFileSync(new URL(`../assets/${name}.json`, import.meta.url)));
    assert.ok(light.length > 1000 && light.length < index.length * 0.4, name);
  }
});
