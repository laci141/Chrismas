// Shared by the browser checks: serves the folder, opens the game and can run it forward without drawing.
const { createServer } = require('node:http');
const { mkdirSync, readFileSync } = require('node:fs');
const { extname, join } = require('node:path');
const { chromium } = require('playwright');

const root = join(__dirname, '../..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.json': 'application/json' };

exports.open = async ({ size = '1280x720', touch = false, settings = {}, out = 'preview', scale = 1, url } = {}) => {
  const [width, height] = size.split('x').map(Number);
  mkdirSync(out, { recursive: true });
  const server = createServer((q, r) => {
    try {
      const path = new URL(q.url, 'http://x').pathname;
      const file = join(root, path === '/' ? 'index.html' : path);
      const body = readFileSync(file);
      r.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'text/plain' });
      r.end(body);
    } catch { r.writeHead(404); r.end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const proxy = process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1' } } : {};
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], ...proxy });
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: scale });
  const faults = new Set();
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) faults.add(m.text().slice(0, 600)); });
  page.on('pageerror', (e) => faults.add(`page error: ${e.message}`));
  await page.addInitScript((s) => { if (!localStorage.getItem('starfall-sleigh:settings')) localStorage.setItem('starfall-sleigh:settings', s); }, JSON.stringify({ quality: 'low', muted: true, ...settings }));
  await page.goto(url ?? `http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => ['menu', 'room'].includes(document.body.dataset.screen), null, { timeout: 45000 });
  return {
    page, faults,
    shot: (name) => page.screenshot({ path: join(out, `${name}-${size}.png`) }),
    /** Runs the game forward without drawing; stops early when it is over. */
    run: (seconds) => page.evaluate((s) => {
      const { loop } = STARFALL;
      const { render } = loop;
      loop.render = () => {};
      for (let t = 0; t < s && !STARFALL.game.done; t += 0.1) { loop.last = 0; loop.tick(100); }
      loop.last = null;
      loop.render = render;
    }, seconds),
    close: async () => { await browser.close(); server.close(); return [...faults]; },
  };
};
