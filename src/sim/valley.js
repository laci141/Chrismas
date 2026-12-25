// The valley: height of the ground, the race trail, the village and everything solid.
// Runs in Node without a browser. Metres; heading h points along (sin h, cos h) in (x, z).

import { clamp, createRng, fbm2, lerp, mod, smoothstep, wrapAngle } from '../core/math.js';

export const CELL = 4;
export const N = 257; // grid points per side
export const HALF = ((N - 1) * CELL) / 2;
export const VILLAGE = 74; // radius of the flat village ground
export const RIM = 424; // where the valley ends
export const TRAIL_HALF = 8; // half width of the groomed trail
export const PATH_HALF = 4.6; // half width of side paths and shortcuts
export const DROP = 13; // radius around the village tree where stars are handed over

/** The valleys. `corners` of the trail; `jumps`, shares of the lap; `shift` moves the pattern of the hills; `slide` is
 *  where the avalanche comes down: share of the lap, side it comes from (+1 left). */
const PLANS = {
  star: {
    corners: [[-60, -116], [60, -120], [168, -172], [262, -120], [252, 0], [312, 95], [245, 200], [122, 168], [36, 232], [-70, 300], [-188, 236], [-172, 122], [-255, 45], [-300, -80], [-206, -168]],
    jumps: [0.2, 0.46, 0.79], shift: [40, 11], slide: { at: 0.618, side: 1 },
  },
  lake: {
    corners: [[-40, -128], [60, -140], [140, -225], [262, -232], [325, -130], [262, -35], [292, 62], [338, 165], [250, 262], [132, 214], [40, 142], [-52, 186], [-128, 296], [-248, 282], [-322, 176], [-246, 72], [-300, -36], [-304, -176], [-196, -262], [-128, -172]],
    jumps: [0.13, 0.45, 0.86], shift: [140, 61], slide: { at: 0.615, side: 1 },
    lake: { x: 286, z: 106, r: 92, y: -6 }, gorge: [0.585, 0.715],
  },
};
export const VALLEYS = Object.keys(PLANS);
// Side paths leave the trail and come back to it: share of the lap, and how far out (+ left) they lead.
const LOOPS = [[0.035, -74], [0.105, 62], [0.17, -58], [0.245, 88], [0.315, -66], [0.385, 72], [0.45, -78], [0.515, -92], [0.585, 70], [0.655, -72], [0.725, 80], [0.79, -64], [0.865, -84], [0.935, 60]];
const CUTS = [0.03, 0.27, 0.52, 0.77]; // share of the lap where shortcuts to the village begin
const DS = 3;

function spline(points) {
  const dense = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[mod(i + k, n)]);
    for (let k = 0; k < 60; k++) {
      const t = k / 60;
      dense.push([0, 1].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3)));
    }
  }
  return dense;
}

export class Valley {
  constructor(id = 'star', seed = 1224) {
    this.id = id in PLANS ? id : 'star';
    this.plan = PLANS[this.id];
    this.lake = this.plan.lake ?? null;
    this.seed = seed;
    this.#layTrail();
    this.#raise();
    this.#layPaths();
    this.cells = new Map();
    this.solids = [];
    this.#build();
    this.#plant();
  }

