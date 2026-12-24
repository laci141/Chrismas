// Pictures of the game. Usage: node tools/check/view.cjs <scene[@seconds],...> [width x height] [out folder] [touch] [high|low]
// Scenes: menu, eve, hunt, village, race, ghost.
const { open } = require('./lib.cjs');

const [scenes = 'menu', size, out, touch, quality = 'high'] = process.argv.slice(2);
(async () => {
  const g = await open({ size, out, touch: touch === 'touch', settings: { quality } });
  for (const scene of scenes.split(',')) {
    const [name, at = 0] = scene.split('@');
    await g.page.evaluate((n) => {
      STARFALL.auto = true;
      if (n === 'menu') STARFALL.toMenu();
      else if (n === 'village') { STARFALL.start('hunt'); STARFALL.home = 9; STARFALL.game.player.place(4, 30, Math.PI + 0.1); } else STARFALL.start(n);
    }, name);
    if (Number(at)) await g.run(Number(at));
    await g.page.waitForTimeout(1800);
    await g.shot(`${name}${at || ''}`);
  }
  console.log((await g.close()).join('\n') || 'no errors');
})();
