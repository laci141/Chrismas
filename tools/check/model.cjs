// Looks at the sleigh from all sides. Usage: node tools/check/model.cjs [out folder] [gait 0..6.28]
const { open } = require('./lib.cjs');

(async () => {
  const g = await open({ size: '900x600', out: process.argv[2], settings: { quality: 'high' } });
  await g.page.evaluate((gait) => {
    STARFALL.start('hunt');
    const { world, game, loop } = STARFALL;
    loop.paused = true;
    document.getElementById('hud').style.display = 'none';
    const p = game.player.place(20, 12, 0);
    Object.assign(p, { speed0: 1, gait: gait * 1.6 });
    const draw = world.camera.lookAt.bind(world.camera);
    world.camera.lookAt = () => { const [d, a, y, z] = STARFALL.view; world.camera.position.set(p.x + Math.sin(a) * d, y, p.z + z + Math.cos(a) * d); draw(p.x, 1, p.z + z); };
    Object.defineProperty(p, 'speed', { get: () => 12 });
    STARFALL.view = [6, 1.57, 1.6, 1.7];
  }, Number(process.argv[3] ?? 1));
  for (const [name, view] of Object.entries({ side: [5.6, 1.57, 1.5, 1.8], back: [5, 3.5, 2.4, 0], front: [5, 0.5, 1.9, 2.6], top: [2.2, 2.6, 5, 0.6], deer: [2.6, 1.0, 1.5, 3.8] })) {
    await g.page.evaluate((v) => { STARFALL.view = v; }, view);
    await g.page.waitForTimeout(900);
    await g.shot(`model-${name}`);
  }
  console.log((await g.close()).join('\n') || 'no errors');
})();
