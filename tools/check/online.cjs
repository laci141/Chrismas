// Rooms with the real server code. Usage: node tools/check/online.cjs <server|room|stars|race> [out folder] [address]
//   Without an address a local server is started; with one the live game is tested.
//   server  bare connections: codes, full rooms, rights of the host, broken messages, a host who leaves
//   room    a wrong code, a forbidden clipboard, a third player, a lost connection and the way back
//   stars   two gather the same stars, a new sky falls, one leaves, the result
//   race    two browsers in one room; then the host closes the page
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { open } = require('./lib.cjs');

const [part = 'server', out, live] = process.argv.slice(2);
const port = { server: 8791, race: 8792, room: 8793, stars: 8794 }[part];
const home = live ?? `http://127.0.0.1:${port}/`;
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
const until = async (what, test, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await test(); if (v) return v; if (Date.now() > end) throw new Error(`waited in vain: ${what}`); await pause(100); } };
const makeRoom = async () => (await (await fetch(`${home}api/rooms`, { method: 'POST' })).json()).code;

function player(code) {
  const ws = new WebSocket(`${home.replace('http', 'ws')}api/rooms/${code}`);
  const p = { ws, got: [], send: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)), last: (t) => p.got.findLast((m) => m.t === t), wait: (t, test = () => true) => until(`${t}`, () => p.got.findLast((m) => m.t === t && test(m))) };
  ws.onmessage = (e) => p.got.push(JSON.parse(e.data));
  return p;
}