  #wild(x, z) {
    const r = Math.hypot(x, z);
    const [a, b] = this.plan.shift;
    const hills = (fbm2(x * 0.0085 + a, z * 0.0085 + b, 4) - 0.5) * 46 + (fbm2(x * 0.034, z * 0.034 + 70, 2) - 0.5) * 5;
    const crags = 0.65 + 0.7 * fbm2(x * 0.017 + 5, z * 0.017 + 90, 3);
    return hills * smoothstep(VILLAGE, VILLAGE + 90, r) + smoothstep(RIM - 70, HALF, r) * 92 * crags;
  }

  #layTrail() {
    const dense = spline(this.plan.corners);
    const at = [0];
    for (let i = 1; i <= dense.length; i++) {
      const [a, b] = [dense[i - 1], dense[i % dense.length]];
      at.push(at[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const count = Math.round(at.at(-1) / DS);
    this.length = at.at(-1);
    this.ds = this.length / count;
    this.count = count;
    this.px = new Float32Array(count);
    this.pz = new Float32Array(count);
    this.ph = new Float32Array(count);
    this.pk = new Float32Array(count);
    for (let i = 0, k = 0; i < count; i++) {
      const s = i * this.ds;
      while (at[k + 1] < s) k++;
      const t = (s - at[k]) / (at[k + 1] - at[k]);
      const [a, b] = [dense[k], dense[(k + 1) % dense.length]];
      this.px[i] = lerp(a[0], b[0], t);
      this.pz[i] = lerp(a[1], b[1], t);
    }
    const next = (i) => mod(i, count);
    for (let i = 0; i < count; i++) this.ph[i] = Math.atan2(this.px[next(i + 1)] - this.px[next(i - 1)], this.pz[next(i + 1)] - this.pz[next(i - 1)]);
    for (let i = 0; i < count; i++) this.pk[i] = wrapAngle(this.ph[next(i + 2)] - this.ph[next(i - 2)]) / (4 * this.ds);
    const raw = Array.from(this.px, (x, i) => this.#wild(x, this.pz[i]));
    const reach = Math.round(26 / this.ds);
    this.py = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += raw[next(i + k)];
      this.py[i] = sum / (2 * reach + 1);
    }
    if (this.lake) for (let i = 0; i < count; i++) this.py[i] = lerp(this.lake.y, this.py[i], smoothstep(this.lake.r - 6, this.lake.r + 40, this.shore(this.px[i], this.pz[i])));
    this.jumps = this.plan.jumps.map((share) => share * this.length);
    for (const s of this.jumps) {
      for (let i = 0; i < count; i++) {
        const d = mod(i * this.ds - s + this.length / 2, this.length) - this.length / 2;
        if (d > -26 && d <= 0) this.py[i] += 3.1 * smoothstep(-26, 0, d);
        else if (d > 0 && d < 8) this.py[i] += 3.1 * (1 - smoothstep(0, 8, d));
      }
    }
  }

  #raise() {
    const { count } = this;
    const near = new Float32Array(N * N).fill(1e9);
    const which = new Int32Array(N * N).fill(-1);
    const reach = 40;
    for (let i = 0; i < count; i++) {
      const [x, z] = [this.px[i], this.pz[i]];
      for (let gz = Math.ceil((z - reach + HALF) / CELL); gz <= (z + reach + HALF) / CELL; gz++) {
        for (let gx = Math.ceil((x - reach + HALF) / CELL); gx <= (x + reach + HALF) / CELL; gx++) {
          if (gx < 0 || gz < 0 || gx >= N || gz >= N) continue;
          const d = Math.hypot(gx * CELL - HALF - x, gz * CELL - HALF - z);
          const k = gz * N + gx;
          if (d < near[k]) { near[k] = d; which[k] = i; }
        }
      }
    }
    this.ground = new Float32Array(N * N);
    const { gorge } = this.plan;
    for (let gz = 0; gz < N; gz++) {
      for (let gx = 0; gx < N; gx++) {
        const k = gz * N + gx;
        const [x, z] = [gx * CELL - HALF, gz * CELL - HALF];
        let y = this.#wild(x, z);
        if (which[k] >= 0) {
          const i = which[k];
          const along = (x - this.px[i]) * Math.sin(this.ph[i]) + (z - this.pz[i]) * Math.cos(this.ph[i]);
          const j = mod(i + Math.sign(along), count);
          const road = lerp(this.py[i], this.py[j], clamp(Math.abs(along) / this.ds, 0, 1));
          y = lerp(road, y, smoothstep(TRAIL_HALF + 4, 34, near[k]));
          if (gorge) {
            // Walls of rock on both sides, open at the ends.
            const share = i / count;
            const inside = smoothstep(gorge[0], gorge[0] + 0.025, share) * (1 - smoothstep(gorge[1] - 0.025, gorge[1], share));
            const wall = (15 + 12 * fbm2(x * 0.03 + 9, z * 0.03, 3)) * smoothstep(TRAIL_HALF + 4, TRAIL_HALF + 19, near[k]);
            y = lerp(y, Math.max(y, road + wall), inside);
          }
        }
        if (this.lake) y = lerp(this.lake.y, y, smoothstep(this.lake.r - 6, this.lake.r + 22, this.shore(x, z)));
        this.ground[k] = y;
      }
    }
  }

  /** Side paths and shortcuts, smoothed into the ground that is already there. */
  #layPaths() {
    this.paths = [];
    const add = (kind, points) => { const step = Math.hypot(points[1].x - points[0].x, points[1].z - points[0].z); this.paths.push({ kind, points, step }); };
    for (const [share, want] of LOOPS) {
      const s = share * this.length;
      // Shorter where the full way would run into the village, over the rim, into the trail or another path.
      let best = null;
      for (const sign of [1, -1]) for (let k = 1; k > 0.4; k -= 0.1) {
        const out = want * k * sign;
        const span = 34 + Math.abs(out) * 0.62;
        const points = [];
        const count = Math.round((span * 2 + Math.abs(out) * 1.3) / 2.5);
        const tip = this.trail(s);
        for (let i = 0; i <= count; i++) {
          const t = i / count;
          const p = this.trail(s - span + 2 * span * t);
          const bump = Math.sin(Math.PI * t) ** 2 * out;
          points.push({ x: p.x + Math.cos(tip.h) * bump, z: p.z - Math.sin(tip.h) * bump });
        }
        const inner = points.filter((_, i) => i > count * 0.28 && i < count * 0.72);
        const ok = inner.every((p) => { const r = Math.hypot(p.x, p.z); return r > VILLAGE + 12 && r < RIM - 34 && this.nearest(p.x, p.z).away > TRAIL_HALF + 9; })
          && this.paths.every((o) => inner.every((p) => o.points.every((q) => (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > 190)));
        if (ok && (!best || Math.abs(out) > best.out)) best = { out: Math.abs(out), points };
      }
      if (best) add('side', best.points);
    }
    for (const share of CUTS) {
      // Straight to a gap between two houses, then on towards the tree.
      const p = this.trail(share * this.length);
      const gap = Math.round(Math.atan2(p.x, p.z) / (Math.PI / 6)) * (Math.PI / 6);
      const g = { x: Math.sin(gap) * 62, z: Math.cos(gap) * 62 };
      const count = Math.round(Math.hypot(p.x - g.x, p.z - g.z) / 2.5);
      add('cut', Array.from({ length: count + 1 }, (_, i) => ({ x: lerp(p.x, g.x, i / count), z: lerp(p.z, g.z, i / count) })));
    }
    const before = this.ground.slice();
    const near = new Float32Array(N * N).fill(1e9);
    const level = new Float32Array(N * N);
    for (const { points } of this.paths) {
      const raw = points.map((p) => this.heightAt(p.x, p.z));
      const y = raw.map((_, i) => { let sum = 0; let n = 0; for (let k = -7; k <= 7; k++) if (raw[i + k] !== undefined) { sum += raw[i + k]; n++; } return sum / n; });
      points.forEach((p, i) => {
        for (let gz = Math.ceil((p.z - 14 + HALF) / CELL); gz <= (p.z + 14 + HALF) / CELL; gz++) for (let gx = Math.ceil((p.x - 14 + HALF) / CELL); gx <= (p.x + 14 + HALF) / CELL; gx++) {
          const k = gz * N + gx;
          const d = Math.hypot(gx * CELL - HALF - p.x, gz * CELL - HALF - p.z);
          if (d < near[k]) { near[k] = d; level[k] = y[i]; }
        }
      });
    }
    for (let k = 0; k < near.length; k++) {
      if (near[k] > 14) continue;
      const [x, z] = [(k % N) * CELL - HALF, Math.floor(k / N) * CELL - HALF];
      const share = (1 - smoothstep(PATH_HALF + 1, 14, near[k])) * smoothstep(TRAIL_HALF + 4, TRAIL_HALF + 14, this.nearest(x, z).away);
      this.ground[k] = lerp(before[k], level[k], share);
    }
  }

  /** Metres to the middle of the nearest side path or shortcut. */
  pathAway(x, z) {
    let best = 1e9;
    for (const { points } of this.paths) for (const p of points) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d; }
    return Math.sqrt(best);
  }

  /** Distance from the middle of a prepared way, measured as if it were the trail. */
  offTrail(x, z) { return Math.min(this.nearest(x, z).away, this.pathAway(x, z) + TRAIL_HALF - PATH_HALF); }

  /** Height of the ground, on exactly the same triangles as the drawn mesh. */
  heightAt(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001);
    const fz = clamp((z + HALF) / CELL, 0, N - 1.001);
    const [ix, iz] = [Math.floor(fx), Math.floor(fz)];
    const [u, v] = [fx - ix, fz - iz];
    const k = iz * N + ix;
    const g = this.ground;
    return u + v <= 1
      ? g[k] + (g[k + 1] - g[k]) * u + (g[k + N] - g[k]) * v
      : g[k + N + 1] + (g[k + N] - g[k + N + 1]) * (1 - u) + (g[k + 1] - g[k + N + 1]) * (1 - v);
  }

  slopeAt(x, z, d = 3) {
    return [(this.heightAt(x + d, z) - this.heightAt(x - d, z)) / (2 * d), (this.heightAt(x, z + d) - this.heightAt(x, z - d)) / (2 * d)];
  }

  /** Point on the trail: s metres along, d metres to the left. */
  trail(s, d = 0) {
    const f = mod(s, this.length) / this.ds;
    const i = Math.floor(f) % this.count;
    const j = (i + 1) % this.count;
    const t = f - Math.floor(f);
    const h = this.ph[i] + wrapAngle(this.ph[j] - this.ph[i]) * t;
    return { x: lerp(this.px[i], this.px[j], t) + Math.cos(h) * d, z: lerp(this.pz[i], this.pz[j], t) - Math.sin(h) * d, h, k: lerp(this.pk[i], this.pk[j], t) };
  }

  /** Nearest trail position. With `from` only about 40 m either way are searched, so nobody can skip a loop. */
  nearest(x, z, from = null) {
    let best = 1e9;
    let at = 0;
    const [a, b] = from === null ? [0, this.count] : [Math.floor(from / this.ds) - 14, Math.floor(from / this.ds) + 15];
    for (let i = a; i < b; i++) {
      const k = mod(i, this.count);
      const d = (this.px[k] - x) ** 2 + (this.pz[k] - z) ** 2;
      if (d < best) { best = d; at = k; }
    }
    const h = this.ph[at];
    const along = clamp((x - this.px[at]) * Math.sin(h) + (z - this.pz[at]) * Math.cos(h), -this.ds, this.ds);
    return { s: mod(at * this.ds + along, this.length), d: (x - this.px[at]) * Math.cos(h) - (z - this.pz[at]) * Math.sin(h), away: Math.sqrt(best) };
  }

  /** Metres to the middle of the lake. */
  shore(x, z) { return this.lake ? Math.hypot(x - this.lake.x, z - this.lake.z) : Infinity; }

  /** Is there ice under the runners? */
  icy(x, z) { return this.lake !== null && this.shore(x, z) < this.lake.r - 6; }

  addSolid(x, z, r, soft = false) {
    const solid = { x, z, r, soft };
    this.solids.push(solid);
    const key = Math.floor(x / 16) * 1000 + Math.floor(z / 16);
    if (!this.cells.has(key)) this.cells.set(key, []);
    this.cells.get(key).push(solid);
  }

  /** Calls `visit` for every solid closer than about 16 m. */
  around(x, z, visit) {
    const [cx, cz] = [Math.floor(x / 16), Math.floor(z / 16)];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const solid of this.cells.get((cx + a) * 1000 + cz + b) ?? []) visit(solid);
  }

  free(x, z, room) {
    let ok = true;
    this.around(x, z, (s) => { if (Math.hypot(s.x - x, s.z - z) < s.r + room) ok = false; });
    return ok;
  }

  #build() {
    this.houses = [];
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      const r = 43 + (i % 3) * 3;
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      const h = a + Math.PI; // the front looks at the tree
      this.houses.push({ x, z, h, kind: (i * 3 + Math.floor(i / 4)) % 4 });
      for (const side of [-2.6, 0, 2.6]) for (const deep of [2.6, 7.4]) this.addSolid(x - Math.sin(h) * deep + Math.cos(h) * side, z - Math.cos(h) * deep - Math.sin(h) * side, 2.9);
    }
    this.addSolid(0, 0, 4);
    // Market stalls in front of every second house, open towards the tree.
    this.stalls = this.houses.filter((_, i) => i % 2 === 0).map((h) => {
      const k = 26 / Math.hypot(h.x, h.z);
      const at = { x: h.x * k, z: h.z * k, h: h.h };
      for (const side of [-1.2, 1.2]) this.addSolid(at.x + Math.cos(at.h) * side, at.z - Math.sin(at.h) * side, 1.3);
      return at;
    });
  }

  #plant() {
    const rng = createRng(this.seed);
    this.rocks = [];
    for (let tries = 0; tries < 4000 && this.rocks.length < 90; tries++) {
      const a = rng() * Math.PI * 2;
      const r = VILLAGE + 20 + Math.sqrt(rng()) * (RIM - 10 - VILLAGE);
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      const size = 1 + rng() ** 2 * 2.6;
      if (this.nearest(x, z).away < TRAIL_HALF + 6 + size || this.pathAway(x, z) < PATH_HALF + 2.5 + size || !this.free(x, z, size + 3) || this.shore(x, z) < (this.lake?.r ?? 0) + 6) continue;
      // On a slope a boulder lies as deep as its lower edge, otherwise it would hang in the air there.
      let y = Infinity;
      for (let k = 0; k < 8; k++) y = Math.min(y, this.heightAt(x + Math.sin(k * 0.785) * size * 0.75, z + Math.cos(k * 0.785) * size * 0.75));
      this.rocks.push({ x, z, y, size, turn: rng() * Math.PI * 2 });
      this.addSolid(x, z, size * 0.92);
    }
    this.trees = [];
    for (let tries = 0; tries < 14000 && this.trees.length < 1700; tries++) {
      const a = rng() * Math.PI * 2;
      const r = VILLAGE + 6 + Math.sqrt(rng()) * (RIM + 30 - VILLAGE);
      const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
      const wood = fbm2(x * 0.016 + 3, z * 0.016 + 8, 3);
      const near = this.nearest(x, z).away;
      const [sx, sz] = this.slopeAt(x, z);
      if (near < TRAIL_HALF + 5 || this.pathAway(x, z) < PATH_HALF + 2.6 || Math.hypot(sx, sz) > 1 || this.shore(x, z) < (this.lake?.r ?? 0) + 8 || wood < (near < 30 ? 0.36 : 0.47) || !this.free(x, z, 3.4)) continue;
      const pine = rng() < 0.2;
      const scale = 0.6 + rng() * 0.75;
      this.trees.push({ x, z, y: this.heightAt(x, z), scale, turn: rng() * Math.PI * 2, pine, tone: 0.86 + rng() * 0.2 });
      this.addSolid(x, z, 0.35 + 0.35 * scale);
    }
  }
}
