import assert from 'node:assert/strict';
import test from 'node:test';
import { NetRace } from '../src/sim/netrace.js';
import { Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();

/** Several players in one process; every message arrives `delay` steps later. */
function field(names, { delay = 9 } = {}) {
  const ids = names.map((_, i) => i + 11);
  const mail = [];
  let now = 0;
  const games = names.map((_, seat) => new NetRace(valley, { people: names, seat, seed: 77, level: 'keen', host: seat === 0, send: (m) => mail.push({ at: now + delay, from: seat, m: JSON.parse(JSON.stringify(m.t === 's' ? { ...m, id: ids[seat] } : m)) }) }));
  const gone = new Set();
  const step = (drive = (g) => g.auto()) => {
    now++;
    games.forEach((g, i) => { if (!gone.has(i)) g.step(DT, g.done ? { steer: 0, gas: 0 } : drive(g, i)); });
    while (mail[0]?.at <= now) { const { from, m } = mail.shift(); games.forEach((g, i) => { if (i !== from && !gone.has(i)) g.hear(m, ids); }); }
  };
  return { games, step, gone };
}

test('all players see the same field on the grid', () => {
  const { games } = field(['Ann', 'Ben', 'Cleo']);
  const grid = (g) => [...g.racers].sort((a, b) => b.dist - a.dist).map((r) => `${r.seat}${r.name}`);
  assert.deepEqual(grid(games[0]), grid(games[1]));
  assert.deepEqual(grid(games[0]), grid(games[2]));
  assert.equal(games[1].racers[0].name, 'Ben');
  assert.equal(new Set(grid(games[0])).size, 8);
});

test('two people race to the end and agree on the result', () => {
  const { games, step } = field(['Ann', 'Ben']);
  let worst = 0;
  for (let i = 0; i < 420 / DT && !games.every((g) => g.racers.every((r) => r.out || r.time !== null)); i++) {
    step();
    if (i % 60 === 0 && games[0].time > 1 && !games[1].racers[0].out) {
      const [real, seen] = [games[1].player, games[0].bySeat(1).sleigh];
      worst = Math.max(worst, Math.hypot(real.x - seen.x, real.z - seen.z));
    }
  }
  const table = (g) => g.table.map((r) => r.seat);
  assert.deepEqual(table(games[0]), table(games[1]));
  assert.equal(games[0].racers.filter((r) => r.out).length, 5);
  assert.ok(games.every((g) => g.done && g.settled));
  assert.ok(worst < 14, `seen ${worst.toFixed(1)} m away from the real place`);
});

test('when the host leaves, the next one drives on and drops the last at the gates', () => {
  const { games, step, gone } = field(['Ann', 'Ben']);
  for (let i = 0; i < 15 / DT; i++) step();
  gone.add(0);
  games[1].setPeople(true, (seat) => seat === 1);
  for (let i = 0; i < 420 / DT && !games[1].racers.every((r) => r.out || r.time !== null); i++) step();
  assert.equal(games[1].racers.filter((r) => r.out).length, 5);
  assert.equal(games[1].racers.filter((r) => r.time !== null).length, 3);
});

test('broken messages are ignored', () => {
  const { games: [g] } = field(['Ann', 'Ben']);
  for (const m of [{ t: 's', id: 12, s: [1, 2] }, { t: 's', id: 12, s: Array(10).fill('x') }, { t: 's', id: 99, s: Array(10).fill(1) }, { t: 'out', seat: 44 }, { t: 'fin', seat: 0, time: 1 }]) g.hear(m, [11, 12]);
  g.step(DT, { steer: 0, gas: 0 });
  assert.equal(g.racers[0].time, null);
  assert.ok(g.racers.every((r) => Number.isFinite(r.sleigh.x)));
});
