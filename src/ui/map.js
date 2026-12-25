// The map: a small one in the corner that shows the surroundings, and a large one of the whole valley.
// Every kind of way has a colour and a pattern of its own; only stars are yellow.

import { GATES } from '../sim/race.js';
import { RIM } from '../sim/valley.js';

const INK = { ground: '#090d1c', wood: '#101e28', ice: '#1d5a78', shore: '#7fd0ee', trail: '#ffffff', side: '#0096ff', cut: '#28f046', guide: '#ff3cbe', red: '#e61928', star: '#ffdd28', ring: '#5c6c96' };
export const SEATS = ['#ff5562', '#4fc07d', '#6f9bff', '#e6eaf2', '#f0a050', '#b083e8', '#f0d36a', '#4fc9d2'];
const FULL = (RIM - 36) * 2; // metres across in the large map; no way leads further out
const VIEW = 300; // metres across in the small map

function star(x, a, b, r) {
  for (const [k, color] of [[1.6, '#000'], [1.4, INK.red], [1, INK.star], [0.5, INK.red]]) {
    x.fillStyle = color;
    x.beginPath();
    for (let i = 0; i < 10; i++) { const q = (i % 2 ? 0.47 : 1) * r * k; x.lineTo(a + Math.sin(i * Math.PI / 5) * q, b - Math.cos(i * Math.PI / 5) * q); }
    x.fill();
  }
}

export class ValleyMap {
  constructor(valley, small, large) {
    Object.assign(this, { valley, small, large });
    this.bases = [this.#base(small.width / VIEW, 1.35), this.#base(large.width / FULL, 1.9)];
  }

  /** What never changes, drawn once. `scale` pixels for a metre, `bold` thickness of the lines. */
  #base(scale, bold) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(FULL * scale);
    const x = c.getContext('2d');
    const at = (px, pz) => [(FULL / 2 - px) * scale, (FULL / 2 - pz) * scale];
    x.fillStyle = INK.ground;
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = INK.wood;
    for (const t of this.valley.trees) { x.beginPath(); x.arc(...at(t.x, t.z), 5 * scale, 0, 7); x.fill(); }
    const { lake } = this.valley;
    if (lake) {
      x.fillStyle = INK.ice;
      x.strokeStyle = INK.shore;
      x.lineWidth = 2 * bold;
      x.beginPath();
      x.arc(...at(lake.x, lake.z), lake.r * scale, 0, 7);
      x.fill();
      x.stroke();
    }
    x.lineCap = x.lineJoin = 'round';
    x.strokeStyle = INK.ring;
    x.lineWidth = 1.5 * bold;
    x.setLineDash([4 * bold, 7 * bold]);
    for (const r of [100, 200, 300]) { x.beginPath(); x.arc(...at(0, 0), r * scale, 0, 7); x.stroke(); }
    const line = (points, color, width, dash = []) => {
      for (const [w, ink] of [[width + 4, '#000'], [width, color]]) {
        x.setLineDash(dash.map((v) => v * bold));
        x.lineWidth = w * bold;
        x.strokeStyle = ink;
        x.beginPath();
        for (const p of points) x.lineTo(...at(p.x, p.z));
        x.stroke();
      }
    };
    for (const p of this.valley.paths) if (p.kind === 'side') line(p.points, INK.side, 5);
    for (const p of this.valley.paths) if (p.kind === 'cut') line(p.points, INK.cut, 5, [8, 12]);
    line(Array.from({ length: Math.ceil(this.valley.length / 4) + 2 }, (_, i) => this.valley.trail(i * 4)), INK.trail, 9);
    x.setLineDash([]);
    const [a, b] = at(0, 0);
    x.fillStyle = '#149641';
    x.strokeStyle = '#fff';
    x.lineWidth = 2 * bold;
    x.beginPath();
    x.moveTo(a, b - 13 * bold); x.lineTo(a - 9 * bold, b + 8 * bold); x.lineTo(a + 9 * bold, b + 8 * bold);
    x.closePath();
    x.fill();
    x.stroke();
    return { c, scale, bold };
  }

  drawSmall(game, home, way) {
    const { player: p } = game;
    this.#draw(this.small, this.bases[0], game, home, way, p.x, p.z, false);
  }

