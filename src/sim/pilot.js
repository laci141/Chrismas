// Drives a sleigh along the trail with the same controls a player has.

import { clamp, mod, wrapAngle } from '../core/math.js';
import { PACE } from './sleigh.js';
import { TRAIL_HALF } from './valley.js';

export function followTrail(sleigh, s, lane, temper = 1) {
  const { valley } = sleigh;
  const v = Math.max(0, sleigh.speed);
  const goal = valley.trail(s + 9 + v * 0.55, lane);
  const turn = wrapAngle(Math.atan2(goal.x - sleigh.x, goal.z - sleigh.z) - sleigh.h);
  let bend = 0;
  for (let k = 8; k < 12 + v * 1.3; k += 6) bend = Math.max(bend, Math.abs(valley.trail(s + k).k));
  const limit = (1.24 * temper) / Math.max(bend, 0.004);
  return {
    steer: clamp(turn * 2.6, -1, 1),
    gas: v < limit ? 1 : 0,
    brake: v > limit * 1.2 ? 1 : 0,
    drift: false,
    boost: sleigh.tank > 0.3 && bend < 0.012 && Math.abs(turn) < 0.15 && v < limit,
  };
}

/** Help for thumbs in a race: while nobody steers, the reindeer follow the trail. It never works against a wish. */
export function steady(sleigh, s, wish) {
  if (Math.abs(wish.steer) > 0.1 || wish.drift || sleigh.air > 0 || sleigh.away > TRAIL_HALF + 2 || sleigh.speed < 3 * PACE) return wish;
  const { valley } = sleigh;
  const v = sleigh.speed;
  const goal = valley.trail(mod(s + 8 + v * 0.5, valley.length), clamp(valley.nearest(sleigh.x, sleigh.z, s).d, -TRAIL_HALF * 0.7, TRAIL_HALF * 0.7));
  const turn = wrapAngle(Math.atan2(goal.x - sleigh.x, goal.z - sleigh.z) - sleigh.h);
  // Somebody who points well away from the trail wants to leave it.
  return Math.abs(turn) > 0.7 ? wish : { ...wish, steer: clamp(turn * 1.8, -0.55, 0.55) };
}

/** Heads straight for a point and steers around trees. Used by the tests and the picture behind the menu. */
export function headFor(sleigh, x, z) {
  const straight = Math.atan2(x - sleigh.x, z - sleigh.z);
  let best = 1e9;
  let way = straight;
  for (let k = -8; k <= 8; k++) {
    const h = straight + k * 0.17;
    let cost = Math.abs(k) * 0.16 + Math.abs(wrapAngle(h - sleigh.h)) * 0.25;
    for (const d of [5, 9, 14, 20]) {
      if (d > Math.hypot(x - sleigh.x, z - sleigh.z)) break;
      if (!sleigh.valley.free(sleigh.x + Math.sin(h) * d, sleigh.z + Math.cos(h) * d, 2.4)) cost += 26 / d;
    }
    if (cost < best) { best = cost; way = h; }
  }
  const turn = wrapAngle(way - sleigh.h);
  const far = Math.hypot(x - sleigh.x, z - sleigh.z);
  const slow = Math.abs(turn) > 0.9 && sleigh.speed > 9 * PACE;
  // Against a tree: back off for a moment while turning.
  sleigh.stuck = Math.abs(sleigh.speed) < 1.2 * PACE ? (sleigh.stuck ?? 0) + 1 : Math.max(0, (sleigh.stuck ?? 0) - 1);
  if (sleigh.stuck > 90) { sleigh.back = 130; sleigh.side = -(sleigh.side ?? 1); }
  if (sleigh.back > 0) { sleigh.back--; sleigh.stuck = 0; return { steer: 0.8 * sleigh.side, gas: 0, brake: 1, drift: false, boost: false }; }
  return { steer: clamp(turn * 2.4, -1, 1), gas: slow || (far < 22 && sleigh.speed > 14 * PACE) ? 0 : 1, brake: slow ? 1 : 0, drift: false, boost: false };
}
