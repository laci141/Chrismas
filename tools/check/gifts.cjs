// Pictures of the presents: on the trail, bursting, and a snowball in the air. Usage: node tools/check/gifts.cjs [out folder]
const { open } = require('./lib.cjs');

(async () => {
  const g = await open({ size: '960x540', out: process.argv[2], settings: { quality: 'high' } });
  await g.page.evaluate(() => { STARFALL.auto = true; STARFALL.start('race'); STARFALL.world.shownHome = 12; const [, ...others] = STARFALL.game.racers; for (const r of others) r.sleigh.power = r.base0 = 0.7; });
  // Up to a few metres before the first presents.
  const until = (test) => g.page.evaluate((source) => {
    const { loop, game } = STARFALL;
    const { render, step } = loop;
    const done = new Function('game', `return ${source}`);
    loop.render = () => {};
    loop.step = (dt) => { if (!loop.paused) { step(dt); if (done(game)) loop.paused = true; } };
    for (let i = 0; i < 4000 && !loop.paused; i++) { loop.last = 0; loop.tick(100); }
    loop.step = step; loop.render = render; loop.last = null;
    return loop.paused;
  }, test);
  const shot = async (name, wait) => { await g.page.waitForTimeout(wait); await g.shot(name); await g.page.evaluate(() => { STARFALL.loop.paused = false; }); };
  console.log('before', await until('game.gifts.list[0].wait <= 0 && Math.hypot(game.player.x - game.gifts.list[1].x, game.player.z - game.gifts.list[1].z) < 22 && !game.done'));
  await shot('gift-row', 900);
  await g.page.evaluate(() => { const { game } = STARFALL; const [me, other] = [game.racers[0], game.order.find((r) => r.id !== 0)]; game.balls.throw(me, other); });
  console.log('throw', await until('game.balls.list.some((b) => b.t > b.time * 0.4)'));
  await shot('gift-ball', 500);
  // Burst right in front of the camera.
  await g.page.evaluate(() => { const { world, game, loop } = STARFALL; loop.paused = true; const p = game.player; world.burst({ x: p.x + Math.sin(p.h) * 9, y: p.y, z: p.z + Math.cos(p.h) * 9 }); });
  await shot('gift-burst', 350);
  console.log((await g.close()).join('\n') || 'no errors');
})();
