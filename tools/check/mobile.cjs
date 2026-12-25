// The game in the hand. Usage: node tools/check/mobile.cjs [out folder]
//   menu and panels on a lying phone with its address bar, a turn of the phone during a race, thumbs that slip,
//   gas and boost only when pressed, the FPS display, and how much "Low" may draw. Frame times are not judged: there is no graphics card here.
const assert = require('node:assert/strict');
const { open } = require('./lib.cjs');

const LYING = { width: 740, height: 300 };
const STANDING = { width: 390, height: 700 };
const MOST = 260000; // triangles in one frame on Low

/** Buttons and panels that leave the screen or cover each other. */
const clashes = (page) => page.evaluate(() => {
  const list = [...document.querySelectorAll('#stats, #guide, #mapbox, #pause, #boost, #fps, .pad button')].filter((e) => e.getClientRects().length).map((e) => ({ name: e.id || e.dataset.hold, r: e.getBoundingClientRect() }));
  const bad = list.filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5).map((e) => `${e.name} outside`);
  list.forEach((a, i) => list.slice(i + 1).forEach((c) => { if (a.r.left < c.r.right - 1 && c.r.left < a.r.right - 1 && a.r.top < c.r.bottom - 1 && c.r.top < a.r.bottom - 1) bad.push(`${a.name} on ${c.name}`); }));
  return bad;
});
/** Buttons of a screen that a thumb cannot reach, not even by scrolling. */
const lost = (page, at) => page.evaluate((s) => [...document.querySelectorAll(`${s} button`)].filter((b) => {
  if (!b.getClientRects().length) return false;
  b.scrollIntoView({ block: 'nearest' });
  const r = b.getBoundingClientRect();
  return r.top < -0.5 || r.bottom > innerHeight + 0.5 || !b.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2));
}).map((b) => b.textContent), at);

