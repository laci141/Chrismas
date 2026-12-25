// Races on the trail. Knockout: eight sleighs, one lap, at every gate the last one is out and three
// reach the finish. Ghost run: one lap alone against your own best drive.

import { clamp, createRng, mod } from '../core/math.js';
import { Gifts, Snowballs, strike, targetOf, unwrap } from './gifts.js';
import { Avalanche } from './avalanche.js';
import { followTrail } from './pilot.js';
import { habitOf, lane as habitLane, NAMES, strength } from './rivals.js';
import { collide, PACE, REST, Sleigh } from './sleigh.js';

export const LAPS = 1;
export const GATES = 6; // per lap; the first one is the start
export const FIELD = 8;
/** Slipstream: metres behind another sleigh, metres to the side, seconds to fill and to fade. */
const DRAFT = { near: 4, far: 20, side: 2.6, fill: 0.9, fade: 1.3 };
const GRID = 4; // place at the start, counted from 0; from the back the short race would be harder than it says

/** What the stars brought home on Christmas Eve are worth at the start of the race. */
export const headStart = (home) => ({ slot: Math.max(0, FIELD - 1 - Math.floor((home * (FIELD - 1)) / 10)), tank: Math.min(1, 0.2 + home * 0.08) });
export const RATE = 0.125; // seconds between two ghost samples
export const LEVELS = { relaxed: [0.80, 0.90], keen: [0.89, 0.96], fierce: [0.97, 1.045] };

export class Race {
  constructor(valley, { solo = false, level = 'keen', ghost = null, tank = 0.4, slot = GRID, seed = 7 } = {}) {
    this.kind = solo ? 'ghost' : 'race';
    this.valley = valley;
    this.laps = solo ? 1 : LAPS;
    this.goal = this.laps * valley.length;
    this.ghost = ghost;
    this.trace = [];
    this.events = [];
    this.time = -3.2;
    this.done = false;
    this.cut = 1;
    const rng = createRng(seed);
    const count = solo ? 1 : FIELD;
    const [slow, quick] = LEVELS[level];
    // Who is quick changes from race to race; the habits stay.
    const rank = NAMES.map((_, i) => i);
    for (let i = rank.length - 1; i > 0; i--) { const k = Math.floor(rng() * (i + 1)); [rank[i], rank[k]] = [rank[k], rank[i]]; }
    this.racers = Array.from({ length: count }, (_, i) => {
      // Rivals fill the grid from the back, the quickest in front; the player has a place of their own.
      const place = count - 1 - (rank[i] ?? 0);
      const at0 = solo ? 0 : i === count - 1 ? slot : place - (place <= slot ? 1 : 0);
      const s = -6 - at0 * 5.5;
      const lane = solo ? 0 : at0 % 2 ? 3.4 : -3.4;
      const at = valley.trail(s, lane);
      const sleigh = new Sleigh(valley).place(at.x, at.z, at.h);
      const me = i === count - 1 ? 0 : i + 1;
      if (me) Object.assign(sleigh, { power: slow + (quick - slow) * (rank[i] / (count - 2)) });
      else sleigh.tank = tank;
      return { id: me, name: me ? NAMES[me - 1] : 'You', habit: me ? habitOf(NAMES[me - 1]) : null, careful: rng() < 0.7, sleigh, dist: s, lane: lane, base: (rng() - 0.5) * 9, phase: rng() * 9, lost: 0, out: false, time: null, temper: 0.93 + rng() * 0.12 };
    }).sort((a, b) => a.id - b.id);
    this.player = this.racers[0].sleigh;
    this.sleighs = this.racers.map((r) => r.sleigh);
    this.shards = [];
    for (let s = 90; s < valley.length - 40; s += 118) {
      const side = (rng() - 0.5) * 9;
      for (let k = 0; k < 3; k++) {
        const p = valley.trail(s + k * 7, side);
        this.shards.push({ x: p.x, z: p.z, y: valley.heightAt(p.x, p.z), wait: 0 });
      }
    }
    if (solo) this.player.tank = 0.4;
    // Alone there is nobody to throw at.
    this.gifts = new Gifts(valley, { seed, kinds: solo ? ['turbo', 'rush'] : undefined });
    this.balls = new Snowballs();
    this.avalanche = solo ? null : new Avalanche(valley);
  }

