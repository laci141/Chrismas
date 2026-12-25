import assert from 'node:assert/strict';
import test from 'node:test';
import { Hunt, scatterStars, STARS } from '../src/sim/hunt.js';
import { headStart, Race } from '../src/sim/race.js';
import { Sleigh, TOP } from '../src/sim/sleigh.js';
import { RIM, TRAIL_HALF, Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();
const run = (game, seconds, drive = (g) => g.auto()) => {
  const events = [];
  for (let t = 0; t < seconds && !game.done; t += DT) { game.step(DT, drive(game)); events.push(...game.events.splice(0)); }
  return events;
};

test('the trail is a closed loop without trees or houses on it', () => {
  assert.ok(valley.length > 1500 && valley.length < 2400, `length ${valley.length}`);
  for (let s = 0; s < valley.length; s += 4) for (const d of [-TRAIL_HALF, 0, TRAIL_HALF]) {
    const p = valley.trail(s, d);
    assert.ok(valley.free(p.x, p.z, 1), `something stands at ${s.toFixed(0)} / ${d}`);
  }
});

test('every star of a whole month lies free and inside the valley', () => {
  for (let day = 1; day <= 31; day++) {
    const stars = scatterStars(valley, 20261200 + day);
    assert.equal(stars.length, STARS);
    for (const s of stars) {
      assert.ok(Math.hypot(s.x, s.z) < RIM - 20);
      assert.ok(valley.free(s.x, s.z, 2), `day ${day} star ${s.id}`);
    }
  }
});

test('the same day gives the same stars, another day others', () => {
  assert.deepEqual(scatterStars(valley, 20261224), scatterStars(valley, 20261224));
  assert.notDeepEqual(scatterStars(valley, 20261224), scatterStars(valley, 20261225));
});

test('a sleigh reaches its top speed and boost adds to it', () => {
  const s = new Sleigh(valley).place(0, 30, 0);
  const flat = { ...s.valley, heightAt: () => 0, slopeAt: () => [0, 0], offTrail: () => 0, around: () => {} };
  s.valley = flat;
  let top = 0;
  for (let t = 0; t < 12; t += DT) { s.step(DT, { steer: 0, gas: 1 }); s.x = s.z = 0; top = Math.max(top, s.speed); }
  assert.ok(top > TOP * 0.95 && top < TOP * 1.02, `top ${top}`);
  s.tank = 1;
  for (let t = 0; t < 2; t += DT) { s.step(DT, { steer: 0, gas: 1, boost: true }); s.x = s.z = 0; }
  assert.ok(s.speed > TOP * 1.2, `boost ${s.speed}`);
});

test('holding a drift gives a push when it is released', () => {
  const s = new Sleigh(valley).place(0, 30, 0);
  s.valley = { heightAt: () => 0, slopeAt: () => [0, 0], offTrail: () => 0, around: () => {} };
  s.vz = 20;
  for (let t = 0; t < 1.6; t += DT) { s.step(DT, { steer: 1, gas: 1, drift: true }); s.x = s.z = 0; }
  assert.ok(Math.abs(s.slip) > 2, `slides ${s.slip}`);
  s.step(DT, { steer: 0, gas: 1, drift: false });
  assert.equal(s.released, 2);
});

test('a crash throws one star off, and it can be picked up again', () => {
  const hunt = new Hunt(valley, { seed: 5 });
  hunt.stars[0].state = 'carried';
  hunt.stars[1].state = 'carried';
  const tree = valley.trees.find((t) => Math.hypot(...valley.slopeAt(t.x, t.z)) < 0.2 && valley.free(t.x - 14, t.z, 6));
  hunt.player.place(tree.x - 9, tree.z, Math.PI / 2);
  hunt.player.vx = 24;
  for (let t = 0; t < 0.6; t += DT) hunt.step(DT, { steer: 0, gas: 1 });
  assert.equal(hunt.events.filter((e) => e.type === 'spill').length, 1);
  assert.equal(hunt.carried.length, 1);
});

test('stars brought home give a better place on the grid and more boost', () => {
  assert.deepEqual(headStart(0), { slot: 7, tank: 0.2 });
  assert.equal(headStart(10).slot, 0);
  assert.ok(headStart(12).tank === 1 && headStart(5).tank > headStart(4).tank);
  for (let home = 0; home <= 12; home++) {
    const race = new Race(valley, headStart(home));
    const grid = [...race.racers].sort((a, b) => b.dist - a.dist);
    assert.equal(grid.findIndex((r) => r.id === 0), headStart(home).slot);
    assert.equal(new Set(grid.map((r) => r.dist)).size, 8, 'nobody shares a place');
  }
});

test('Christmas Eve ends the hunt after its time', () => {
  const hunt = new Hunt(valley, { seed: 9, limit: 5 });
  const events = run(hunt, 60);
  assert.ok(hunt.done && hunt.time < 5.1);
  assert.equal(events.at(-1).medal, null);
});

test('a player who stands still is the first one out', () => {
  const race = new Race(valley);
  const events = run(race, 120, () => ({ steer: 0, gas: 0 }));
  assert.equal(events.find((e) => e.type === 'finish').place, 8);
});

test('cutting across the valley does not count as distance', () => {
  const race = new Race(valley, { solo: true });
  run(race, 4);
  const before = race.racers[0].dist;
  const far = valley.trail(valley.length / 2);
  race.player.place(far.x, far.z, far.h);
  race.step(DT, { steer: 0, gas: 0 });
  assert.ok(race.racers[0].dist - before < 45);
});

test('no boulder hangs in the air', () => {
  for (const r of valley.rocks) for (let k = 0; k < 8; k++) {
    const edge = valley.heightAt(r.x + Math.sin(k * 0.785) * r.size * 0.75, r.z + Math.cos(k * 0.785) * r.size * 0.75);
    assert.ok(r.y <= edge + 0.01);
  }
});
