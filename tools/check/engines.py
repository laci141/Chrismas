"""The game in the real engines of Firefox and Safari (WebKitGTK). Usage: xvfb-run -a python3 tools/check/engines.py <firefox|webkit> [out folder]

Needs `pip install selenium` and, for WebKit, `apt-get install webkit2gtk-driver xvfb`; for Firefox a Firefox and a
geckodriver in the PATH or in FIREFOX and GECKODRIVER, with a software driver for WebGL (`libgl1-mesa-dri`).
three.js comes from THREE (`npm pack three@0.180.0`, unpacked), because these browsers may stand behind a proxy.
"""
import functools, http.server, math, mimetypes, os, pathlib, re, shutil, sys, threading, time

from selenium import webdriver
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys

ROOT = pathlib.Path(__file__).resolve().parents[2]
THREE = pathlib.Path(os.environ.get('THREE', ROOT / 'node_modules/three'))
name, out = sys.argv[1], pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else 'preview')
out.mkdir(parents=True, exist_ok=True)
LISTEN = '''<head><script>window.FAULTS=[];addEventListener("error",e=>FAULTS.push(e.message||String(e.target&&e.target.src)),true);
addEventListener("unhandledrejection",e=>FAULTS.push(String(e.reason)));for(const k of ["error","warn"]){const o=console[k];console[k]=(...a)=>{FAULTS.push(a.map(String).join(" ").slice(0,300));o(...a)}}</script>'''


class Files(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split('?')[0]
        file = THREE / path[7:] if path.startswith('/three/') else ROOT / (path[1:] or 'index.html')
        if not file.is_file():
            self.send_error(404)
            return
        body = file.read_bytes()
        if file.name == 'index.html':
            text = body.decode().replace('https://cdn.jsdelivr.net/npm/three@0.180.0/', '/three/').replace('<head>', LISTEN, 1)
            body = re.sub(r'<link[^>]*fonts\.g[^>]*>', '<link id="fonts" media="all">', text, count=0).encode()
        self.send_response(200)
        self.send_header('Content-Type', {'.js': 'text/javascript', '.webp': 'image/webp'}.get(file.suffix) or mimetypes.guess_type(file)[0] or 'text/plain')
        self.end_headers()
        try:
            self.wfile.write(body)
        except BrokenPipeError:
            pass  # the page was left before the file was through

    def log_message(self, *_):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Files)
threading.Thread(target=server.serve_forever, daemon=True).start()
home = f'http://127.0.0.1:{server.server_port}/'
if name == 'firefox':
    options = webdriver.FirefoxOptions()
    options.binary_location = os.environ.get('FIREFOX') or shutil.which('firefox')
    for key, value in {'webgl.force-enabled': True, 'network.proxy.type': 0, 'security.sandbox.content.level': 0, 'gfx.x11-egl.force-enabled': True}.items():
        options.set_preference(key, value)
    browser = webdriver.Firefox(options=options, service=webdriver.FirefoxService(os.environ.get('GECKODRIVER') or shutil.which('geckodriver')))
else:
    options = webdriver.WebKitGTKOptions()
    options.binary_location = '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser'
    options.add_argument('--automation')
    browser = webdriver.WebKitGTK(options=options, service=webdriver.WebKitGTKService('/usr/bin/WebKitWebDriver'))
js = browser.execute_script
failed = []


def until(test, seconds=40):
    end = time.time() + seconds
    while time.time() < end:
        if js(f'return Boolean({test})'):
            return True
        time.sleep(0.2)
    return False


def point(what, ok):
    print('ok   ' if ok else 'FAIL ', what, flush=True)
    if not ok:
        failed.append(what)


