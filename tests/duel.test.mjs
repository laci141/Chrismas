import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanName, packLap, unpackLap } from '../src/sim/duel.js';
import { Race } from '../src/sim/race.js';
import { Valley } from '../src/sim/valley.js';

const game = new Race(new Valley(), { solo: true, seed: 24 });
for (let n = 0; n < 120 * 200 && !game.done; n++) game.step(1 / 120, game.auto());
const lap = { name: 'Zoë 🎅', time: game.time, trace: game.trace };

const same = (got) => {
  assert.equal(got.name, lap.name);
  assert.ok(Math.abs(got.time - lap.time) < 0.001);
  assert.equal(got.trace.length, lap.trace.length);
  got.trace.forEach((p, i) => p.forEach((v, k) => assert.ok(Math.abs(v - lap.trace[i][k]) < 0.051, `sample ${i}, value ${k}`)));
};

test('a lap survives the way through a link', async () => {
  assert.ok(game.done);
  const text = await packLap(lap);
  assert.match(text, /^z[\w-]+$/);
  assert.ok(text.length < 2000, `${text.length} characters`);
  same(await unpackLap(text));
});

test('a browser that cannot compress sends a longer link', async () => {
  const { CompressionStream } = globalThis;
  delete globalThis.CompressionStream;
  try { const text = await packLap(lap); assert.equal(text[0], 'r'); same(await unpackLap(text)); } finally { globalThis.CompressionStream = CompressionStream; }
});

test('damaged, foreign and oversized links are refused', async () => {
  const text = await packLap(lap);
  for (const bad of ['', 'z', 'r', 'hello', '%00', 'z!!', text.slice(0, -30), text.slice(0, 200), `${text}AAAA`.slice(1), `r${text.slice(1)}`, 'z'.repeat(20000)]) assert.equal(await unpackLap(bad), null, bad.slice(0, 20));
  // One changed letter anywhere never brings another lap.
  for (let i = 1; i < text.length - 1; i += 37) {
    const got = await unpackLap(text.slice(0, i) + (text[i] === 'A' ? 'B' : 'A') + text.slice(i + 1));
    if (got) same(got);
  }
  assert.equal(await packLap({ ...lap, time: 2000 }), null);
  assert.equal(await unpackLap(await packLap({ ...lap, trace: lap.trace.slice(0, 50) })), null, 'time and samples must agree');
});

test('names are one short line', () => {
  assert.equal(cleanName('  a\n\u202eb   c '), 'a b c');
  assert.equal(cleanName('x'.repeat(40)).length, 12);
  assert.equal(cleanName(' \u200b '), 'Player');
});
