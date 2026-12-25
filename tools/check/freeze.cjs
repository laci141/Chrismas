// The picture must not stand still in the middle of a race. Usage: node tools/check/freeze.cjs <folder> [auto|low]
// Counts the programs built for the graphics card while the player lets go of the gas, is hit, and the graphics get lighter.
const assert = require('node:assert/strict');
const { open } = require('./lib.cjs');

(async () => {
  const [out, quality = 'low'] = process.argv.slice(2);
  const g = await open({ size: '640x360', out, settings: { quality } });
  const { page } = g;
  await page.evaluate(() => {
    window.built = 0;
    const { linkProgram } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.linkProgram = function (...a) { built++; return linkProgram.apply(this, a); };
  });
  const found = await page.evaluate(() => {
    const { world, loop } = STARFALL;
    document.querySelector('[data-start=race]').click();
    loop.paused = true; // from the full picture on, however slow this computer is
    const { game } = STARFALL;
    while (game.time < 3) game.step(1 / 120, game.auto());
    loop.render(1, 0.016, 0.001);
    const start = world.quality;
    built = 0;
    const [me] = game.racers;
    game.racers.slice(1, 5).forEach((r, k) => {
      const s = me.dist - 6 - k * 4;
      const p = world.valley.trail(s, k % 2 ? 0.8 : -0.8);
      r.sleigh.place(p.x, p.z, p.h);
      Object.assign(r.sleigh, { vx: Math.sin(p.h) * 17, vz: Math.cos(p.h) * 17 });
      r.dist = s;
    });
    const rest = { steer: 0, gas: 0, brake: 0, drift: false, boost: false };
    const list = [];
    const draw = (name) => { const before = built; loop.render(1, 0.016, 0.001); if (built > before) list.push(`${name}: ${built - before}`); };
    for (let i = 0; i < 40; i++) { for (let k = 0; k < 6; k++) game.step(1 / 120, rest); draw('hit from behind'); }
    // Slow frames, every lighter picture helps a little: the game goes down as far as it can.
    let steps = 0;
    for (let i = 0; i < 120; i++) {
      const [before, was] = [built, `${world.quality} ${world.step}`];
      loop.render(1, 0.016, 0.6 - steps * 0.06);
      const now = `${world.quality} ${world.step}`;
      if (now !== was) steps++;
      if (built > before) list.push(`${was} to ${now}: ${built - before}`);
    }
    return { start, end: `${world.quality} ${world.step}`, list, steps };
  });
  console.log(`freeze ${quality}:`, JSON.stringify(found));
  assert.ok(found.steps >= 4, 'the picture got lighter');
  assert.deepEqual(found.list, [], 'programs built in the middle of a race');
  assert.deepEqual(await g.close(), []);
  console.log(`freeze ${quality}: passed, no errors`);
})().catch((e) => { console.error('freeze FAILED:', e.message); process.exit(1); });