  /** Racers still in, best first. */
  get order() { return this.racers.filter((r) => !r.out).sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.dist - a.dist); }

  get place() { return this.order.findIndex((r) => r.id === 0) + 1; }

  /** Gates where somebody is dropped. */
  get gates() { return this.laps * GATES - 1; }

  /** Distance from the start where the next racer is dropped, or the finish. */
  get nextGate() { return this.kind === 'race' && this.cut < this.laps * GATES ? (this.cut * this.valley.length) / GATES : this.goal; }

  step(dt, input) {
    const before = this.time;
    this.time += dt;
    const start = before < 0 && this.time >= 0;
    if (Math.ceil(before) !== Math.ceil(this.time) && this.time < 0) this.events.push({ type: 'count', n: Math.ceil(-this.time) });
    if (start) this.events.push({ type: 'go' });
    const me = this.racers[0];
    for (const r of this.racers) {
      if (r.out) continue;
      let wish = REST;
      if (this.time >= 0) wish = r.id || r.time !== null ? this._rival(r, me) : input;
      r.sleigh.step(dt, wish);
      this._follow(r, dt);
    }
    const live = this.racers.filter((r) => !r.out);
    for (let i = 0; i < live.length; i++) for (let k = i + 1; k < live.length; k++) {
      const force = collide(live[i].sleigh, live[k].sleigh);
      if (force > 3 * PACE && live[i].id === 0) this.events.push({ type: 'nudge', force });
    }
    this._winds(dt, live);
    this.avalanche?.step(dt, live, live, this.events);
    this._shards(dt, live);
    this._presents(dt, live);
    if (this.done) return;
    if (this.kind === 'race') this._gates();
    else this._record();
    for (const r of live) {
      if (r.time !== null || r.dist < this.goal) continue;
      r.time = this.time;
      if (r.id === 0) this._end(this.order.findIndex((o) => o.id === 0) + 1);
    }
  }

  _rival(r, me) {
    const usual = clamp(r.base + Math.sin(r.dist * 0.013 + r.phase) * 2.4, -5.5, 5.5);
    r.look = (r.look ?? 0) + 1;
    if (r.habit && r.look % 12 === 1) r.wish = habitLane(r, this); // ten times a second is enough
    const lane = (r.careful ? this.avalanche?.advice(r.dist) : null) ?? this._around(r) ?? r.wish ?? usual;
    r.lane += (lane - r.lane) * (r.pass ? 0.03 : 0.01);
    if (r.habit === 'jumps' && r.sleigh.clean) r.sleigh.push = Math.max(r.sleigh.push, 1.1);
    // A little help for those behind the player, a little less haste for those far in front.
    const gap = clamp((me.dist - r.dist) / (260 * PACE), -0.055, 0.045);
    r.base0 ??= r.sleigh.power;
    r.sleigh.power = r.base0 + (r.id ? gap : 0) + strength(r, this);
    return followTrail(r.sleigh, mod(r.dist, this.valley.length), r.lane, r.temper);
  }

  /** Lane beside a much slower sleigh in front, so that nobody drives into one that stands. */
  _around(r) {
    if (r.look % 6 === 0) {
      const v = r.sleigh.speed;
      const o = this.racers.find((q) => q !== r && !q.out && q.dist > r.dist && q.dist - r.dist < 7 + v * 1.3 && v - q.sleigh.speed > 5 * PACE);
      const { d } = o ? this.valley.nearest(o.sleigh.x, o.sleigh.z, mod(o.dist, this.valley.length)) : { d: 0 };
      r.pass = !o || Math.abs(d - r.lane) > 4.5 ? null : clamp(d + (d > r.lane || d > 2.5 ? -4.6 : 4.6), -6, 6);
    }
    return r.pass ?? null;
  }

  _follow(r, dt) {
    const { length } = this.valley;
    const s = mod(r.dist, length);
    const at = this.valley.nearest(r.sleigh.x, r.sleigh.z, s);
    if (at.away < 30) {
      r.dist += mod(at.s - s + length / 2, length) - length / 2;
      const stuck = this.time > 1 && Math.abs(r.sleigh.speed) < 1.5 * PACE && r.id > 0;
      r.lost = stuck ? r.lost + dt : 0;
    } else r.lost += dt;
    if (r.lost > 2.2) this.reset(r);
  }

  /** Back onto the trail where it was left. */
  reset(r = this.racers[0]) {
    const at = this.valley.trail(r.dist, clamp(r.lane ?? 0, -3, 3));
    const { tank, power } = r.sleigh;
    r.sleigh.place(at.x, at.z, at.h);
    Object.assign(r.sleigh, { tank, power, vx: Math.sin(at.h) * 8 * PACE, vz: Math.cos(at.h) * 8 * PACE });
    r.lost = 0;
    if (r.id === 0) this.events.push({ type: 'reset' });
  }

  /** Whoever drives close behind another sleigh gets faster and keeps the swing for a moment, enough to pull out and pass. */
  _winds(dt, live) {
    if (this.time < 0) return;
    for (const r of live) {
      const q = r.sleigh;
      const [sin, cos] = [Math.sin(q.h), Math.cos(q.h)];
      const lead = q.speed > 9 * PACE ? this.racers.find((o) => {
        if (o === r || o.out) return false;
        const [dx, dz] = [o.sleigh.x - q.x, o.sleigh.z - q.z];
        const ahead = dx * sin + dz * cos;
        return ahead > DRAFT.near && ahead < DRAFT.far && Math.abs(dx * cos - dz * sin) < DRAFT.side && o.sleigh.speed > 9 * PACE;
      }) : null;
      r.lead = lead ?? null;
      const before = q.draft;
      q.draft = clamp(before + (lead ? dt / DRAFT.fill : -dt / DRAFT.fade), 0, 1);
      if (r.id === 0 && before < 0.6 && q.draft >= 0.6) this.events.push({ type: 'wind', name: lead?.name });
    }
  }

  /** The player is the last one and the gate is near: the sleigh to pass, or null. */
  get chase() {
    const { order } = this;
    if (this.kind !== 'race' || order.length < 4 || this.time < 0 || this.racers[0].out || this.place !== order.length) return null;
    return this.nextGate - this.racers[0].dist < 130 * PACE ? order.at(-2) : null;
  }

  _shards(dt, live) {
    for (const c of this.shards) {
      c.wait = Math.max(0, c.wait - dt);
      if (c.wait) continue;
      const by = live.find((r) => Math.hypot(r.sleigh.x - c.x, r.sleigh.z - c.z) < 2.5 && r.sleigh.y - c.y < 2.5);
      if (!by) continue;
      c.wait = 5;
      by.sleigh.tank = Math.min(1, by.sleigh.tank + 0.13);
      if (by.id === 0) this.events.push({ type: 'shard' });
    }
  }

  _presents(dt, live) {
    this.gifts.step(dt, live, (g, r) => {
      const target = g.kind === 'snowball' || r.habit === 'throws' ? targetOf(r, this.order) : null;
      if (target) this._throw(r, target); else unwrap(g.kind, r.sleigh);
      this._taken(g, r, Boolean(target));
    });
    this.balls.step(dt, (r) => this._land(r));
  }

  _taken(g, r, thrown) { this.events.push({ type: 'gift', gift: g, mine: r.id === 0, thrown }); }

  _throw(from, to) { this.balls.throw(from, to); }

  _land(r) { if (!r.out && strike(r.sleigh)) this.events.push({ type: 'splat', racer: r, mine: r.id === 0 }); }

  _gates() {
    if (this.cut >= this.laps * GATES) return;
    const live = this.racers.filter((r) => !r.out);
    const late = live.filter((r) => r.dist < this.nextGate);
    if (late.length > 1) return;
    const last = late[0] ?? live.sort((a, b) => a.dist - b.dist)[0];
    this.cut++;
    last.out = true;
    last.place = live.length;
    this.events.push({ type: 'out', id: last.id, name: last.name, left: live.length - 1 });
    if (last.id === 0) this._end(live.length);
  }

  _record() {
    if (this.time < 0) return;
    while (this.trace.length * RATE <= this.time) {
      const p = this.player;
      this.trace.push([p.x, p.y, p.z, p.h].map((v) => Math.round(v * 100) / 100));
    }
  }

  ghostAt(time = this.time) {
    const g = this.ghost?.trace;
    if (!g?.length) return null;
    const f = clamp(time / RATE, 0, g.length - 1);
    const i = Math.min(Math.floor(f), g.length - 2);
    if (i < 0) return g[0];
    const t = f - i;
    const turn = Math.atan2(Math.sin(g[i + 1][3] - g[i][3]), Math.cos(g[i + 1][3] - g[i][3]));
    return [0, 1, 2].map((k) => g[i][k] + (g[i + 1][k] - g[i][k]) * t).concat(g[i][3] + turn * t);
  }

  _end(place) {
    this.done = true;
    const me = this.racers[0];
    const better = this.kind === 'ghost' && (!this.ghost || this.time < this.ghost.time);
    this.events.push({ type: 'finish', place, time: this.time, reached: me.time !== null, better, close: me.time !== null && this.kind === 'race' ? this.#closest(me) : null });
  }

  /** The racer nearest to the player at the finish; `gap` in seconds, positive when the player was ahead. */
  #closest(me) {
    let best = null;
    for (const r of this.racers) {
      if (r === me || r.out) continue;
      const gap = r.time !== null ? r.time - me.time : (me.dist - r.dist) / Math.max(4, r.sleigh.speed);
      if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { name: r.name, id: r.id, gap };
    }
    return best;
  }

  auto() { return followTrail(this.player, mod(this.racers[0].dist, this.valley.length), this.avalanche?.advice(this.racers[0].dist) ?? 0, 1.05); }
}
