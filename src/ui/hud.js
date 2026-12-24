// The panels shown while driving, and the little map.

import { formatTime } from '../core/math.js';
import { CARRY, STARS } from '../sim/hunt.js';
import { HALF, RIM } from '../sim/valley.js';

const $ = (id) => document.getElementById(id);
const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
const clock = (s) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const COLORS = ['#ff5562', '#4fc07d', '#6f9bff', '#e6eaf2', '#f0a050', '#b083e8', '#f0d36a', '#4fc9d2'];

export { clock, nth };

export class Hud {
  constructor(valley) {
    this.valley = valley;
    this.map = $('map');
    this.last = {};
    this.#drawBase();
  }

  /** Writes only what changed; touching the page every frame costs time. */
  #text(id, value) { if (this.last[id] !== value) { this.last[id] = value; $(id).textContent = value; } }

  #drawBase() {
    const size = 280;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    const at = (px, pz) => [size / 2 - (px / RIM) * size * 0.47, size / 2 - (pz / RIM) * size * 0.47];
    this.at = at;
    x.fillStyle = 'rgba(190,210,255,.10)';
    x.beginPath();
    x.arc(size / 2, size / 2, size * 0.47, 0, 7);
    x.fill();
    x.fillStyle = 'rgba(120,170,150,.5)';
    for (const t of this.valley.trees) { const [a, b] = at(t.x, t.z); x.fillRect(a - 1, b - 1, 2, 2); }
    x.beginPath();
    for (let s = 0; s <= this.valley.length; s += 8) { const p = this.valley.trail(s); x.lineTo(...at(p.x, p.z)); }
    x.closePath();
    x.lineWidth = 6;
    x.strokeStyle = 'rgba(235,242,255,.65)';
    x.stroke();
    this.base = c;
  }

  #drawMap(game, home) {
    const x = this.map.getContext('2d');
    x.clearRect(0, 0, 280, 280);
    x.drawImage(this.base, 0, 0);
    this.valley.houses.forEach((h, i) => { const [a, b] = this.at(h.x, h.z); x.fillStyle = i < home ? '#ffb95a' : '#58627e'; x.fillRect(a - 4, b - 4, 8, 8); });
    for (const s of game.stars ?? []) {
      if (s.state !== 'fallen') continue;
      const [a, b] = this.at(s.x, s.z);
      x.fillStyle = '#ffd35c';
      x.beginPath();
      for (let k = 0; k < 10; k++) { const r = k % 2 ? 4 : 10; x.lineTo(a + Math.sin(k * Math.PI / 5) * r, b - Math.cos(k * Math.PI / 5) * r); }
      x.fill();
    }
    if (game.kind === 'race') {
      const p = this.valley.trail(game.nextGate);
      const [a, b] = this.at(p.x, p.z);
      x.strokeStyle = '#ff6a50';
      x.lineWidth = 4;
      x.beginPath();
      x.arc(a, b, 9, 0, 7);
      x.stroke();
    }
    for (const r of [...(game.racers ?? [])].reverse()) {
      if (r.out || r.id === 0) continue;
      const [a, b] = this.at(r.sleigh.x, r.sleigh.z);
      x.fillStyle = COLORS[r.seat ?? r.id];
      x.beginPath();
      x.arc(a, b, 6, 0, 7);
      x.fill();
    }
    const p = game.player;
    x.save();
    x.translate(...this.at(p.x, p.z));
    x.rotate(-p.h);
    x.fillStyle = '#ff4757';
    x.strokeStyle = '#fff';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(0, -13); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10);
    x.closePath();
    x.fill();
    x.stroke();
    x.restore();
  }

  update(game, home, yaw) {
    const p = game.player;
    this.frame = (this.frame ?? 0) + 1;
    if (this.frame % 3 === 0) this.#drawMap(game, home);
    if (this.last.kind !== game.kind) { this.last.kind = game.kind; document.body.dataset.kind = game.kind; }
    this.#text('speed', String(Math.round(Math.abs(p.speed) * 3.6)));
    const tank = Math.round(p.tank * 100);
    if (this.last.tank !== tank) { this.last.tank = tank; $('tank').style.transform = `scaleX(${tank / 100})`; }
    const charge = p.charge > 1.6 ? 2 : p.charge > 0.7 ? 1 : 0;
    if (this.last.charge !== charge) { this.last.charge = charge; $('boost').dataset.charge = charge; }

    if (game.kind === 'hunt') {
      const carried = game.carried.length;
      this.#text('big', `${game.home}/${STARS}`);
      this.#text('label', 'stars home');
      this.#text('time', game.limit ? clock(game.limit - game.time) : formatTime(game.time).slice(0, -2));
      this.#text('extra', carried ? `On board: ${carried} of ${CARRY}` : 'Sleigh is empty');
      const open = game.stars.filter((s) => s.state === 'fallen');
      const near = open.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      const goHome = carried === CARRY || (carried && !open.length) || (carried && game.limit && game.limit - game.time < 25);
      const goal = goHome || !near ? { x: 0, z: 0 } : near;
      const way = Math.atan2(goal.x - p.x, goal.z - p.z) - yaw;
      $('arrow').style.transform = `rotate(${(-way * 180) / Math.PI}deg)`;
      this.#text('where', `${goHome || !near ? 'Village tree' : 'Nearest star'}, ${Math.round(Math.hypot(goal.x - p.x, goal.z - p.z))} m`);
    } else if (game.kind === 'race') {
      const order = game.order;
      this.#text('big', nth(Math.max(1, game.place)));
      this.#text('label', `of ${order.length}`);
      this.#text('time', formatTime(Math.max(0, game.time)).slice(0, -2));
      const lap = Math.min(game.laps, Math.max(1, Math.floor(game.racers[0].dist / this.valley.length) + 1));
      this.#text('extra', `Lap ${lap} of ${game.laps}`);
      const left = Math.max(0, Math.round(game.nextGate - game.racers[0].dist));
      const last = order.length > 3;
      this.#text('where', last ? `Last one out in ${left} m` : `Finish in ${left} m`);
      const danger = last && game.place === order.length && left < 260;
      if (this.last.danger !== danger) { this.last.danger = danger; document.body.classList.toggle('danger', danger); }
    } else {
      this.#text('big', formatTime(Math.max(0, game.time)).slice(0, -2));
      this.#text('label', '');
      this.#text('time', game.ghost ? `Best ${formatTime(game.ghost.time)}` : 'No best time yet');
      this.#text('extra', 'One lap');
      this.#text('where', `Finish in ${Math.max(0, Math.round(game.goal - game.racers[0].dist))} m`);
    }
  }

  say(text, tone = '') {
    const box = $('toast');
    box.textContent = text;
    box.dataset.tone = tone;
    box.classList.remove('show');
    void box.offsetWidth;
    box.classList.add('show');
  }

  count(text) {
    const box = $('count');
    box.textContent = text;
    box.classList.remove('show');
    void box.offsetWidth;
    box.classList.add('show');
  }
}
