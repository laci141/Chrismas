// Once in a race snow comes down from the side. It covers most of the trail and leaves a lane on the far side.
// Everybody computes it from the place of the leader, so online nothing has to be sent.

import { lerp, smoothstep } from '../core/math.js';
import { PACE } from './sleigh.js';

export const WARN = 3; // seconds from the first rumble until the snow moves
const FALL = 2; // seconds from the top to its lowest point
const REST = 4.5; // seconds it lies on the trail
const MELT = 2.5; // seconds until the trail is free again
export const TOP_SIDE = 50; // metres beside the trail where it breaks loose
export const LANE = -2.2; // it stops here, measured from the middle; beyond is the free lane
export const LONG = 45; // metres of the trail
const EARLY = 125 * PACE; // metres before the place where the leader sets it off
const HELD = 1.5; // seconds somebody who is caught is slowed

export class Avalanche {
  constructor(valley) {
    const { at, side } = valley.plan.slide;
    Object.assign(this, { valley, side, from: at * valley.length, time: null });
  }

  get active() { return this.time !== null && this.time < WARN + FALL + REST + MELT; }

  /** Metres from the middle of the trail to its edge, on its own side. */
  get front() { return lerp(TOP_SIDE, LANE, smoothstep(WARN, WARN + FALL, this.time ?? 0) ** 1.3); }

  /** 1 while it lies there, falling to 0 at the end. */
  get weight() { return this.time === null ? 0 : 1 - smoothstep(WARN + FALL + REST, WARN + FALL + REST + MELT, this.time); }

  /** @param racers all that are still in  @param mine those computed here  @param events gets `slide` and `buried` */
  step(dt, racers, mine, events) {
    if (this.time === null) {
      if (!racers.some((r) => r.dist > this.from - EARLY && r.dist < this.from + LONG)) return;
      this.time = 0;
      events.push({ type: 'slide', side: this.side });
    }
    if (!this.active) return;
    this.time += dt;
    if (this.time < WARN || this.weight < 0.5) return;
    for (const r of mine) {
      if (r.buried || r.dist < this.from || r.dist > this.from + LONG) continue;
      const across = this.valley.nearest(r.sleigh.x, r.sleigh.z, r.dist % this.valley.length);
      if (across.d * this.side < this.front) continue;
      // Carried to the free side and held for a moment, but never out.
      const { h } = this.valley.trail(across.s);
      const push = -this.side * 7 * PACE;
      r.buried = true;
      Object.assign(r.sleigh, { slow: HELD, push: 0, draft: 0, vx: r.sleigh.vx * 0.45 + Math.cos(h) * push, vz: r.sleigh.vz * 0.45 - Math.sin(h) * push });
      events.push({ type: 'buried', racer: r, mine: r.id === 0 });
    }
  }

  /** Side of the trail a careful driver takes, or null while there is nothing to fear. */
  advice(dist) { return this.active && this.weight > 0.5 && dist > this.from - 90 && dist < this.from + LONG ? -this.side * 5.4 : null; }
}
