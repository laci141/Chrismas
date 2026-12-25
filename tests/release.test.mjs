import assert from 'node:assert/strict';
import test from 'node:test';
import { Race } from '../src/sim/race.js';
import { Sleigh } from '../src/sim/sleigh.js';
import { Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const REST = { steer: 0, gas: 0, brake: 0, drift: false, boost: false };
const GAS = { ...REST, gas: 1 };

for (const id of ['star', 'lake']) {
  test(`${id}: whoever lets go of the gas in the field and is hit can always drive on`, () => {
    const valley = new Valley(id);
    const stuck = [];
    let hits = 0;
    for (let seed = 1; seed <= 20; seed++) for (const stop of [4, 9, 16, 25]) {
      const race = new Race(valley, { level: ['relaxed', 'keen', 'fierce'][seed % 3], seed, slot: 0 });
      const drive = (steps, input) => {
        let top = 0;
        for (let i = 0; i < steps && !race.done; i++) {
          race.step(DT, input ?? race.auto());
          assert.ok(race.racers.every((r) => Number.isFinite(r.sleigh.x + r.sleigh.y + r.sleigh.z + r.sleigh.h + r.dist)), `numbers, seed ${seed}`);
          hits += race.events.splice(0).filter((e) => e.type === 'nudge').length;
          top = Math.max(top, race.player.speed);
        }
        return top;
      };
      while (race.time < stop && !race.done) drive(1);
      drive(600, REST);
      if (drive(360, GAS) < 5 && !race.done) stuck.push(`seed ${seed} at ${stop} s`);
    }
    assert.ok(hits > 20, `only ${hits} hits`);
    assert.deepEqual(stuck, []);
  });
}

test('with the nose against a tree, gas alone gets the sleigh free', () => {
  const valley = new Valley();
  const s = { x: 0, z: 0, r: 0.8 };
  let tried = 0;
  valley.around(...(() => { const p = valley.trail(300, 18); return [p.x, p.z]; })(), (q) => { if (!tried++) Object.assign(s, q); });
  assert.ok(tried, 'a tree beside the trail');
  const sleigh = new Sleigh(valley).place(s.x, s.z - s.r - 1.6, 0);
  let far = 0;
  for (let t = 0; t < 6; t += DT) { sleigh.step(DT, GAS); far = Math.max(far, Math.hypot(sleigh.x - s.x, sleigh.z - s.z)); }
  assert.ok(far > 8, `${far.toFixed(1)} m away`);
});
