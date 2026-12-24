import assert from 'node:assert/strict';
import test from 'node:test';
import { Hunt, STARS } from '../src/sim/hunt.js';
import { Valley } from '../src/sim/valley.js';

const DT = 1 / 120;
const valley = new Valley();
const run = (game, seconds, drive = (g) => g.auto()) => {
  const events = [];
  for (let t = 0; t < seconds && !game.done; t += DT) { game.step(DT, drive(game)); events.push(...game.events.splice(0)); }
  return events;
};

test('the hunt can be finished on ten different days', () => {
  for (let day = 20; day < 30; day++) {
    const hunt = new Hunt(valley, { seed: 20261200 + day });
    const events = run(hunt, 900);
    assert.ok(hunt.done, `day ${day}: only ${hunt.home} stars home`);
    assert.equal(events.filter((e) => e.type === 'deliver').reduce((n, e) => n + e.stars.length, 0), STARS);
    console.log(`day ${day}: bot ${hunt.time.toFixed(0)} s, gold ${hunt.medals.gold.toFixed(0)} silver ${hunt.medals.silver.toFixed(0)} bronze ${hunt.medals.bronze.toFixed(0)}`);
  }
});