const parts = {
  async server() {
    for (const path of ['worker/index.js', 'package.json', 'wrangler.jsonc', 'CLAUDE.md', 'tests/net.test.mjs', 'raw/sleigh.jpg', 'node_modules/wrangler/package.json', '.git/config']) assert.equal((await fetch(home + path)).status, 404, `${path} must not be public`);
    assert.equal((await fetch(home)).status, 200);
    assert.equal((await fetch(`${home}api/rooms`, { method: 'POST', headers: { Origin: 'https://example.com' } })).status, 403, 'other sites are refused');
    const lost = player('BBBB');
    assert.equal((await lost.wait('refused')).why, 'missing');
    const code = await makeRoom();
    assert.match(code, /^[B-Z]{4}$/);
    const all = [];
    for (let i = 0; i < 8; i++) { all.push(player(code)); await all[i].wait('room', (m) => m.players.length === i + 1); }
    const ninth = player(code);
    assert.equal((await ninth.wait('refused')).why, 'full');
    all[1].send({ t: 'name', name: '<b>Zoé</b> 123456789' });
    assert.equal((await all[0].wait('room', (m) => m.players[1]?.name.includes('Zoé'))).players[1].name, 'bZoéb 123456');
    all[1].send({ t: 'start' });
    all[2].send('{nonsense');
    all[2].send('x'.repeat(5000));
    await pause(300);
    assert.equal(all[0].last('start'), undefined, 'only the host starts');
    all[0].send({ t: 'level', level: 'fierce' });
    all[0].send({ t: 'start' });
    const start = await all[7].wait('start');
    assert.equal(start.level, 'fierce');
    assert.equal(start.seats.length, 8);
    all[3].send({ t: 's', s: [1, 2, 3] });
    assert.deepEqual((await all[4].wait('s')).s, [1, 2, 3]);
    all[3].send({ t: 'out', seat: 0 });
    all[3].send({ t: 'fin', seat: 0, time: 1 });
    all[3].send({ t: 'ball', seat: 3, to: 1 });
    assert.deepEqual(await all[4].wait('ball'), { t: 'ball', seat: 3, to: 1 });
    all[3].send({ t: 'gift', seat: 3, gift: 2 });
    assert.equal((await all[4].wait('gift')).gift, 2);
    all[3].send({ t: 'ball', seat: 5, to: 1 });
    await pause(200);
    assert.equal(all[4].last('ball').seat, 3, 'nobody throws for others');
    assert.ok(!all[4].last('out') && !all[4].last('fin'), 'nobody decides for others');
    all[0].send({ t: 'away', away: true });
    assert.equal((await all[4].wait('room', (m) => m.host !== start.seats[0])).host, start.seats[1], 'a hidden host is replaced');
    all[4].got.length = 0; // older lists had seven people too
    all[1].ws.close();
    assert.equal((await all[4].wait('room', (m) => m.players.length === 7)).host, start.seats[2]);
    for (const p of all) p.ws.close();
    return [];
  },
  async room() {
    const [a, b, c] = await Promise.all(['Anna', 'Ben', 'Cleo'].map((name) => open({ size: '390x700', url: home, out, settings: { name } })));
    const note = (g, words) => g.page.waitForFunction((w) => document.getElementById('room-note').textContent.includes(w), words, { timeout: 15000 });
    const people = (g, n) => g.page.waitForFunction((k) => STARFALL.lobby.room?.players.length === k, n, { timeout: 15000 });
    await b.page.click('#play-friends');
    await b.page.fill('#room-code', 'QQQQ');
    await b.page.click('#room-join:not([disabled])');
    await note(b, 'no room with this code');
    await b.page.fill('#room-code', 'Q1');
    await b.page.click('#room-join:not([disabled])');
    await note(b, 'four letters');
    await a.page.click('#play-friends');
    await a.page.click('#room-create:not([disabled])');
    await people(a, 1);
    const code = await a.page.textContent('#room-letters');
    await a.page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('forbidden')); });
    await a.page.click('#room-copy');
    await a.page.waitForFunction(() => !document.getElementById('room-link').hidden);
    const link = await a.page.inputValue('#room-link');
    assert.equal(link, `${home}?room=${code}`);
    assert.equal(await a.page.evaluate(() => getSelection().toString() || document.activeElement.value.slice(document.activeElement.selectionStart, document.activeElement.selectionEnd)), link, 'the link is marked for copying');
    await a.shot('room-link');
    await Promise.all([b.page.goto(link), c.page.goto(link)]);
    await Promise.all([a, b, c].map((g) => people(g, 3)));
    // The host chooses the valley, everybody sees it, and the race is driven there.
    assert.equal(await b.page.locator('#room-valley').isDisabled(), true, 'only the host chooses');
    await a.page.click('#room-valley');
    for (const g of [a, b, c]) await g.page.waitForFunction(() => document.getElementById('room-valley').textContent === 'Valley: Frozen Lake' && STARFALL.world.valley.id === 'lake', null, { timeout: 30000 });
    // The network of the third one breaks down in the middle of the race.
    await a.page.click('#room-start');
    await Promise.all([a, b, c].map((g) => g.page.waitForFunction(() => STARFALL.game.online && STARFALL.game.valley.id === 'lake' && STARFALL.game.time > -2, null, { timeout: 40000 })));
    await c.page.context().setOffline(true);
    await note(c, 'connection was lost');
    assert.equal(await c.page.inputValue('#room-code'), code);
    await c.shot('room-lost');
    await c.page.context().setOffline(false);
    await people(a, 2);
    assert.equal(await a.page.evaluate(() => STARFALL.game.racers.find((r) => r.name === 'Cleo').human), false, 'a computer driver goes on');
    await c.page.click('#room-join:not([disabled])');
    await Promise.all([a, c].map((g) => people(g, 3)));
    await c.page.waitForFunction(() => document.getElementById('room-hint').textContent.includes('next one'));
    return (await Promise.all([a, b, c].map((g) => g.close()))).flat();
  },
  async stars() {
    const [a, b] = await Promise.all(['Anna', 'Ben'].map((name, i) => open({ size: i ? '390x700' : '740x340', touch: true, url: home, out, settings: { name } })));
    await a.page.tap('#play-friends');
    await a.page.tap('#room-create:not([disabled])');
    await b.page.goto(`${home}?room=${await until('a code', () => a.page.evaluate(() => STARFALL.lobby.room && STARFALL.lobby.link.code))}`);
    await a.page.waitForFunction(() => STARFALL.lobby.room.players.length === 2, null, { timeout: 30000 });
    await a.page.tap('[data-mode=stars]');
    await b.page.waitForFunction(() => document.querySelector('[data-mode=stars]').getAttribute('aria-pressed') === 'true' && document.getElementById('room-hint').textContent.startsWith('Three minutes'), null, { timeout: 9000 });
    await a.shot('stars-room');
    await a.page.tap('#room-start');
    const both = (test, arg) => Promise.all([a, b].map((g) => g.page.waitForFunction(test, arg, { timeout: 30000 })));
    await both(() => STARFALL.game.team);
    const spots = (g) => g.page.evaluate(() => STARFALL.game.stars.map((s) => [Math.round(s.x), Math.round(s.z)]));
    assert.deepEqual(await spots(a), await spots(b), 'the same sky');
    /** Puts a player on the given stars and then beside the village tree. */
    const fetch4 = async (g, ids) => {
      for (const id of ids) { await g.page.evaluate((i) => { const { player, stars } = STARFALL.game; player.place(stars[i].x, stars[i].z, 0); }, id); await g.page.waitForFunction((n) => STARFALL.game.stars[n].state === 'carried', id, { timeout: 15000 }); }
      const other = g === a ? b : a;
      await other.page.waitForFunction((n) => STARFALL.game.stars[n].state === 'carried' && STARFALL.game.stars[n].carrier, ids.at(-1), { timeout: 15000 });
      await g.page.evaluate(() => STARFALL.game.player.place(0, 9, 0));
    };
    await fetch4(b, [0, 1, 2]);
    await a.page.waitForFunction(() => STARFALL.game.total === 3 && document.getElementById('toast').textContent.startsWith('Ben brought 3 stars home'), null, { timeout: 15000 });
    await a.shot('stars-together');
    await b.shot('stars-together');
    await fetch4(a, [3, 4, 5, 6]);
    await fetch4(b, [7, 8, 9, 10]);
    await fetch4(a, [11]);
    await both(() => STARFALL.game.wave === 1 && STARFALL.game.total === 12);
    assert.deepEqual(await spots(a), await spots(b), 'the same new sky');
    assert.equal(await a.page.evaluate(() => [...document.querySelectorAll('#team li')].map((l) => l.textContent).join()), 'You5,Ben7');
    // One leaves with a star on board: it falls again.
    await b.page.evaluate(() => { const { player, stars } = STARFALL.game; player.place(stars[4].x, stars[4].z, 0); });
    await a.page.waitForFunction(() => STARFALL.game.stars[4].state === 'carried', null, { timeout: 15000 });
    const faults = await b.close();
    await a.page.waitForFunction(() => STARFALL.game.stars[4].state === 'fallen' && document.querySelector('#team .gone'), null, { timeout: 15000 });
    await a.page.evaluate(() => { STARFALL.game.time = 179; });
    await a.page.waitForFunction(() => STARFALL.screen === 'done', null, { timeout: 30000 });
    assert.equal(await a.page.textContent('#result-title'), '12 stars together');
    assert.equal(await a.page.isDisabled('#next'), false);
    await a.shot('stars-result');
    await a.page.tap('#next');
    await a.page.waitForFunction(() => STARFALL.screen === 'play' && STARFALL.game.team && STARFALL.game.total === 0, null, { timeout: 15000 });
    return [...faults, ...(await a.close())];
  },
  async race() {
    const [a, b] = await Promise.all([0, 1].map((i) => open({ size: '640x360', url: home, out, settings: { name: ['Anna', 'Ben'][i] } })));
    await a.page.click('#play-friends');
    await a.page.click('#room-create:not([disabled])');
    const code = await until('a code', () => a.page.evaluate(() => STARFALL.lobby.room && STARFALL.lobby.link.code));
    await b.page.goto(`${home}?room=${code.toLowerCase()}`);
    await a.page.waitForFunction(() => STARFALL.lobby.room.players.length === 2, null, { timeout: 30000 });
    await a.shot('room');
    assert.equal(await b.page.locator('#room-start').isVisible(), false);
    await Promise.all([a, b].map((g) => g.page.evaluate(() => { STARFALL.auto = true; })));
    await a.page.click('#room-start');
    const time = (g) => g.page.evaluate(() => STARFALL.game.online && STARFALL.game.time);
    await until('the race', async () => (await time(b)) > 4 && (await time(a)) > 4, 45000);
    await b.shot('online');
    const place = (g, name) => g.page.evaluate((n) => { const r = STARFALL.game.racers.find((q) => q.name === n); return { x: r.sleigh.x, z: r.sleigh.z, v: Math.abs(r.sleigh.speed), dist: r.dist, human: r.human }; }, name);
    const [real, seen] = await Promise.all([place(a, 'Anna'), place(b, 'Anna')]);
    console.log(`Anna really ${real.dist.toFixed(0)} m, Ben sees ${seen.dist.toFixed(0)} m`);
    assert.ok(Math.hypot(real.x - seen.x, real.z - seen.z) < 45 && seen.v > 3);
    const faults = await a.close();
    await b.page.waitForFunction(() => STARFALL.lobby.isHost && STARFALL.game.host, null, { timeout: 15000 });
    const then = await place(b, 'Anna');
    assert.equal(then.human, false);
    await pause(3000);
    assert.ok((await place(b, 'Anna')).dist > then.dist + 5, 'a computer driver goes on for Anna');
    // Minutes in seconds: places are not reported meanwhile, or the server would drop what comes too fast, also the next start.
    await b.page.evaluate(() => { const { game } = STARFALL; const { send } = game; game.send = (m) => { if (m.t !== 's' && m.t !== 'ai') send(m); }; });
    await b.run(500);
    await b.page.waitForFunction(() => STARFALL.screen === 'done' && !document.getElementById('next').disabled, null, { timeout: 15000 });
    await b.shot('online-result');
    await b.page.click('#next');
    await b.page.waitForFunction(() => STARFALL.screen === 'play' && STARFALL.game.time < 3, null, { timeout: 8000 });
    return [...faults, ...(await b.close())];
  },
};

const state = mkdtempSync(join(tmpdir(), 'rooms-'));
const server = live ? null : spawn('npx', ['wrangler', 'dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', state, '--inspector-port', String(port + 100)], { cwd: join(__dirname, '../..'), detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1', NO_PROXY: '127.0.0.1,localhost' } });
let log = '';
for (const s of server ? [server.stdout, server.stderr] : []) s.on('data', (d) => { log += d; });
const stop = (code) => { try { if (server) process.kill(-server.pid); } catch { /* already gone */ } process.exit(code); };
until('the server', async () => { try { return (await fetch(`${home}api/rooms`)).ok; } catch { return false; } }, 30000)
  .then(() => parts[part]())
  .then((faults) => { console.log(`${part}: ${faults.join('\n') || 'passed, no errors'}`); stop(faults.length ? 1 : 0); })
  .catch((e) => { console.error(`${part} FAILED: ${e.stack}\n${log.slice(-1500)}`); stop(1); });
