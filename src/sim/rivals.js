// The computer drivers. Each has one habit that can be learned and used.

import { clamp } from '../core/math.js';

export const RIVALS = [
  { name: 'Holly', habit: 'wind', text: 'lives in the slipstream' },
  { name: 'Juniper', habit: 'bends', text: 'quick in bends' },
  { name: 'Frost', habit: 'throws', text: 'throws snowballs' },
  { name: 'Ember', habit: 'start', text: 'storms off the line' },
  { name: 'Clove', habit: 'blocks', text: 'blocks the way' },
  { name: 'Birch', habit: 'late', text: 'strong at the end' },
  { name: 'Aster', habit: 'jumps', text: 'loves to jump' },
];
export const NAMES = RIVALS.map((r) => r.name);
export const habitOf = (name) => RIVALS.find((r) => r.name === name)?.habit ?? null;

export const textOf = (name) => RIVALS.find((r) => r.name === name)?.text ?? '';

/** Extra strength of the habit at this moment. */
export function strength(r, race) {
  if (r.habit === 'start') return race.time < 9 ? 0.12 : -0.006;
  if (r.habit === 'late') return -0.025 + 0.065 * clamp(r.dist / race.goal, 0, 1);
  if (r.habit === 'bends') return Math.abs(race.valley.trail(r.dist).k) > 0.011 ? 0.07 : -0.015;
  return r.habit === 'blocks' ? -0.012 : 0;
}

/** Lane of the habit in metres from the middle, or null for the usual one. */
export function lane(r, race) {
  if (r.habit !== 'wind' && r.habit !== 'blocks') return null;
  const [near, far] = r.habit === 'wind' ? [4, 38] : [-16, -2];
  let best = null;
  for (const o of race.racers) {
    const gap = o.dist - r.dist;
    if (o === r || o.out || gap < near || gap > far || (best && Math.abs(gap) > Math.abs(best.dist - r.dist))) continue;
    best = o;
  }
  if (!best) return null;
  const { d } = race.valley.nearest(best.sleigh.x, best.sleigh.z, best.dist % race.valley.length);
  return clamp(d, -5.5, 5.5);
}
