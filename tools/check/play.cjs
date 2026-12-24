// Plays like a person. Usage: node tools/check/play.cjs <keys|touch|eve> [out folder]
//   keys  real keys: steer, drift, boost, reset, pause, menu     touch  thumbs on a phone
//   eve   Christmas Eve from the menu to the result of the race
const assert = require('node:assert/strict');
const { open } = require('./lib.cjs');

const [part = 'keys', out] = process.argv.slice(2);
const state = (page) => page.evaluate(() => { const p = STARFALL.game.player; return { x: p.x, z: p.z, h: p.h, speed: p.speed, tank: p.tank, drifting: p.drifting, screen: STARFALL.screen, kind: STARFALL.game.kind, home: STARFALL.game.home, done: STARFALL.game.done, load: p.load }; });

const parts = {
  async keys() {
    const g = await open({ size: '640x360', out });
    const { page } = g;
    await page.click('[data-start=hunt]');
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => STARFALL.game.player.speed > 8, null, { timeout: 20000 });
    const a = await state(page);
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyA');
    const b = await state(page);
    assert.ok(Math.sin(b.h - a.h) > 0.05, 'A turns left');
    await page.keyboard.down('Space');
    await page.keyboard.down('KeyD');
    await page.waitForFunction(() => STARFALL.game.player.drifting, null, { timeout: 8000 });
    await page.keyboard.up('Space');
    await page.keyboard.up('KeyD');
    await page.keyboard.press('KeyR');
    await page.waitForFunction(() => STARFALL.game.player.away < 2, null, { timeout: 8000 });
    const before = (await state(page)).tank;
    await page.keyboard.down('KeyE');
    await page.waitForTimeout(700);
    await page.keyboard.up('KeyE');
    assert.ok((await state(page)).tank < before, 'boost empties the tank');
    await page.keyboard.press('Escape');
    assert.equal((await state(page)).screen, 'pause');
    const still = await state(page);
    await page.waitForTimeout(400);
    assert.equal((await state(page)).x, still.x, 'nothing moves in the pause');
    await page.keyboard.press('Escape');
    assert.equal((await state(page)).screen, 'play');
    await page.keyboard.press('Escape');
    await page.click('#quit');
    assert.equal((await state(page)).screen, 'menu');
    for (const mode of ['race', 'ghost']) {
      await page.click(`[data-start=${mode}]`);
      await page.waitForTimeout(300);
      await page.keyboard.press('Escape');
      await page.click('#restart');
      assert.equal((await state(page)).kind, mode);
      await page.keyboard.press('Escape');
      await page.click('#quit');
    }
    // A ghost lap is saved and drives along the next time, also after a reload.
    await page.evaluate(() => { STARFALL.auto = true; STARFALL.start('ghost'); });
    await g.run(200);
    await page.waitForFunction(() => STARFALL.screen === 'done', null, { timeout: 9000 });
    await g.shot('ghost-result');
    await page.reload();
    await page.waitForFunction(() => STARFALL?.screen === 'menu', null, { timeout: 45000 });
    await page.click('[data-start=ghost]');
    assert.ok(await page.evaluate(() => STARFALL.game.ghostAt(5)?.length === 4), 'ghost is back');
    return g;
  },
  async touch() {
    const g = await open({ size: '390x844', touch: true, out });
    const { page } = g;
    await g.shot('phone-menu');
    await page.tap('[data-start=race]');
    await page.waitForFunction(() => STARFALL.game.player.speed > 6, null, { timeout: 30000 });
    const box = await page.locator('[data-hold=left]').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const a = await state(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + 30, y: box.y + 30 }] });
    await page.waitForTimeout(600);
    const b = await state(page);
    assert.ok(Math.sin(b.h - a.h) > 0.03, 'left thumb turns left');
    await g.shot('phone-race');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await page.locator('.pad .on').count(), 0);
    await page.tap('#pause');
    assert.equal((await state(page)).screen, 'pause');
    // Nothing may lie outside the screen or on top of something else.
    const clash = await page.evaluate(() => {
      const list = ['stats', 'guide', 'mapbox', 'pause', 'boost', ...[...document.querySelectorAll('.pad button')]].map((e) => (typeof e === 'string' ? document.getElementById(e) : e)).map((e) => ({ name: e.id || e.dataset.hold, r: e.getBoundingClientRect() }));
      const bad = list.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map((e) => `${e.name} outside`);
      list.forEach((a, i) => list.slice(i + 1).forEach((c) => { if (a.r.left < c.r.right - 1 && c.r.left < a.r.right - 1 && a.r.top < c.r.bottom - 1 && c.r.top < a.r.bottom - 1) bad.push(`${a.name} on ${c.name}`); }));
      return bad;
    });
    assert.deepEqual(clash, []);
    return g;
  },
  async eve() {
    const g = await open({ size: '960x540', out });
    const { page } = g;
    await page.evaluate(() => { STARFALL.auto = true; });
    await page.click('#play-eve');
    await g.run(200);
    const hunt = await state(page);
    assert.ok(hunt.done && hunt.home > 0, `stars home: ${hunt.home}`);
    await page.waitForFunction(() => STARFALL.screen === 'done', null, { timeout: 9000 });
    await g.shot('eve-stars');
    console.log('grid:', (await page.textContent('#result-rows')).trim());
    await page.click('#next');
    assert.equal((await state(page)).kind, 'race');
    await g.run(6);
    await page.waitForTimeout(900);
    await g.shot('eve-race');
    await g.run(300);
    await page.waitForFunction(() => STARFALL.screen === 'done', null, { timeout: 9000 });
    await g.shot('eve-result');
    console.log('result:', await page.textContent('#result-title'));
    return g;
  },
};
parts[part]().then((g) => g.close()).then((faults) => { console.log(`${part}: ${faults.join('\n') || 'passed, no errors'}`); process.exit(faults.length ? 1 : 0); }).catch((e) => { console.error(`${part} FAILED: ${e.message}`); process.exit(1); });
