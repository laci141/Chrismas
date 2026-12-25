import assert from 'node:assert/strict';
import test from 'node:test';
import { Race } from '../src/sim/race.js';
import { REST, Sleigh, TOP } from '../src/sim/sleigh.js';
import { Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();
const flat = { heightAt: () => 0, slopeAt: () => [0, 0], offTrail: () => 0, around: () => {} };
const GAS = { ...REST, gas: 1 };

/** Puts racers on the trail: `list` has metres from s and metres to the side. */
function line(s, list) {
  const race = new Race(valley);
  race.time = 5;
  race.racers.forEach((r, i) => {
    const [d, side] = list[i] ?? [-60 - i * 12, 0];
    const p = valley.trail(s + d, side);
    r.sleigh.place(p.x, p.z, p.h);
    Object.assign(r.sleigh, { vx: Math.sin(p.h) * TOP, vz: Math.cos(p.h) * TOP });
    r.dist = s + d;
  });
  return race;
}

test('the slipstream fills behind a sleigh, keeps the swing for a moment and then goes', () => {
  const race = line(200, [[0, 0], [10, 0]]);
  const me = race.racers[0];
  const live = race.racers;
  for (let t = 0; t < 1; t += DT) race._winds(DT, live);
  assert.equal(me.sleigh.draft, 1);
  assert.equal(me.lead.id, 1);
  assert.equal(race.events.filter((e) => e.type === 'wind').length, 1);
  const p = valley.trail(200, 5);
  Object.assign(me.sleigh, { x: p.x, z: p.z });
  for (let t = 0; t < 0.6; t += DT) race._winds(DT, live);
  assert.ok(me.sleigh.draft > 0.4 && me.lead === null, 'enough to pass');
  for (let t = 0; t < 1; t += DT) race._winds(DT, live);
  assert.equal(me.sleigh.draft, 0);
});

test('nobody gets wind from the side, from far away or alone', () => {
  for (const spot of [[10, 4], [30, 0], [2, 0], [-10, 0]]) {
    const race = line(200, [[0, 0], spot]);
    race._winds(0.5, race.racers);
    assert.equal(race.racers[0].sleigh.draft, 0, spot.join());
  }
  const alone = new Race(valley, { solo: true });
  for (let t = 0; t < 20; t += DT) { alone.step(DT, alone.auto()); assert.equal(alone.player.draft, 0); }
});

test('the slipstream is worth less than boost', () => {
  const top = (extra) => { const s = Object.assign(new Sleigh(valley).place(0, 30, 0), { valley: flat }, extra); for (let t = 0; t < 12; t += DT) { s.step(DT, GAS); s.x = s.z = 0; } return s.speed; };
  const [plain, wind] = [top({}), top({ draft: 1 })];
  assert.ok(wind > plain * 1.08 && wind < plain * 1.15, `${plain.toFixed(1)} -> ${wind.toFixed(1)}`);
});

test('a straight landing after a jump fills the tank, a crooked one or a hop does not', () => {
  const land = (h, high) => {
    const s = Object.assign(new Sleigh(valley).place(0, 30, 0), { valley: flat, h, vz: TOP, tank: 0.3, vy: high, air: 0.001, y: 0.05 });
    for (let t = 0; t < 2; t += DT) { s.step(DT, REST); if (s.clean) return s.tank; }
    return s.tank;
  };
  assert.ok(Math.abs(land(0, 5) - 0.5) < 0.01);
  assert.equal(land(0.5, 5), 0.3, 'crooked');
  assert.equal(land(0, 2), 0.3, 'a hop');
});

test('the last one before a gate is told whom to pass', () => {
  const gate = valley.length / 6;
  const others = [[8, 3], ...Array.from({ length: 6 }, (_, i) => [20 + i * 8, 0])];
  const race = line(gate - 50, [[0, 0], ...others]);
  race.cut = 1;
  assert.equal(race.chase.id, 1);
  assert.equal(line(gate - 200, [[0, 0], ...others]).chase, null, 'too early');
  const ahead = line(gate - 50, [[30, 0], ...others]);
  ahead.cut = 1;
  assert.equal(ahead.chase, null, 'not the last');
  assert.equal(new Race(valley, { solo: true }).chase, null);
});
