// The test plan of docs/TESZTJELENTES.md, point by point. Usage: node tools/check/plan.cjs <pc|phone|sizes|loading> [out folder]
//   pc       keyboard, pause, map, full screen, window sizes     phone   thumbs, two at a time, lost touches
//   sizes    menu, room, pause and panels on ten screens         loading files that do not arrive, no WebGL
// Rooms are tested by online.cjs, Firefox and WebKit by engines.py.
const assert = require('node:assert/strict');
const { open } = require('./lib.cjs');

const [part = 'pc', out] = process.argv.slice(2);
const failed = [];
let count = 0;
const point = async (id, test) => {
  count++;
  try { await test(); console.log(`ok    ${id}`); } catch (e) { failed.push(id); console.log(`FAIL  ${id}: ${e.message.split('\n').slice(0, 6).join(' ')}`); }
};
const clashes = (page) => page.evaluate(() => {
  const list = [...document.querySelectorAll('#stats, #guide, #mapbox, #pause, #boost, #fps, #team, .pad button')].filter((e) => e.getClientRects().length).map((e) => ({ name: e.id || e.dataset.hold, r: e.getBoundingClientRect() }));
  const bad = list.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map((e) => `${e.name} outside`);
  list.forEach((a, i) => list.slice(i + 1).forEach((c) => { if (a.r.left < c.r.right - 1 && c.r.left < a.r.right - 1 && a.r.top < c.r.bottom - 1 && c.r.top < a.r.bottom - 1) bad.push(`${a.name} on ${c.name}`); }));
  return bad;
});
/** Buttons and fields of a screen that cannot be reached, not even by scrolling. */
const lost = (page, at) => page.evaluate((s) => [...document.querySelectorAll(`${s} button, ${s} input`)].filter((b) => {
  if (!b.getClientRects().length) return false;
  b.scrollIntoView({ block: 'nearest' });
  const r = b.getBoundingClientRect();
  return r.top < -0.5 || r.bottom > innerHeight + 0.5 || !b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2));
}).map((b) => b.textContent || b.id), at);
const state = (page) => page.evaluate(() => { const { game, screen, loop } = STARFALL; const p = game.player; return { h: p.h, speed: p.speed, time: game.time, screen, paused: loop.paused }; });
const until = (page, test, timeout = 20000) => page.waitForFunction(test, null, { timeout });

