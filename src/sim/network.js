// The trail, the side paths and the shortcuts as one net of points, to find the way to a star.

const STEP = 8; // metres between two points

export class Network {
  constructor(valley) {
    this.x = [];
    this.z = [];
    this.next = [];
    const add = (x, z) => { this.x.push(x); this.z.push(z); this.next.push([]); return this.x.length - 1; };
    const link = (a, b) => { const d = Math.hypot(this.x[a] - this.x[b], this.z[a] - this.z[b]); this.next[a].push([b, d]); this.next[b].push([a, d]); };
    const count = Math.round(valley.length / STEP);
    for (let i = 0; i < count; i++) { const p = valley.trail((i / count) * valley.length); add(p.x, p.z); if (i) link(i - 1, i); }
    link(count - 1, 0);
    const onTrail = (p) => this.#near(p.x, p.z, count);
    this.home = add(0, 0);
    for (const path of valley.paths) {
      const every = Math.max(1, Math.round(STEP / path.step));
      let last = onTrail(path.points[0]);
      for (let i = every; i < path.points.length - every / 2; i += every) { const n = add(path.points[i].x, path.points[i].z); link(last, n); last = n; }
      link(last, path.kind === 'cut' ? this.home : onTrail(path.points.at(-1)));
    }
  }

  #near(x, z, count = this.x.length) {
    let best = Infinity;
    let at = 0;
    for (let i = 0; i < count; i++) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < best) { best = d; at = i; } }
    return at;
  }

  /** Way from a place to the goal that is quickest to reach: `{ goal, length, points }`. */
  way(from, goals) {
    const n = this.x.length;
    const far = new Float64Array(n).fill(Infinity);
    const back = new Int32Array(n).fill(-1);
    const done = new Uint8Array(n);
    const start = this.#near(from.x, from.z);
    const ends = goals.map((g) => this.#near(g.x, g.z));
    far[start] = Math.hypot(this.x[start] - from.x, this.z[start] - from.z);
    for (let round = 0; round < n; round++) {
      let at = -1;
      for (let i = 0; i < n; i++) if (!done[i] && (at < 0 || far[i] < far[at])) at = i;
      if (at < 0 || far[at] === Infinity) break;
      done[at] = 1;
      if (ends.includes(at)) {
        const points = [];
        for (let i = at; i >= 0; i = back[i]) points.unshift({ x: this.x[i], z: this.z[i] });
        const goal = goals[ends.indexOf(at)];
        points.push({ x: goal.x, z: goal.z });
        // Do not turn back to a point that already lies behind.
        while (points.length > 2 && Math.hypot(points[1].x - from.x, points[1].z - from.z) < Math.hypot(points[1].x - points[0].x, points[1].z - points[0].z)) points.shift();
        return { goal, length: far[at], points };
      }
      for (const [to, d] of this.next[at]) if (far[at] + d < far[to]) { far[to] = far[at] + d; back[to] = at; }
    }
    return null;
  }
}
