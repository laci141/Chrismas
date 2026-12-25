// Pictures of both valleys, the avalanche and the rivals. Usage: node tools/check/valleys.cjs [out folder] [width x height] [touch] [high|low] [bare]
// `bare` leaves out all panels, for the pictures on the buttons of the menu.
const { open } = require('./lib.cjs');

(async () => {
  const [out, size = '1280x720', touch, quality = 'high', bare] = process.argv.slice(2);
  const g = await open({ size, out, touch: touch === 'touch', settings: { quality } });
  const { page } = g;
  /** Lines the sleighs up at a share of the lap; `spots` are metres ahead and to the side, the player first. */
  const line = (share, spots) => page.evaluate(([part, list]) => {
    const { game, world, loop } = STARFALL;
    const s = part * world.valley.length;
    game.racers.forEach((r, i) => {
      const [ahead, side] = list[i] ?? [-70 - i * 9, 0];
      const p = world.valley.trail(s + ahead, side);
      r.sleigh.place(p.x, p.z, p.h);
      Object.assign(r.sleigh, { vx: Math.sin(p.h) * 17, vz: Math.cos(p.h) * 17 });
      Object.assign(r, { dist: s + ahead, lane: side });
    });
    Object.assign(game, { cut: Math.max(1, Math.ceil(part * 6)), time: 30 });
    world.snap(game.player);
    loop.paused = false;
  }, [share, spots]);
  const shot = async (name, wait = 500) => {
    await page.waitForTimeout(wait);
    await page.evaluate(() => { STARFALL.loop.paused = true; });
    await page.waitForTimeout(400);
    await g.shot(name);
  };
  for (const valley of ['star', 'lake']) {
    await page.evaluate((v) => { STARFALL.loop.paused = false; STARFALL.toMenu(); document.querySelector(`[data-valley=${v}]`).click(); }, valley);
    await page.waitForTimeout(900);
    if (!bare) await g.shot(`${valley}-menu`);
    await page.evaluate((b) => { STARFALL.auto = true; STARFALL.start('race'); if (b) document.getElementById('hud').style.display = 'none'; }, bare);
    const pack = [[0, 0], [12, -4], [20, 3.5], [33, -1], [48, 2]];
    await line(valley === 'star' ? 0.02 : 0.3, pack);
    await shot(`${valley}-view`);
    if (bare) continue;
    await line(valley === 'star' ? 0.55 : 0.655, pack);
    await shot(`${valley}-far`);
    const slide = await page.evaluate(() => STARFALL.world.valley.plan.slide.at);
    await line(slide - 0.02, [[0, -4], [16, -4.5], [28, -5]]);
    for (const [name, time] of [['falls', 4.1], ['lies', 6]]) {
      await page.evaluate((t) => { STARFALL.loop.paused = true; STARFALL.game.avalanche.time = t; }, time);
      await shot(`${valley}-${name}`, 300);
    }
  }
  console.log((await g.close()).join('\n') || 'no errors');
})().catch((e) => { console.error(`valleys FAILED: ${e.message}`); process.exit(1); });