(async () => {
  const g = await open({ size: '740x300', touch: true, out: process.argv[2] });
  const { page } = g;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const steer = () => page.evaluate(() => STARFALL.game.player.steer);

  for (const [name, size] of [['lying', LYING], ['small', { width: 568, height: 260 }], ['standing', STANDING]]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(300);
    assert.deepEqual(await lost(page, '#menu'), [], `menu, ${name}`);
    await page.screenshot({ path: `${process.argv[2] ?? 'preview'}/mobile-menu-${name}.png` });
  }

  // The valley is chosen in the menu, remembered, and has records of its own.
  await page.tap('[data-valley=lake]');
  await page.waitForFunction(() => STARFALL.world.valley.id === 'lake' && STARFALL.game.valley.id === 'lake', null, { timeout: 30000 });
  await page.reload();
  await page.waitForFunction(() => globalThis.STARFALL?.screen === 'menu', null, { timeout: 45000 });
  assert.equal(await page.getAttribute('[data-valley=lake]', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => STARFALL.world.valley.id), 'lake');
  await page.evaluate(() => STARFALL.start('race'));
  await page.waitForTimeout(800);
  const lake = await page.evaluate(() => { const { loop, world: { renderer: r } } = STARFALL; r.info.autoReset = false; r.info.reset(); loop.render(1, 0.016, 0); r.info.autoReset = true; return r.info.render.triangles; });
  console.log('one frame at the lake on Low:', lake);
  assert.ok(lake < MOST);
  await page.evaluate(() => STARFALL.toMenu());
  await page.tap('[data-valley=star]');

  // The FPS display is switched in the menu and remembered.
  assert.equal(await page.locator('#fps').isVisible(), false);
  await page.tap('#set-fps');
  assert.equal(await page.textContent('#set-fps'), 'FPS: on');
  await page.reload();
  await page.waitForFunction(() => globalThis.STARFALL?.screen === 'menu', null, { timeout: 45000 });
  // Nothing pressed: the sleigh stays where it is, although the lap has begun. Alone, as in a race others may push it.
  await page.tap('[data-start=ghost]');
  await page.waitForFunction(() => STARFALL.game.time > 2.6, null, { timeout: 60000 });
  assert.ok(await page.evaluate(() => Math.abs(STARFALL.game.player.speed)) < 0.1, 'the sleigh waits for the gas');
  assert.equal(await page.textContent('#toast'), 'Hold Gas to drive');
  await page.waitForFunction(() => /^\d+ fps/.test(document.getElementById('fps').textContent), null, { timeout: 9000 });
  await page.evaluate(() => STARFALL.start('race'));
  assert.deepEqual(await clashes(page), [], 'standing');

  // The phone is turned in the middle of a race.
  await page.setViewportSize({ width: 568, height: 260 });
  await page.waitForTimeout(400);
  assert.deepEqual(await clashes(page), [], 'small, lying');
  await page.setViewportSize(LYING);
  await page.waitForFunction(() => { const c = document.getElementById('view'); return Math.abs(c.width / c.height - c.clientWidth / c.clientHeight) < 0.02 && Math.abs(STARFALL.world.camera.aspect - 740 / 300) < 0.02; }, null, { timeout: 5000 });
  assert.deepEqual(await clashes(page), [], 'lying');
  const [where, map, speed] = await page.evaluate(() => ['guide', 'mapbox', 'boost'].map((id) => document.getElementById(id).getBoundingClientRect().top));
  assert.ok(where < map && map < speed, 'the next goal above the map, the speed below it');

  // Neither a lighter picture nor a new size may leave an empty canvas behind: that would be a flash.
  const empty = await page.evaluate(() => new Promise((ok) => {
    const { loop, world } = STARFALL;
    const gl = world.renderer.getContext();
    const dark = () => { const p = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return p[0] + p[1] + p[2] === 0; };
    const found = [];
    let changes = 0;
    for (let i = 0; i < 3; i++) document.getElementById('set-quality').click(); // once round: the watch over the speed begins anew
    loop.paused = true;
    for (let i = 0; i < 260; i++) { const { step } = world; loop.render(1, 0.05, 0.05); if (world.step === step) continue; changes++; if (dark()) found.push(`step ${world.step}`); }
    if (!changes) found.push('the picture never got lighter');
    loop.paused = false;
    const view = document.getElementById('view');
    new ResizeObserver((_, watch) => { if (view.style.width) { watch.disconnect(); if (dark()) found.push('resize'); view.style.width = ''; ok(found); } }).observe(view);
    requestAnimationFrame(() => { view.style.width = '90%'; });
  }));
  assert.deepEqual(empty, [], 'an empty canvas');

  // Thumbs: on the arrow, beside it, gently, and with the other thumb on Boost at the same time.
  const middle = await page.evaluate(() => { const r = document.querySelector('.pad.left').getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; });
  const [cx, cy] = middle;
  const until = (test) => page.waitForFunction(test, null, { timeout: 20000 });
  const button = async (name) => { const r = await page.locator(`[data-hold=${name}]`).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const [gas, boost] = [await button('gas'), await button('boost')];
  const tank = () => page.evaluate(() => STARFALL.game.player.tank);
  await touch('touchStart', gas);
  await until(() => STARFALL.game.player.speed > 9);
  const full = await tank();
  await page.waitForTimeout(500);
  assert.ok(await tank() >= full, 'gas alone costs no boost');
  await touch('touchMove', boost); // the thumb slides over
  await until(() => STARFALL.game.player.boosting);
  await page.evaluate(() => { STARFALL.game.player.tank = 0; });
  await until(() => document.body.classList.contains('empty') && !STARFALL.game.player.boosting);
  await touch('touchEnd');
  await touch('touchStart', boost);
  await until(() => document.getElementById('toast').textContent.startsWith('Boost is empty'));
  await touch('touchEnd');
  await until(() => Math.abs(STARFALL.game.player.speed) < 0.1); // lets go: stops and stays
  await page.evaluate(() => { STARFALL.game.player.tank = 1; });
  await touch('touchStart', [cx - 40, cy], gas);
  await until(() => STARFALL.game.player.steer > 0.8);
  await touch('touchMove', [cx - 40, cy - 60], gas);
  await page.waitForTimeout(700);
  assert.ok(await steer() > 0.8, 'a thumb that slips off the arrow still steers');
  await touch('touchMove', [cx + 16, cy - 60], gas);
  await until(() => STARFALL.game.player.steer < -0.15);
  await page.waitForTimeout(500);
  assert.ok(await steer() > -0.5, 'a small way steers gently');
  await touch('touchMove', [cx + 16, cy - 60], boost);
  await until(() => STARFALL.game.player.boosting);
  assert.ok(await steer() < -0.15, 'both thumbs work together');
  await page.screenshot({ path: `${process.argv[2] ?? 'preview'}/mobile-race-lying.png` });
  await touch('touchEnd');
  await until(() => !document.querySelector('.pad .on'));

  const cost = await page.evaluate(() => {
    const { loop, world: { renderer: r } } = STARFALL;
    loop.paused = true;
    r.info.autoReset = false;
    r.info.reset();
    loop.render(1, 0.016, 0);
    r.info.autoReset = true;
    loop.paused = false;
    return { triangles: r.info.render.triangles, calls: r.info.render.calls, blurred: [...document.querySelectorAll('#hud *')].filter((e) => getComputedStyle(e).backdropFilter !== 'none').length };
  });
  console.log('one frame on Low:', JSON.stringify(cost));
  assert.ok(cost.triangles < MOST, 'too many triangles');
  assert.equal(cost.blurred, 0, 'live blur over the moving picture');

  await page.tap('#pause');
  assert.deepEqual(await lost(page, '#paused'), [], 'pause');
  await page.screenshot({ path: `${process.argv[2] ?? 'preview'}/mobile-pause-lying.png` });
  await page.tap('#quit');
  await page.setViewportSize(STANDING);
  await page.tap('[data-start=hunt]');
  await page.waitForTimeout(900);
  assert.deepEqual(await clashes(page), [], 'star hunt, standing');
  await page.screenshot({ path: `${process.argv[2] ?? 'preview'}/mobile-hunt-standing.png` });
  // A best lap from the days of the quicker sleighs is gone, new ones stay.
  await page.evaluate(() => localStorage.setItem('starfall-sleigh:records', JSON.stringify({ hunt: {}, eve: 7, ghost: { time: 60, trace: [[0, 0, 0, 0]] }, race: 2 })));
  await page.reload();
  await page.waitForFunction(() => globalThis.STARFALL?.screen === 'menu', null, { timeout: 45000 });
  assert.equal(await page.textContent('#best-ghost'), 'Against your own best lap');
  assert.equal(await page.textContent('#best-eve'), 'Best: 7 stars');
  await page.tap('#set-fps');
  assert.equal(await page.locator('#fps').isVisible(), false);
  return g.close();
})().then((faults) => { console.log(`mobile: ${faults.join('\n') || 'passed, no errors'}`); process.exit(faults.length ? 1 : 0); }).catch((e) => { console.error(`mobile FAILED: ${e.message}`); process.exit(1); });
