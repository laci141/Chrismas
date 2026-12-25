// Slipstream, the last one before a gate, the rescue and a clean landing. Usage: node tools/check/thrill.cjs [out folder] [phone]
const assert = require('node:assert/strict');
const { open } = require('./lib.cjs');

(async () => {
  const phone = process.argv[3] === 'phone';
  const g = await open({ size: phone ? '740x340' : '1280x720', touch: phone, out: process.argv[2], settings: { quality: phone ? 'low' : 'high' } });
  const { page } = g;
  /** Lines the sleighs up `metres` from the first gate; `spots` are metres ahead and to the side, the player first. */
  const line = (metres, spots) => page.evaluate(([d, list]) => {
    const { game, world } = STARFALL;
    const s = world.valley.length / 6 - d;
    game.racers.forEach((r, i) => {
      const [ahead, side] = list[i] ?? [44 + i * 9, i % 2 ? 3 : -3];
      const p = world.valley.trail(s + ahead, side);
      r.sleigh.place(p.x, p.z, p.h);
      Object.assign(r.sleigh, { vx: Math.sin(p.h) * 17, vz: Math.cos(p.h) * 17 });
      Object.assign(r, { dist: s + ahead, lane: side });
    });
    Object.assign(game, { cut: 1, time: 9 });
    world.snap(game.player);
  }, [metres, spots]);
  const until = (what, test, arg) => page.waitForFunction(test, arg, { timeout: 20000 }).catch(async () => { throw new Error(`waited in vain: ${what}; ${JSON.stringify(await page.evaluate(() => ({ says: document.getElementById('toast').textContent, body: document.body.className, draft: STARFALL.game.player.draft, place: STARFALL.game.place, left: STARFALL.game.nextGate - STARFALL.game.racers[0].dist, cut: STARFALL.game.cut, done: STARFALL.game.done })))}`); });
  const says = (words) => until(words, (w) => document.getElementById('toast').textContent.startsWith(w), words);

  await page.click('[data-start=race]');
  await page.evaluate(() => { STARFALL.auto = true; });
  await line(230, [[0, 0], [9, 0]]);
  await page.evaluate(() => { STARFALL.game.player.tank = 0; }); // the test driver would boost, and boost hides the blue frame
  await until('streaks and blue frame', () => STARFALL.world.airflow.mesh.visible && document.getElementById('boost').classList.contains('wind'));
  await says('Slipstream!');
  await g.shot('thrill-wind');

  await line(75, [[0, -1], [9, 3]]);
  await says('You are last!Pass Holly before the gate');
  await until('the red edge', () => getComputedStyle(document.getElementById('edge')).opacity > 0.9);
  assert.match(await page.evaluate(() => getComputedStyle(document.getElementById('guide')).backgroundColor), /176, 26, 40/, 'the panel is red');
  await g.shot('thrill-last');
  await page.evaluate(() => {
    const { game: { racers: [me, r] }, world: { valley } } = STARFALL;
    const p = valley.trail(me.dist - 12, 3);
    r.sleigh.place(p.x, p.z, p.h);
    r.dist = me.dist - 12;
  });
  await g.run(4); // to the gate without drawing
  await says('Safe!Holly is out');
  await g.shot('thrill-safe');
  await until('the edge is gone', () => getComputedStyle(document.getElementById('edge')).opacity < 0.05);

  // Two sleighs reach the finish almost together: a picture from the side, with the line at the nose of the player.
  await page.evaluate(() => { STARFALL.start('race'); });
  await page.evaluate(() => {
    const { game, world } = STARFALL;
    game.racers.forEach((r, i) => { r.out = i > 2; const s = game.goal - [12, 9.5, 40][Math.min(i, 2)]; const p = world.valley.trail(s, [-2, 2.4, 4][Math.min(i, 2)]); r.sleigh.place(p.x, p.z, p.h); Object.assign(r.sleigh, { vx: Math.sin(p.h) * 17, vz: Math.cos(p.h) * 17 }); r.dist = s; });
    Object.assign(game, { cut: 6, time: 60 });
    world.snap(game.player);
  });
  await until('the photo of the finish', () => STARFALL.screen === 'done' && !document.getElementById('photo').hidden);
  const photo = await page.evaluate(() => { const [img, mark, , time] = document.getElementById('photo').children; return { wide: img.naturalWidth, line: parseFloat(mark.style.left), time: time.textContent, text: document.getElementById('result-text').textContent }; });
  console.log('photo:', JSON.stringify(photo));
  assert.ok(photo.wide === 640 && photo.line > 40 && photo.line < 97 && /^[+−]0\.[0-2]\d s$/.test(photo.time) && /Holly/.test(photo.text));
  assert.ok(await page.evaluate(() => document.getElementById('next').getBoundingClientRect().bottom <= innerHeight), 'the button is in sight without scrolling');
  await g.shot('thrill-photo');
  // "Race again": the result has to go, nothing may lie over the new race.
  await page.click('#next');
  await page.waitForFunction(() => STARFALL.screen === 'play');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('done')).display), 'none', 'the result stays over the next race');

  await page.evaluate(() => {
    STARFALL.start('ghost');
    const { game, world } = STARFALL;
    const s = world.valley.length * 0.2 - 30;
    const p = world.valley.trail(s);
    game.player.place(p.x, p.z, p.h);
    Object.assign(game.player, { vx: Math.sin(p.h) * 19, vz: Math.cos(p.h) * 19, tank: 0.1 });
    game.racers[0].dist = s;
    game.time = 5;
  });
  await says('Clean landing!');
  await g.shot('thrill-jump');
  return g.close();
})().then((faults) => { console.log(`thrill: ${faults.join('\n') || 'passed, no errors'}`); process.exit(faults.length ? 1 : 0); }).catch((e) => { console.error(`thrill FAILED: ${e.message}`); process.exit(1); });
