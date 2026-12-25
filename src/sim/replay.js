// Sleighs of other people: what is sent of a sleigh, and how it is shown a moment late, so that it moves smoothly.

import { lerp, lerpAngle, wrapAngle } from '../core/math.js';

const LATE = 0.14; // seconds behind the last message
export const EVERY = 1 / 12; // seconds between two messages
export const round = (v) => Math.round(v * 100) / 100;

export const pack = ({ sleigh: s, dist }) => [s.x, s.y, s.z, s.h, s.vx, s.vz, s.steer, s.slip, dist].map(round).concat((s.boosting || s.push > 0 ? 1 : 0) + (s.air > 0 ? 2 : 0));

/** Keeps news of a racer; anything malformed is dropped. */
export function note(r, s, clock) {
  if (s?.length !== 10 || !s.every(Number.isFinite)) return;
  r.past.push({ at: clock, s });
  if (r.past.length > 12) r.past.shift();
  r.dist = s[8];
}

/** Moves the sleigh of a racer to where it was a moment ago. */
export function replay(r, clock, dt, valley) {
  const { past, sleigh } = r;
  if (!past.length) return;
  const now = clock - LATE;
  while (past.length > 2 && past[1].at <= now) past.shift();
  const [a, b] = [past[0], past[1] ?? past[0]];
  const span = b.at - a.at;
  const t = span > 0.001 ? Math.max(0, (now - a.at) / span) : 1;
  const inside = Math.min(1, t);
  // Without news a sleigh glides on for a quarter of a second.
  const more = Math.min(0.25, Math.max(0, now - b.at));
  const at = (k) => lerp(a.s[k], b.s[k], inside);
  const [x, z] = [at(0) + b.s[4] * more, at(2) + b.s[5] * more];
  // Where messages came late, the way back is made softly.
  const soft = Math.hypot(x - sleigh.x, z - sleigh.z) > 12 ? 1 : 1 - Math.exp(-18 * dt);
  const flying = (b.s[9] & 2) > 0;
  Object.assign(sleigh, {
    x: lerp(sleigh.x, x, soft), z: lerp(sleigh.z, z, soft), h: wrapAngle(lerpAngle(sleigh.h, lerpAngle(a.s[3], b.s[3], inside), soft)),
    vx: at(4), vz: at(5), steer: at(6), slip: at(7), push: b.s[9] & 1 ? 0.1 : 0, air: flying ? 0.2 : 0,
  });
  sleigh.y = flying ? lerp(sleigh.y, at(1), soft) : valley.heightAt(sleigh.x, sleigh.z);
}