const parts = {
  async pc() {
    const g = await open({ size: '1366x768', out, settings: { fps: true } });
    const { page } = g;
    const { keyboard } = page;
    await point('PC-01 the menu comes after loading', async () => {
      assert.equal(await page.locator('#loading').isVisible(), false);
      assert.deepEqual(await lost(page, '#menu'), []);
    });
    await page.click('[data-start=hunt]');
    for (const [gas, side, sign] of [['KeyW', 'KeyA', 1], ['ArrowUp', 'ArrowRight', -1]]) await point(`PC-02, PC-03 ${gas} drives, ${side} steers`, async () => {
      await keyboard.down(gas);
      await until(page, () => STARFALL.game.player.speed > 5);
      const { h } = await state(page);
      await keyboard.down(side);
      await page.waitForTimeout(800);
      const turn = Math.sin((await state(page)).h - h) * sign;
      await keyboard.up(side);
      await keyboard.up(gas);
      assert.ok(turn > 0.03, `turned ${turn.toFixed(2)}`);
    });
    await point('PC-04 Space drifts and pushes', async () => {
      await keyboard.down('KeyW');
      await until(page, () => STARFALL.game.player.speed > 9);
      await keyboard.down('Space');
      await keyboard.down('KeyA');
      await until(page, () => STARFALL.game.player.charge > 0.9);
      await keyboard.up('Space');
      await until(page, () => STARFALL.game.player.push > 0);
      await keyboard.up('KeyA');
    });
    await point('PC-05 E boosts until the tank is empty', async () => {
      await page.evaluate(() => { STARFALL.game.player.tank = 0.4; });
      await keyboard.down('KeyE');
      await until(page, () => STARFALL.game.player.boosting);
      await until(page, () => document.body.classList.contains('empty') && !STARFALL.game.player.boosting);
      await keyboard.up('KeyE');
      await keyboard.up('KeyW');
    });
    await point('PC-06 R brings a lost sleigh back', async () => {
      await page.evaluate(() => STARFALL.game.player.place(120, 40, 1));
      await keyboard.press('KeyR');
      await until(page, () => STARFALL.game.player.away < 3);
    });
    await point('PC-07 N opens and closes the map', async () => {
      await keyboard.press('KeyN');
      assert.ok(await page.locator('#bigbox').isVisible());
      await keyboard.press('KeyN');
      assert.equal(await page.locator('#bigbox').isVisible(), false);
      assert.equal((await state(page)).paused, false);
    });
    await point('PC-08 Esc stops the time, Continue goes on', async () => {
      await keyboard.press('Escape');
      const a = await state(page);
      await page.waitForTimeout(500);
      assert.equal((await state(page)).time, a.time);
      await page.click('#resume');
      await page.waitForTimeout(500);
      assert.ok((await state(page)).time > a.time);
    });
    await point('PC-09 Start again begins from zero', async () => {
      await keyboard.press('Escape');
      await page.click('#restart');
      const s = await state(page);
      assert.ok(s.time < 1 && s.speed < 1 && s.screen === 'play');
    });
    for (const [width, height] of [[1920, 1080], [1024, 768], [900, 600], [700, 900], [500, 600]]) await point(`PC-11 window ${width} x ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(400);
      assert.deepEqual(await clashes(page), []);
      assert.ok(await page.evaluate(() => { const c = document.getElementById('view'); return Math.abs(STARFALL.world.camera.aspect - c.clientWidth / c.clientHeight) < 0.02; }), 'stretched picture');
      await page.evaluate(() => STARFALL.toMenu());
      assert.deepEqual(await lost(page, '#menu'), []);
      const covered = await page.evaluate(() => { const [a, b] = ['.keys', '#tonight'].map((s) => document.querySelector(s).getBoundingClientRect()); return a.width && b.width && a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top; });
      assert.ok(!covered, 'the tasks cover the keys');
      await page.evaluate(() => STARFALL.start('hunt'));
    });
    await page.setViewportSize({ width: 1366, height: 768 });
    await point('PC-12 another window: keys are let go, a hidden page pauses', async () => {
      await page.evaluate(() => STARFALL.start('hunt')); // also when a point before this one failed
      await keyboard.down('KeyW');
      await until(page, () => STARFALL.game.player.speed > 5);
      await page.evaluate(() => dispatchEvent(new Event('blur')));
      await page.waitForTimeout(300);
      const { speed } = await state(page);
      await page.waitForTimeout(700);
      assert.ok((await state(page)).speed < speed);
      await keyboard.up('KeyW');
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      assert.equal((await state(page)).screen, 'pause');
      await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
      await page.click('#resume');
    });
    await point('PC-13 typing a name moves and switches nothing', async () => {
      await keyboard.press('Escape');
      await page.click('#quit');
      await page.click('#play-friends');
      await page.click('#player-name');
      await keyboard.type('wasd nmfrp e');
      assert.equal(await page.inputValue('#player-name'), 'wasd nmfrp e');
      assert.deepEqual(await page.evaluate(() => [STARFALL.screen, document.fullscreenElement, JSON.parse(localStorage.getItem('starfall-sleigh:settings')).muted]), ['room', null, true]);
    });
    await point('PC-14 without a server the room says why', async () => {
      await until(page, () => document.getElementById('room-note').textContent.startsWith('Online rooms only work'));
      await page.click('#room-leave');
    });
    await point('PC-10 full screen and back', async () => {
      await page.click('#set-full');
      await until(page, () => document.fullscreenElement);
      await page.click('#set-full');
      await until(page, () => !document.fullscreenElement);
    });
    // Only the question for rooms may fail here, as this server has none.
    return (await g.close()).filter((f) => !f.includes('404'));
  },

  async sizes() {
    const g = await open({ size: '360x800', touch: true, out, settings: { fps: true } });
    const { page } = g;
    for (const [width, height] of [[320, 568], [320, 480], [360, 640], [360, 800], [390, 844], [412, 915], [667, 320], [800, 300], [844, 390], [768, 1024]]) await point(`MOB-01, MOB-02, MOB-11 ${width} x ${height}`, async () => {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => STARFALL.toMenu());
      await page.waitForTimeout(200);
      assert.deepEqual(await lost(page, '#menu'), [], 'menu');
      await page.evaluate(() => document.getElementById('play-friends').click());
      assert.deepEqual(await lost(page, '#room'), [], 'room');
      await page.evaluate(() => { document.getElementById('room-leave').click(); STARFALL.start('hunt'); STARFALL.game.stars.slice(0, 4).forEach((s) => { s.state = 'carried'; }); });
      await page.waitForTimeout(500);
      assert.deepEqual(await clashes(page), [], 'star hunt');
      if (width < 365) await g.shot(`plan-hunt-${width}-${height}`);
      // Eight friends with long names gather stars together.
      await page.evaluate(async () => {
        const { Together } = await import('./src/sim/together.js');
        const { game, world, loop } = STARFALL;
        const team = new Together(world.valley, { people: Array.from({ length: 8 }, (_, i) => `Mammamwmmm${i}`), seat: 0, seed: 5, send() {} });
        loop.paused = true;
        for (const k of Object.keys(game)) delete game[k];
        Object.setPrototypeOf(game, Object.getPrototypeOf(team));
        Object.assign(game, { racers: team.racers, stars: team.stars, team: true, online: true, kind: 'hunt', player: team.player, sleighs: team.sleighs, total: 123, limit: 180, time: 60, valley: world.valley });
      });
      await page.waitForTimeout(400);
      assert.deepEqual(await clashes(page), [], 'eight together');
      if (width === 740 || height === 640 || width === 800) await g.shot(`plan-team-${width}-${height}`);
      await page.evaluate(() => { STARFALL.start('ghost'); STARFALL.game.ghost = { name: 'Mammamwmmmwm', time: 125.123, trace: [[0, 0, 0, 0], [1, 0, 0, 0]] }; });
      await page.waitForTimeout(500);
      assert.deepEqual(await clashes(page), [], 'duel with a long name');
      await page.evaluate(() => STARFALL.act('pause'));
      assert.deepEqual(await lost(page, '#paused'), [], 'pause');
    });
    await point('MOB-09 the keyboard leaves room for the name', async () => {
      await page.evaluate(() => { STARFALL.toMenu(); document.getElementById('play-friends').click(); });
      await page.setViewportSize({ width: 390, height: 420 }); // what is left above the keyboard
      await page.waitForTimeout(200);
      assert.deepEqual(await lost(page, '#room'), []);
    });
    return (await g.close()).filter((f) => !f.includes('404'));
  },

  async phone() {
    const g = await open({ size: '390x844', touch: true, out });
    const { page } = g;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    await page.evaluate(() => {
      window.finger = {};
      addEventListener('pointerdown', (e) => { finger[e.target.dataset?.hold] = e.pointerId; }, true);
      window.lift = (name) => dispatchEvent(new PointerEvent('pointerup', { pointerId: finger[name], pointerType: 'touch' }));
      STARFALL.start('race');
    });
    await until(page, () => STARFALL.game.time > 0.2, 40000);
    const at = {};
    for (const n of ['gas', 'brake', 'drift', 'boost']) { const r = await page.locator(`[data-hold=${n}]`).boundingBox(); at[n] = [r.x + r.width / 2, r.y + r.height / 2]; }
    await point('MOB-03 Gas drives as long as it is held', async () => {
      await touch('touchStart', at.gas);
      await until(page, () => STARFALL.game.player.speed > 8);
    });
    await point('MOB-05, MOB-07 Drift joins Gas and leaves it alone', async () => {
      await touch('touchStart', at.gas, at.drift);
      await until(page, () => STARFALL.game.player.drifting);
      await page.evaluate(() => lift('drift'));
      await until(page, () => !STARFALL.game.player.drifting);
      await page.waitForTimeout(500);
      assert.ok((await state(page)).speed > 7, 'Gas is still held');
      await touch('touchEnd');
    });
    await point('MOB-06, MOB-07 Boost joins Gas and does not stick', async () => {
      await page.evaluate(() => { STARFALL.game.player.tank = 1; });
      await touch('touchStart', at.gas);
      await touch('touchStart', at.gas, at.boost);
      await until(page, () => STARFALL.game.player.boosting);
      await page.evaluate(() => lift('boost'));
      await until(page, () => !STARFALL.game.player.boosting);
      await touch('touchEnd');
      await until(page, () => !document.querySelector('.pad .on'));
    });
    await point('MOB-04 Brake stops, and lets go', async () => {
      await touch('touchStart', at.brake);
      await until(page, () => STARFALL.game.player.speed < -1);
      await touch('touchEnd');
      await until(page, () => Math.abs(STARFALL.game.player.speed) < 0.1);
    });
    await point('MOB-08 a swipe does not move the page', async () => {
      await touch('touchStart', [200, 300]);
      for (let y = 300; y > 80; y -= 20) await touch('touchMove', [200, y]);
      await touch('touchEnd');
      assert.deepEqual(await page.evaluate(() => [scrollY, visualViewport.scale]), [0, 1]);
    });
    await point('MOB-10 a call takes the touch away, the hidden game pauses', async () => {
      await touch('touchStart', at.gas);
      await until(page, () => document.querySelector('.pad .on'));
      await touch('touchCancel');
      await until(page, () => !document.querySelector('.pad .on'));
      await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
      assert.equal((await state(page)).screen, 'pause');
    });
    return g.close();
  },

  async loading() {
    const g = await open({ size: '390x700', out });
    const context = g.page.context().browser();
    const address = g.page.url();
    const see = async (prepare) => {
      const page = await context.newPage();
      await prepare(page);
      page.goto(address).catch(() => {});
      return { page, says: (words, timeout = 30000) => page.waitForFunction((w) => document.getElementById('load-text')?.textContent.includes(w) && !document.getElementById('load-again').hidden, words, { timeout }) };
    };
    const block = (what) => (page) => page.route(what, (r) => r.abort());
    await Promise.all([
      point('MOB-12 the 3D library does not arrive', async () => { const { page, says } = await see(block(/jsdelivr/)); await says('did not arrive'); await page.close(); }),
      point('MOB-12 a picture does not arrive', async () => { const { page, says } = await see(block(/sleigh\.webp/)); await says('did not arrive'); await page.close(); }),
      point('MOB-12 a picture arrives at the second try', async () => {
        let tries = 0;
        const { page } = await see((p) => p.route(/gifts\.webp/, (r) => (tries++ ? r.continue() : r.abort())));
        await page.waitForFunction(() => globalThis.STARFALL?.screen === 'menu', null, { timeout: 45000 });
        await page.close();
      }),
      point('MOB-12 a picture hangs: a word and a button, then the game goes on', async () => {
        let go;
        const { page, says } = await see((p) => p.route(/mountains\.webp/, async (r) => { await new Promise((ok) => { go = ok; }); r.continue(); }));
        await says('takes longer than usual', 40000);
        go();
        await page.waitForFunction(() => globalThis.STARFALL?.screen === 'menu', null, { timeout: 45000 });
        await page.close();
      }),
      point('PC-01 the letters never arrive', async () => {
        const { page } = await see((p) => p.route(/fonts\.g/, () => {}));
        await page.waitForFunction(() => globalThis.STARFALL?.screen === 'menu', null, { timeout: 45000 });
        await page.close();
      }),
      point('PC-01 no WebGL', async () => {
        const { page, says } = await see((p) => p.addInitScript(() => { const { getContext } = HTMLCanvasElement.prototype; HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : getContext.call(this, kind, ...rest); }; }));
        await says('WebGL 2');
        await page.close();
      }),
    ]);
    return g.close();
  },
};

parts[part]().then((faults) => { console.log(`${part}: ${count - failed.length} of ${count} passed${faults.length ? `, console: ${faults.join(' | ')}` : ', nothing in the console'}`); process.exit(failed.length || faults.length ? 1 : 0); }).catch((e) => { console.error(`${part} FAILED: ${e.message}`); process.exit(1); });
