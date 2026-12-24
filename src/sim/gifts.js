// Presents on the trail. Whoever drives through one gets what is inside at once.
//   turbo  a full tank        rush  three seconds of speed        snowball  slows the sleigh in front

import { createRng } from '../core/math.js';

const ROWS = 6; // per lap, three presents side by side
const LANES = [-4.6, 0, 4.6];
const BACK = 8; // seconds until a present lies there again
export const RUSH = 3;
export const SLOW = 1.7; // seconds a snowball holds a sleigh up
const REACH = 130; // metres a snowball flies
const PEACE = 7; // seconds after a hit in which nothing hits again

export class Gifts {
  constructor(valley, { kinds = ['turbo', 'rush', 'snowball'], seed = 24 } = {}) {
    const rng = createRng(seed);
    this.list = [];
    for (let row = 0; row < ROWS; row++) {
      const s = ((row + 0.62) / ROWS) * valley.length;
      const first = Math.floor(rng() * kinds.length);
      LANES.forEach((lane, i) => {
        const { x, z, h } = valley.trail(s, lane);
        this.list.push({ id: this.list.length, x, z, h, y: valley.heightAt(x, z), kind: kinds[(first + i) % kinds.length], wait: 0 });
      });
    }
  }

  /** Calls `take(gift, racer)` for every present somebody drives through. */
  step(dt, racers, take) {
    for (const g of this.list) {
      if (g.wait > 0) { g.wait -= dt; continue; }
      const by = racers.find(({ sleigh: s }) => Math.hypot(s.x + Math.sin(s.h) * 2 - g.x, s.z + Math.cos(s.h) * 2 - g.z) < 2.3 && s.y - g.y < 2.5);
      if (by) { g.wait = BACK; take(g, by); }
    }
  }

  take(id) { if (this.list[id]) this.list[id].wait = BACK; }
}

/** What is inside goes to the sleigh. A snowball needs a target; without one the tank gets a part. */
export function unwrap(kind, sleigh) {
  if (kind === 'turbo') sleigh.tank = 1;
  else if (kind === 'rush') sleigh.push = Math.max(sleigh.push, RUSH);
  else sleigh.tank = Math.min(1, sleigh.tank + 0.4);
}

/** Next sleigh in front that can be reached. `order` has the racers in the race, best first. */
export function targetOf(racer, order) {
  const ahead = order[order.indexOf(racer) - 1];
  return ahead && ahead.time === null && ahead.dist - racer.dist < REACH ? ahead : null;
}

/** Snowballs in the air, from one racer to another. */
export class Snowballs {
  constructor() { this.list = []; }

  throw(from, to) {
    const { x, y, z } = from.sleigh;
    const far = Math.hypot(to.sleigh.x - x, to.sleigh.z - z);
    this.list.push({ x, y: y + 1.5, z, to, t: 0, time: 0.35 + far / 75, high: 1.5 + far * 0.06 });
  }

  step(dt, land) {
    for (const b of this.list) if ((b.t += dt) >= b.time) land(b.to);
    this.list = this.list.filter((b) => b.t < b.time);
  }
}

/** The hit itself. Returns false while the sleigh still has its peace. */
export function strike(sleigh) {
  if (sleigh.peace > 0) return false;
  Object.assign(sleigh, { slow: SLOW, push: 0, peace: PEACE });
  return true;
}