  drawLarge(game, home, way) { this.#draw(this.large, this.bases[1], game, home, way, 0, 0, true); }

  /** The start and all gates of a race, with their numbers on the outer side of the trail. */
  #gates(x, at, bold) {
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = `700 ${Math.round(20 * bold)}px "Alegreya Sans",sans-serif`;
    for (let i = 0; i < GATES; i++) {
      const p = this.valley.trail((i * this.valley.length) / GATES);
      for (const [width, ink] of [[13, '#000'], [8, i ? INK.red : INK.trail]]) {
        x.strokeStyle = ink;
        x.lineWidth = width * bold;
        x.beginPath();
        for (const d of [-13, 13]) x.lineTo(...at(p.x + Math.cos(p.h) * d, p.z - Math.sin(p.h) * d));
        x.stroke();
      }
      const out = 1 + 34 / Math.hypot(p.x, p.z);
      const [a, b] = at(p.x * out, p.z * out);
      const word = i ? String(i) : 'Start';
      const half = x.measureText(word).width / 2 + 9 * bold;
      x.fillStyle = i ? INK.red : INK.trail;
      x.beginPath();
      x.roundRect(a - half, b - 15 * bold, half * 2, 30 * bold, 15 * bold);
      x.fill();
      x.fillStyle = i ? '#fff' : '#111';
      x.fillText(word, a, b + 1);
    }
  }

  #draw(canvas, { c, scale, bold }, game, home, way, cx, cz, full) {
    const x = canvas.getContext('2d');
    const { width: w } = canvas;
    const p = game.player;
    const at = (px, pz) => [w / 2 - (px - cx) * scale, w / 2 - (pz - cz) * scale];
    x.fillStyle = INK.ground;
    x.fillRect(0, 0, w, w);
    x.drawImage(c, w / 2 - (FULL / 2 - cx) * scale, w / 2 - (FULL / 2 - cz) * scale);
    this.valley.houses.forEach((h, i) => { const [a, b] = at(h.x, h.z); const r = 4.5 * bold; x.fillStyle = i < home ? '#ff963c' : '#6d6558'; x.fillRect(a - r, b - r, r * 2, r * 2); });
    if (way) {
      let left = 0;
      way.points.forEach((q, i) => {
        const last = way.points[i - 1];
        if (!last) return;
        const d = Math.hypot(q.x - last.x, q.z - last.z);
        for (; left < d; left += (13 * bold) / scale) {
          const [a, b] = at(last.x + ((q.x - last.x) * left) / d, last.z + ((q.z - last.z) * left) / d);
          for (const [r, ink] of [[5.6, '#000'], [3.8, INK.guide]]) { x.fillStyle = ink; x.beginPath(); x.arc(a, b, r * bold, 0, 7); x.fill(); }
        }
        left -= d;
      });
    }
    if (game.kind === 'race') {
      if (full) this.#gates(x, at, bold);
      x.strokeStyle = INK.red;
      x.lineWidth = 5 * bold;
      const g = this.valley.trail(game.nextGate);
      x.beginPath();
      x.arc(...at(g.x, g.z), 11 * bold, 0, 7);
      x.stroke();
    }
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (const s of game.stars ?? []) {
      if (s.state !== 'fallen') continue;
      let [a, b] = at(s.x, s.z);
      const r = 12 * bold;
      // In the small map a star that is too far away waits at the edge, smaller.
      const out = Math.hypot(a - w / 2, b - w / 2) / (w / 2 - r * 1.7);
      if (!full && out > 1) { star(x, w / 2 + (a - w / 2) / out, w / 2 + (b - w / 2) / out, r * 0.55); continue; }
      star(x, a, b, r);
      const text = `${Math.round(Math.hypot(s.x - p.x, s.z - p.z))} m`;
      x.font = `700 ${Math.round((full ? 15 : 20) * bold)}px "Alegreya Sans",sans-serif`;
      const wide = x.measureText(text).width + 10 * bold;
      b += (full ? 28 : 30) * bold;
      x.fillStyle = '#000';
      x.fillRect(a - wide / 2, b - 11 * bold, wide, 21 * bold);
      x.fillStyle = INK.star;
      x.fillText(text, a, b + 1);
    }
    for (const r of [...(game.racers ?? [])].reverse()) {
      if (r.out || r.id === 0) continue;
      x.fillStyle = SEATS[r.seat ?? r.id];
      x.strokeStyle = '#000';
      x.lineWidth = 2 * bold;
      x.beginPath();
      x.arc(...at(r.sleigh.x, r.sleigh.z), 7 * bold, 0, 7);
      x.fill();
      x.stroke();
    }
    if (full) {
      x.font = `700 ${Math.round(13 * bold)}px "Alegreya Sans",sans-serif`;
      for (const r of [100, 200, 300]) { const [a, b] = at(0, r); x.fillStyle = INK.ground; x.fillRect(a - 22 * bold, b - 8 * bold, 44 * bold, 16 * bold); x.fillStyle = '#b2c0e4'; x.fillText(`${r} m`, a, b); }
    }
    x.save();
    x.translate(...at(p.x, p.z));
    x.rotate(-p.h);
    x.scale(bold, bold);
    x.fillStyle = INK.red;
    x.strokeStyle = '#fff';
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(0, -16); x.lineTo(12, 13); x.lineTo(0, 6); x.lineTo(-12, 13);
    x.closePath();
    x.fill();
    x.stroke();
    x.restore();
  }
}
