import assert from 'node:assert/strict';
import test from 'node:test';
import { Race } from '../src/sim/race.js';
import { Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();
const run = (game, seconds, drive = (g) => g.auto()) => {
  const events = [];
  for (let t = 0; t < seconds && !game.done; t += DT) { game.step(DT, drive(game)); events.push(...game.events.splice(0)); }
  return events;
};

test('the knockout drops five sleighs and three reach the finish', () => {
  for (const level of ['relaxed', 'keen', 'fierce']) {
    const race = new Race(valley, { level });
    const events = run(race, 400);
    const out = events.filter((e) => e.type === 'out');
    const end = events.find((e) => e.type === 'finish');
    assert.ok(race.done, `${level} never ended`);
    if (end.reached) { assert.equal(out.length, 5); assert.ok(end.place <= 3); } else assert.equal(out.at(-1).id, 0);
    console.log(`${level}: bot place ${end.place} after ${end.time.toFixed(1)} s, resets ${events.filter((e) => e.type === 'reset').length}`);
  }
});

test('a race is one lap with five gates, and the player starts in the middle', () => {
  const race = new Race(valley);
  assert.equal(race.goal, valley.length);
  assert.equal(race.gates, 5);
  assert.equal(race.place, 5);
  const gates = [];
  for (let k = 1; k <= 5; k++) { race.cut = k; gates.push(race.nextGate); }
  gates.forEach((g, i) => assert.ok(Math.abs(g - ((i + 1) * valley.length) / 6) < 0.01));
  race.cut = 6;
  assert.equal(race.nextGate, race.goal);
  const back = new Race(valley, { slot: 7 });
  assert.equal(back.place, 8, 'Christmas Eve without stars still starts from the back');
});

test('the ghost repeats the recorded lap', () => {
  const first = new Race(valley, { solo: true });
  run(first, 200);
  assert.ok(first.done);
  const again = new Race(valley, { solo: true, ghost: { time: first.time, trace: first.trace } });
  run(again, 20);
  const g = again.ghostAt();
  assert.ok(Math.hypot(g[0] - again.player.x, g[2] - again.player.z) < 1, 'same input, same drive');
});
