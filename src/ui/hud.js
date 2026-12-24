// The panels shown while driving, and the little map.

import { formatTime } from '../core/math.js';
import { CARRY, STARS } from '../sim/hunt.js';
import { PACE } from '../sim/sleigh.js';
import { ValleyMap } from './map.js';

const $ = (id) => document.getElementById(id);
const nth = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
const clock = (s) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

export { clock, nth };

export class Hud {
  constructor(valley) {
    this.valley = valley;
    this.map = new ValleyMap(valley, $('map'), $('bigmap'));
    this.last = {};
  }

  /** Writes only what changed; touching the page every frame costs time. */
  #text(id, value) { if (this.last[id] !== value) { this.last[id] = value; $(id).textContent = value; } }

  update(game, home, yaw, way) {
    const p = game.player;
    this.frame = (this.frame ?? 0) + 1;
    if (this.frame % 3 === 0) this.map.drawSmall(game, home, way);
    if (this.last.kind !== game.kind) { this.last.kind = game.kind; document.body.dataset.kind = game.kind; }
    this.#text('speed', String(Math.round(Math.abs(p.speed) * 3.6)));
    const tank = Math.round(p.tank * 100);
    if (this.last.tank !== tank) { this.last.tank = tank; $('tank').style.transform = `scaleX(${tank / 100})`; document.body.classList.toggle('empty', tank < 2); }
    const charge = p.charge > 1.6 ? 2 : p.charge > 0.7 ? 1 : 0;
    if (this.last.charge !== charge) { this.last.charge = charge; $('boost').dataset.charge = charge; }

    if (game.kind === 'hunt') {
      const carried = game.carried.length;
      this.#text('big', `${game.home}/${STARS}`);
      this.#text('label', 'stars home');
      this.#text('time', game.limit ? clock(game.limit - game.time) : formatTime(game.time).slice(0, -2));
      this.#text('extra', carried ? `On board: ${carried} of ${CARRY}` : 'Sleigh is empty');
      if (way) {
        // The arrow follows the way, not the straight line.
        const { goal, points } = way;
        const next = points.find((q) => Math.hypot(q.x - p.x, q.z - p.z) > 16) ?? goal;
        const turn = Math.atan2(next.x - p.x, next.z - p.z) - yaw;
        $('arrow').style.transform = `rotate(${(-turn * 180) / Math.PI}deg)`;
        this.#text('where', `${goal.state ? 'Nearest star' : 'Village tree'}, ${Math.round(Math.hypot(goal.x - p.x, goal.z - p.z))} m`);
      }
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
      const danger = last && game.place === order.length && left < 260 * PACE;
      if (this.last.danger !== danger) { this.last.danger = danger; document.body.classList.toggle('danger', danger); }
    } else {
      this.#text('big', formatTime(Math.max(0, game.time)).slice(0, -2));
      this.#text('label', '');
      this.#text('time', game.ghost ? `${game.ghost.name ? 'Beat' : 'Best'} ${formatTime(game.ghost.time)}` : 'No best time yet');
      this.#text('extra', game.ghost?.name ? `${game.ghost.name}’s lap` : 'One lap');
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

  /** A finished task stays a little longer than other notes. */
  task(text, paint) {
    const box = $('task-note');
    box.querySelector('b').textContent = `Task done: ${text}`;
    box.querySelector('span').textContent = paint ? `New sleigh colour: ${paint.name}` : '';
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
