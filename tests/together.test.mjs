import assert from 'node:assert/strict';
import test from 'node:test';
import { Race } from '../src/sim/race.js';
import { Together } from '../src/sim/together.js';
import { Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();
const IDS = [11, 12, 13];

/** Friends in one process; every message goes through text and arrives a little later, in the same order for all. */
function party(count, delay = 9) {
  const names = ['Ann', 'Ben', 'Cleo'].slice(0, count);
  const mail = [];
  let now = 0;
  const games = names.map((_, seat) => new Together(valley, { people: names, seat, seed: 77, send: (m) => mail.push({ at: now + delay, from: seat, text: JSON.stringify({ ...m, id: IDS[seat] }) }) }));
  const step = (drive = (g) => g.auto()) => {
    now++;
    games.forEach((g) => g.step(DT, g.done ? { steer: 0, gas: 0 } : drive(g)));
    while (mail[0]?.at <= now) { const { from, text } = mail.shift(); games.forEach((g, i) => { if (i !== from) g.hear(JSON.parse(text), IDS); }); }
  };
  return { games, step };
}
const REST = { steer: 0, gas: 0 };
const sky = (g) => g.stars.map((s) => `${s.id}${s.state}${s.by?.seat ?? ''}${s.x.toFixed(1)}`).join();

test('three friends see one sky, gather more than one alone, and agree at the end', () => {
  const trio = party(3);
  assert.equal(sky(trio.games[0]), sky(trio.games[1]));
  while (!trio.games.every((g) => g.done)) trio.step();
  for (let i = 0; i < 60; i++) trio.step();
  const lists = trio.games.map((g) => g.table.map((r) => `${r.name}${r.count}`).join());
  assert.equal(lists[0], lists[1]);
  assert.equal(lists[0], lists[2]);
  assert.equal(sky(trio.games[0]), sky(trio.games[2]));
  const { games: [alone], step } = party(1);
  while (!alone.done) step();
  console.log(`alone ${alone.total}, three together ${trio.games[0].total} stars, skies filled ${trio.games[0].wave}`);
  assert.ok(alone.total >= 6 && trio.games[0].total >= 12 && trio.games[0].total > alone.total && trio.games[0].wave >= 1);
});

test('two at the same star at the same moment: one of them has it, for both', () => {
  const { games, step } = party(2);
  const [s] = games[0].stars;
  for (const g of games) g.player.place(s.x, s.z, 0);
  step(() => REST);
  assert.ok(games.every((g) => g.carried.length === 1), 'both think so at first');
  for (let i = 0; i < 30; i++) step(() => REST);
  assert.deepEqual(games.map((g) => g.stars[0].by.seat), [0, 0]);
  assert.deepEqual(games.map((g) => g.carried.length), [1, 0]);
});

test('the stars of a friend who leaves fall again', () => {
  const { games: [ann, ben], step } = party(2);
  ben.player.place(ben.stars[3].x, ben.stars[3].z, 0);
  for (let i = 0; i < 30; i++) step(() => REST);
  assert.equal(ann.stars[3].state, 'carried');
  ann.setPeople(true, (seat) => seat === 0);
  assert.equal(ann.stars[3].state, 'fallen');
  assert.equal(ann.stars[3].x, ann.stars[3].fell.x);
  assert.equal(ann.events.at(-1).type, 'left');
});

test('messages that make no sense change nothing', () => {
  const { games: [g] } = party(2);
  const before = sky(g);
  for (const m of [{ t: 's', id: 12, s: [1, 2] }, { t: 'star', id: 99, what: 'pick', wave: 0, ids: [1] }, { t: 'star', id: 12, what: 'pick', wave: 5, ids: [1] }, { t: 'star', id: 12, what: 'home', wave: 0, ids: [] }, { t: 'star', id: 12, what: 'lose', wave: 0, ids: [2] }]) g.hear(m, IDS);
  assert.equal(sky(g), before);
  assert.equal(g.total, 0);
});

test('a finish says who was closest, and by how much', () => {
  const race = new Race(valley);
  race.time = 100;
  race.racers.forEach((r, i) => { r.out = i > 2; const s = race.goal - [0.3, 2, 30][Math.min(i, 2)]; const p = valley.trail(s, i * 3); r.sleigh.place(p.x, p.z, p.h); Object.assign(r.sleigh, { vx: Math.sin(p.h) * 16, vz: Math.cos(p.h) * 16 }); r.dist = s; });
  race.cut = 6;
  for (let t = 0; t < 1 && !race.done; t += DT) race.step(DT, race.auto());
  const { close } = race.events.find((e) => e.type === 'finish');
  assert.equal(close.id, 1);
  assert.ok(close.gap > 0.05 && close.gap < 0.2, `${close.gap}`);
});
