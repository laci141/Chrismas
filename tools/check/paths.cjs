// Pictures of a side path, both maps and the tasks. Usage: node tools/check/paths.cjs [out folder] [width x height] [touch]
const { open } = require('./lib.cjs');

(async () => {
  const [out, size = '1280x720', touch] = process.argv.slice(2);
  const g = await open({ size, out, touch: Boolean(touch), settings: { quality: touch ? 'low' : 'high' } });
  await g.shot('p-menu');
  await g.page.evaluate(() => {
    STARFALL.start('hunt');
    const { game, world } = STARFALL;
    const { points } = world.valley.paths.find((p) => p.kind === 'side' && p.points.length > 60);
    const [a, b] = [points[14], points[16]];
    game.player.place(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z));
    world.shownHome = 0;
    world.snap(game.player);
  });
  await g.page.waitForTimeout(2200);
  await g.shot('p-path');
  await g.page.evaluate(() => STARFALL.act('map'));
  await g.page.waitForTimeout(500);
  await g.shot('p-map');
  console.log((await g.close()).join('\n') || 'no errors');
})();
