import assert from 'node:assert/strict';
import test from 'node:test';
import { Gifts, RUSH, Snowballs, strike, targetOf, unwrap } from '../src/sim/gifts.js';
import { Race } from '../src/sim/race.js';
import { Sleigh } from '../src/sim/sleigh.js';
import { Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();

test('every row has one present of each kind, free on the trail and away from the jumps', () => {
  const { list } = new Gifts(valley, { seed: 3 });
  for (let i = 0; i < list.length; i += 3) assert.equal(new Set(list.slice(i, i + 3).map((g) => g.kind)).size, 3);
  for (const g of list) assert.ok(valley.free(g.x, g.z, 1));
});

test('a present is taken once and comes back', () => {
  const gifts = new Gifts(valley);
  const g = gifts.list[0];
  const sleigh = new Sleigh(valley).place(g.x - Math.sin(g.h) * 2, g.z - Math.cos(g.h) * 2, g.h);
  let n = 0;
  for (let t = 0; t < 7; t += DT) gifts.step(DT, [{ sleigh }], () => n++);
  assert.equal(n, 1);
  for (let t = 0; t < 2; t += DT) gifts.step(DT, [{ sleigh }], () => n++);
  assert.equal(n, 2);
});

test('red fills the tank, blue gives speed, a snowball slows and then leaves peace', () => {
  const s = new Sleigh(valley).place(0, 30, 0);
  unwrap('turbo', s);
  assert.equal(s.tank, 1);
  unwrap('rush', s);
  assert.equal(s.push, RUSH);
  assert.ok(strike(s));
  assert.equal(s.push, 0);
  assert.ok(!strike(s), 'not twice in a row');
  s.valley = { heightAt: () => 0, slopeAt: () => [0, 0], nearest: () => ({ away: 0 }), around: () => {} };
  s.vz = 27;
  for (let t = 0; t < 1; t += DT) { s.step(DT, { steer: 0, gas: 1 }); s.x = s.z = 0; }
  assert.ok(s.speed < 21, `still ${s.speed}`);
});

test('a snowball flies to the next one in front, never to the leader’s back or out of reach', () => {
  const race = new Race(valley);
  race.racers.forEach((r, i) => { r.dist = 100 - i * 20; });
  const { order } = race;
  assert.equal(targetOf(order[2], order), order[1]);
  assert.equal(targetOf(order[0], order), null);
  order[0].dist = 900;
  assert.equal(targetOf(order[1], order), null);
  const balls = new Snowballs();
  let hit = null;
  balls.throw(order[2], order[1]);
  for (let t = 0; t < 4; t += DT) balls.step(DT, (r) => { hit = r; });
  assert.equal(hit, order[1]);
});
