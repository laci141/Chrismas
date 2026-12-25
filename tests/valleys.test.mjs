import assert from 'node:assert/strict';
import test from 'node:test';
import { Avalanche, LONG, WARN } from '../src/sim/avalanche.js';
import { packLap, unpackLap } from '../src/sim/duel.js';
import { Hunt, STARS } from '../src/sim/hunt.js';
import { Network } from '../src/sim/network.js';
import { Race } from '../src/sim/race.js';
import { lane, RIVALS, strength } from '../src/sim/rivals.js';
import { REST, Sleigh, TOP } from '../src/sim/sleigh.js';
import { RIM, TRAIL_HALF, Valley, VALLEYS } from '../src/sim/valley.js';

const DT = 1 / 120;
const [star, lake] = VALLEYS.map((id) => new Valley(id));
const put = (r, s, side = 0, v = TOP) => {
  const p = r.sleigh.valley.trail(s, side);
  r.sleigh.place(p.x, p.z, p.h);
  Object.assign(r.sleigh, { vx: Math.sin(p.h) * v, vz: Math.cos(p.h) * v });
  r.dist = s;
};

test('the lake valley is whole: a free trail, side paths, ways to every star', () => {
  assert.ok(lake.length > 2200 && lake.length < 2600);
  for (let s = 0; s < lake.length; s += 4) for (const d of [-TRAIL_HALF, 0, TRAIL_HALF]) {
    const p = lake.trail(s, d);
    assert.ok(lake.free(p.x, p.z, 1) && Math.hypot(p.x, p.z) < RIM - 20, `${s} / ${d}`);
  }
  assert.ok(lake.paths.filter((p) => p.kind === 'side').length >= 12);
  const net = new Network(lake);
  const hunt = new Hunt(lake);
  assert.equal(hunt.stars.length, STARS);
  for (const s of hunt.stars) assert.ok(net.way({ x: 0, z: -35 }, [s]).length < 1100);
});

test('the lake is level and slippery, the gorge has high walls', () => {
  const { x, z, r, y } = lake.lake;
  for (let a = 0; a < 6; a += 0.5) assert.ok(Math.abs(lake.heightAt(x + Math.sin(a) * r * 0.8, z + Math.cos(a) * r * 0.8) - y) < 0.1);
  assert.ok(lake.icy(x, z) && !lake.icy(0, 0) && !star.icy(x, z));
  assert.ok(![...lake.trees, ...lake.rocks].some((t) => lake.icy(t.x, t.z)));
  const s = lake.length * 0.65;
  for (const side of [-1, 1]) { const p = lake.trail(s, 30 * side); assert.ok(lake.heightAt(p.x, p.z) - lake.heightAt(lake.trail(s).x, lake.trail(s).z) > 12); }
  const slide = (icy) => { const q = new Sleigh(star).place(0, 30, 0); q.valley = { heightAt: () => 0, slopeAt: () => [0, 0], offTrail: () => 0, around: () => {}, icy: () => icy }; q.vx = 6; q.vz = 12; for (let t = 0; t < 0.4; t += DT) q.step(DT, REST); return Math.abs(q.slip); };
  assert.ok(slide(true) > slide(false) * 3);
});

test('every mode ends in the lake valley', () => {
  const lap = new Race(lake, { solo: true });
  for (let t = 0; t < 200 && !lap.done; t += DT) lap.step(DT, lap.auto());
  assert.ok(lap.done && lap.avalanche === null);
  const race = new Race(lake, { level: 'relaxed' });
  for (let t = 0; t < 250 && !race.done; t += DT) race.step(DT, race.auto());
  assert.ok(race.done && race.racers[0].time !== null);
  const hunt = new Hunt(lake);
  for (let t = 0; t < 900 && !hunt.done; t += DT) hunt.step(DT, hunt.auto());
  assert.equal(hunt.home, STARS);
});

test('the avalanche warns first, catches the near side, spares the lane, and comes once', () => {
  for (const valley of [star, lake]) {
    const race = new Race(valley);
    const a = race.avalanche;
    const [me, other] = race.racers;
    const events = [];
    put(me, a.from - 60);
    put(other, a.from - 300);
    a.step(DT, race.racers, race.racers, events);
    assert.deepEqual(events.map((e) => e.type), ['slide']);
    put(me, a.from + LONG / 2, a.side * 3);
    put(other, a.from + LONG / 2, -a.side * 6);
    for (let t = 0; t < WARN - 0.1; t += DT) a.step(DT, race.racers, race.racers, events);
    assert.equal(events.length, 1, 'nobody is hit during the warning');
    for (let t = 0; t < 20; t += DT) a.step(DT, race.racers, race.racers, events);
    assert.deepEqual(events.slice(1).map((e) => [e.type, e.mine]), [['buried', true]]);
    assert.ok(me.sleigh.slow > 0 && !other.buried && !me.out);
    assert.equal(a.active, false);
    put(me, a.from - 60);
    a.step(DT, race.racers, race.racers, events);
    assert.equal(events.length, 2, 'once in a race');
  }
  assert.ok(new Avalanche(star).from > 0);
});

test('every rival has a habit that shows', () => {
  const race = new Race(star);
  const by = (habit) => race.racers.find((r) => r.habit === habit);
  assert.equal(new Set(race.racers.slice(1).map((r) => r.habit)).size, RIVALS.length);
  race.time = 2;
  assert.ok(strength(by('start'), race) > 0.1);
  race.time = 40;
  assert.ok(strength(by('start'), race) < 0);
  by('late').dist = 0;
  const early = strength(by('late'), race);
  by('late').dist = race.goal;
  assert.ok(strength(by('late'), race) > early + 0.05);
  race.racers.forEach((r, i) => put(r, 900 + i * 60));
  put(by('blocks'), 400);
  put(race.racers[0], 390, 4);
  assert.ok(Math.abs(lane(by('blocks'), race) - 4) < 0.5, 'gets in the way of who comes from behind');
  put(by('wind'), 372, -4);
  assert.ok(Math.abs(lane(by('wind'), race) - 4) < 0.5, 'follows who is in front');
  race.gifts.list.forEach((g) => { g.kind = 'turbo'; });
  const frost = by('throws');
  frost.dist = 380;
  const g = race.gifts.list[0];
  Object.assign(frost.sleigh, { x: g.x - Math.sin(frost.sleigh.h) * 2, z: g.z - Math.cos(frost.sleigh.h) * 2, y: g.y });
  race._presents(DT, race.racers.filter((r) => !r.out));
  assert.equal(race.balls.list.length, 1, 'throws whatever is inside');
});

test('a lap in a link remembers its valley', async () => {
  const trace = Array.from({ length: 161 }, (_, i) => [i, 0, i * 2, 0.5]);
  for (const valley of VALLEYS) assert.equal((await unpackLap(await packLap({ name: 'Anna', time: 20, trace, valley }))).valley, valley);
});
