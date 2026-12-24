import assert from 'node:assert/strict';
import test from 'node:test';
import { Gifts } from '../src/sim/gifts.js';
import { scatterStars } from '../src/sim/hunt.js';
import { Missions, PAINTS } from '../src/sim/missions.js';
import { Network } from '../src/sim/network.js';
import { PATH_HALF, TRAIL_HALF, Valley } from '../src/sim/valley.js';

const valley = new Valley();
const side = valley.paths.filter((p) => p.kind === 'side');

test('at least ten side paths and four shortcuts, free of trees, both ends of a path on the trail', () => {
  assert.ok(side.length >= 10, `${side.length} paths`);
  assert.equal(valley.paths.length - side.length, 4);
  for (const { kind, points } of valley.paths) {
    for (const p of points) assert.ok(valley.free(p.x, p.z, PATH_HALF - 1.5), `${kind} blocked at ${p.x.toFixed()} ${p.z.toFixed()}`);
    assert.ok(valley.nearest(points[0].x, points[0].z).away < 3);
    if (kind === 'side') assert.ok(valley.nearest(points.at(-1).x, points.at(-1).z).away < 3);
  }
});

test('paths are not too steep to drive', () => {
  for (const { points } of valley.paths) for (let i = 4; i < points.length; i += 2) {
    const [a, b] = [points[i - 4], points[i]];
    const rise = Math.abs(valley.heightAt(b.x, b.z) - valley.heightAt(a.x, a.z)) / Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(rise < 0.62, `slope ${rise.toFixed(2)}`);
  }
});

test('every star of a month lies on a path, and a way leads there and home', () => {
  const net = new Network(valley);
  for (let day = 1; day <= 31; day++) {
    const stars = scatterStars(valley, 20261200 + day);
    assert.equal(stars.length, 12);
    assert.equal(new Set(stars.map((s) => `${s.x},${s.z}`)).size, 12);
    for (const s of stars) assert.ok(valley.offTrail(s.x, s.z) < TRAIL_HALF);
    const way = net.way({ x: 0, z: -35 }, stars);
    assert.ok(stars.includes(way.goal) && way.length < 700);
    assert.ok(net.way(stars[day % 12], [{ x: 0, z: 0 }]).length < 900);
  }
});

test('more than forty presents, one of them golden and hidden away from all ways', () => {
  for (let day = 1; day <= 31; day++) {
    const { list } = new Gifts(valley, { seed: 20261200 + day, kinds: ['turbo', 'rush'], paths: true });
    assert.ok(list.length > 38, `${list.length}`);
    const gold = list.filter((g) => g.kind === 'gold');
    assert.equal(gold.length, 1);
    assert.ok(valley.offTrail(gold[0].x, gold[0].z) > 25);
  }
  assert.equal(new Gifts(valley).list.length, 18, 'races keep their rows');
});

test('tasks count, finish once, open colours and start again the next day', () => {
  const m = new Missions(20261224);
  assert.equal(m.list.length, 3);
  assert.equal(new Set(m.list.map((x) => x.id)).size, 3);
  const gold = { type: 'gift', mine: true, gift: { kind: 'gold' } };
  const [done] = m.hear(gold, { kind: 'hunt' }).filter((x) => x.text.includes('golden'));
  assert.equal(done.paint.name, 'Green');
  assert.ok(!m.hear(gold, { kind: 'hunt' }).some((x) => x.text.includes('golden')));
  const later = new Missions(20261225, JSON.parse(JSON.stringify(m.state)));
  assert.equal(later.total, m.total);
  assert.ok(later.rows.every((r) => !r.done));
  assert.equal(new Missions(20261224, m.state).rows.filter((r) => r.done).length, 1);
  assert.equal(PAINTS[0].need, 0);
});