keys = functools.partial(ActionChains, browser)
MENU = 'window.STARFALL && STARFALL.screen === "menu"'
try:
    print(name, browser.capabilities.get('browserVersion'))
    browser.set_window_size(1000, 700)
    for quality in ['high', 'low']:
        browser.get(home)
        js('localStorage.setItem("starfall-sleigh:settings", JSON.stringify({ quality: arguments[0], muted: true, fps: true }))', quality)
        browser.refresh()
        point(f'the menu, {quality}', until(MENU, 60))
        js('STARFALL.auto = true; STARFALL.start("race")')
        point(f'the race, {quality}', until('STARFALL.game.player.speed > 4', 60))
        browser.save_screenshot(str(out / f'{name}-{quality}.png'))
        js('STARFALL.auto = false; STARFALL.toMenu()')
    began = time.time()
    browser.find_element(By.CSS_SELECTOR, '[data-valley=lake]').click()
    point(f'the lake valley, made in {time.time() - began:.1f} s', until('STARFALL.game.valley.id === "lake"', 40))
    js('''STARFALL.auto = true; STARFALL.start("race"); const { game, world } = STARFALL; const s = world.valley.length * .3; const p = world.valley.trail(s);
      game.player.place(p.x, p.z, p.h); game.racers[0].dist = s; world.snap(game.player);''')
    time.sleep(4)
    browser.save_screenshot(str(out / f'{name}-lake.png'))
    js('''STARFALL.start("race"); const { game } = STARFALL; game.time = 60; game.cut = 6; const v = STARFALL.world.valley;
      game.racers.forEach((r, i) => { r.out = i > 2; const s = game.goal - [12, 13.5, 40][Math.min(i, 2)]; const p = v.trail(s, [-2, 2.4, 4][Math.min(i, 2)]);
        r.sleigh.place(p.x, p.z, p.h); Object.assign(r.sleigh, { vx: Math.sin(p.h) * 17, vz: Math.cos(p.h) * 17 }); r.dist = s; });''')
    point('the photo of the finish', until('STARFALL.screen === "done" && document.querySelector("#photo img").naturalWidth === 640 && !document.getElementById("photo").hidden', 40))
    browser.save_screenshot(str(out / f'{name}-photo.png'))
    js('STARFALL.auto = false; STARFALL.toMenu(); document.querySelector("[data-valley=star]").click()')
    point('the result makes room for the menu', until('getComputedStyle(document.getElementById("done")).display === "none"', 10))
    browser.find_element(By.CSS_SELECTOR, '[data-start=race]').click()
    keys().key_down('w').perform()
    point('W drives', until('STARFALL.game.player.speed > 5', 60))
    before = js('return STARFALL.game.player.h')
    keys().key_down('a').perform()
    time.sleep(1)
    keys().key_up('a').perform()
    point('A turns left', math.sin(js('return STARFALL.game.player.h') - before) > 0.03)
    tank = js('return STARFALL.game.player.tank')
    keys().key_down('e').perform()
    point('E boosts', until(f'STARFALL.game.player.tank < {tank} - .05', 15))
    keys().key_up('e').key_up('w').perform()
    keys().send_keys(Keys.ESCAPE).perform()
    point('Esc pauses', until('STARFALL.screen === "pause"', 5))
    browser.find_element(By.ID, 'quit').click()
    js('''STARFALL.auto = true; STARFALL.start("ghost"); const { loop } = STARFALL; const { render } = loop; loop.render = () => {};
      for (let t = 0; t < 250 && !STARFALL.game.done; t += .1) { loop.last = 0; loop.tick(100); } loop.last = null; loop.render = render;
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.sent = t; } } });''')
    point('a whole lap', until('STARFALL.screen === "done"', 20))
    browser.find_element(By.ID, 'duel-send').click()
    point('the lap in a link', until('window.sent', 10))
    link = js('return window.sent')
    browser.get('about:blank')
    browser.get(link)
    point('the link opened', until('window.STARFALL && STARFALL.screen === "invite" && document.getElementById("invite-title").textContent.includes("challenges you")', 60))
    faults = js('return FAULTS')
    point(f'nothing in the console {faults or ""}', not faults)
finally:
    browser.quit()
sys.exit(1 if failed else 0)
