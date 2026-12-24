// Star hunt: twelve stars have fallen into the valley. Bring them to the village tree. Every star on
// board makes the sleigh heavier and looser, and a hard crash throws one off.

import { createRng } from '../core/math.js';
import { Gifts, unwrap } from './gifts.js';
import { headFor } from './pilot.js';
import { PACE, Sleigh } from './sleigh.js';
import { DROP } from './valley.js';

export const STARS = 12;
export const CARRY = 4;
export const EVENING = 180; // seconds before the race on Christmas Eve
export const CRASH = 11 * PACE; // m/s into something solid

/** Same day, same sky for everybody: 20261224 for 24 December 2026. */
export const daySeed = (date = new Date()) => date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

/** Every star lies on a side path of its own; which ones, and where on them, changes with the day. */
export function scatterStars(valley, seed) {
  const rng = createRng(seed);
  const paths = valley.paths.filter((p) => p.kind === 'side');
  const stars = [];
  const spots = paths.map((p) => [p, 0.42 + rng() * 0.16]);
  // Where there are fewer paths than stars, long ones carry two.
  const long = [...paths].sort((a, b) => b.points.length - a.points.length);
  while (spots.length < STARS) spots.push([long[spots.length - paths.length], 0.2]);
  while (spots.length > STARS) spots.splice(Math.floor(rng() * spots.length), 1);
  spots.forEach(([{ points }, t], id) => { const { x, z } = points[Math.round((points.length - 1) * t)]; stars.push({ id, x, z, y: valley.heightAt(x, z), state: 'fallen' }); });
  return stars;
}

/** Metres of a sensible round trip; the medals are measured with it, so a wide day is not unfair. */
export function parDistance(stars) {
  const left = [...stars];
  let [x, z, on, sum] = [0, 0, 0, 0];
  while (left.length || on) {
    const home = Math.hypot(x, z);
    if (on === CARRY || !left.length) { sum += home; x = z = on = 0; continue; }
    left.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
    const next = left.shift();
    sum += Math.hypot(next.x - x, next.z - z);
    ({ x, z } = next);
    on++;
  }
  return sum;
}

export class Hunt {
  constructor(valley, { seed = daySeed(), limit = null } = {}) {
    this.kind = 'hunt';
    this.valley = valley;
    this.seed = seed;
    this.limit = limit;
    this.stars = scatterStars(valley, seed);
    const par = parDistance(this.stars);
    this.medals = { gold: par / (15.5 * PACE), silver: par / (12 * PACE), bronze: par / (8 * PACE) };
    this.player = new Sleigh(valley).place(0, -35, Math.PI);
    this.sleighs = [this.player];
    this.gifts = new Gifts(valley, { seed, kinds: ['turbo', 'rush'], paths: true });
    this.time = 0;
    this.home = 0;
    this.done = false;
    this.events = [];
  }

  get carried() { return this.stars.filter((s) => s.state === 'carried'); }

  medalFor(time) { return ['gold', 'silver', 'bronze'].find((m) => time <= this.medals[m]) ?? 'finished'; }

  step(dt, input) {
    const p = this.player;
    p.step(dt, input);
    if (this.done) return;
    this.time += dt;
    if (this.limit && this.time >= this.limit) { this.#end(); return; }
    this.gifts.step(dt, [{ sleigh: p }], (gift) => { unwrap(gift.kind, p); this.events.push({ type: 'gift', gift, mine: true }); });
    const carried = this.carried;
    for (const s of this.stars) {
      s.wait = Math.max(0, (s.wait ?? 0) - dt);
      if (s.state !== 'fallen' || s.wait || carried.length >= CARRY || Math.hypot(s.x - p.x, s.z - p.z) > 4.2) continue;
      s.state = 'carried';
      carried.push(s);
      p.tank = Math.min(1, p.tank + 0.3);
      this.events.push({ type: 'pick', star: s, count: carried.length });
    }
    if (p.hit > CRASH && carried.length) {
      const s = carried.pop();
      Object.assign(s, { state: 'fallen', wait: 1.2, ...this.#beside(p) });
      s.y = this.valley.heightAt(s.x, s.z);
      this.events.push({ type: 'spill', star: s });
    }
    if (carried.length && Math.hypot(p.x, p.z) < DROP) {
      for (const s of carried) {
        s.state = 'home';
        s.house = this.home++;
      }
      this.events.push({ type: 'deliver', stars: [...carried], home: this.home });
      p.tank = 1;
      if (this.home === STARS) this.#end();
    }
    p.load = this.carried.length;
  }

  #end() {
    this.done = true;
    this.events.push({ type: 'finish', time: this.time, home: this.home, medal: this.home === STARS ? this.medalFor(this.time) : null });
  }

  /** Back to the nearest point of the trail, for a player who is lost. */
  reset() {
    const p = this.player;
    const at = this.valley.trail(this.valley.nearest(p.x, p.z).s);
    const { tank, load } = p;
    p.place(at.x, at.z, at.h);
    Object.assign(p, { tank, load });
    this.events.push({ type: 'reset' });
  }

  #beside(p) {
    for (let k = 0; k < 24; k++) {
      const a = p.h + Math.PI + (k % 2 ? 1 : -1) * k * 0.26;
      const at = { x: p.x + Math.sin(a) * 9, z: p.z + Math.cos(a) * 9 };
      if (this.valley.free(at.x, at.z, 2.5)) return at;
    }
    return { x: p.x, z: p.z };
  }

  /** Input of a simple player: next star, home when full. */
  auto() {
    const p = this.player;
    const open = this.stars.filter((s) => s.state === 'fallen').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const goal = this.carried.length === CARRY || !open.length ? { x: 0, z: 0 } : open[0];
    return headFor(p, goal.x, goal.z);
  }
}
