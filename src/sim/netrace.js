// Knockout race over the network. Everybody computes their own sleigh. The host also drives the empty
// places and decides who is out. Sleighs of others are shown a moment late, so that they move smoothly.

import { createRng, lerp, lerpAngle, wrapAngle } from '../core/math.js';
import { FIELD, GATES, LEVELS, Race } from './race.js';
import { habitOf, NAMES } from './rivals.js';
import { PACE, collide, REST } from './sleigh.js';

const LATE = 0.14; // seconds behind the last message
const EVERY = 1 / 12; // seconds between two messages
const round = (v) => Math.round(v * 100) / 100;

export class NetRace extends Race {
  /** @param people name for every taken seat, from seat 0   @param send passes a message to the others */
  constructor(valley, { people, seat, seed, level, host, send }) {
    super(valley, { level, seed });
    this.online = true;
    this.host = host;
    this.send = send;
    this.clock = 0;
    this.wait = 0;
    // Everything below comes from the seed, so all players get the same field.
    const rng = createRng(seed);
    const grid = Array.from({ length: FIELD }, (_, i) => i);
    for (let i = FIELD - 1; i > 0; i--) { const k = Math.floor(rng() * (i + 1)); [grid[i], grid[k]] = [grid[k], grid[i]]; }
    const [slow, quick] = LEVELS[level];
    const traits = grid.map((slot, s) => ({ slot, name: people[s] ?? NAMES[s - 1] ?? 'Aster', human: s < people.length, power: slow + (quick - slow) * rng(), base: (rng() - 0.5) * 9, phase: rng() * 9, temper: 0.93 + rng() * 0.12, careful: rng() < 0.7, habit: s < people.length ? null : habitOf(NAMES[s - 1]) }));
    const seats = [seat, ...grid.keys()].filter((s, i) => i === 0 || s !== seat);
    this.racers.forEach((r, i) => {
      const { slot, power, ...t } = traits[seats[i]];
      const s = -6 - slot * 5.5;
      const lane = slot % 2 ? 3.4 : -3.4;
      const at = valley.trail(s, lane);
      r.sleigh.place(at.x, at.z, at.h);
      r.sleigh.power = t.human ? 1 : power;
      Object.assign(r, t, { seat: seats[i], dist: s, lane, base0: power, past: [] });
    });
  }

  bySeat(seat) { return this.racers.find((r) => r.seat === seat); }

  #mine(r) { return r.id === 0 || (this.host && !r.human); }

  step(dt, input) {
    const before = this.time;
    this.time += dt;
    this.clock += dt;
    if (Math.ceil(before) !== Math.ceil(this.time) && this.time < 0) this.events.push({ type: 'count', n: Math.ceil(-this.time) });
    if (before < 0 && this.time >= 0) this.events.push({ type: 'go' });
    for (const r of this.racers) {
      if (r.out) continue;
      if (!this.#mine(r)) { this.#replay(r, dt); continue; }
      const wish = this.time < 0 ? REST : r.id === 0 ? input : this._rival(r, r);
      r.sleigh.step(dt, wish);
      this._follow(r, dt);
    }
    const live = this.racers.filter((r) => !r.out);
    for (let i = 0; i < live.length; i++) for (let k = i + 1; k < live.length; k++) {
      const [a, b] = [live[i], live[k]];
      const [mineA, mineB] = [this.#mine(a), this.#mine(b)];
      const force = mineA && mineB ? collide(a.sleigh, b.sleigh) : mineA ? collide(a.sleigh, b.sleigh, true) : mineB ? collide(b.sleigh, a.sleigh, true) : 0;
      if (force > 3 * PACE && a.id === 0) this.events.push({ type: 'nudge', force });
    }
    this._winds(dt, live.filter((r) => this.#mine(r)));
    this.avalanche.step(dt, live, live.filter((r) => this.#mine(r)), this.events);
    this._shards(dt, live.filter((r) => this.#mine(r)));
    this._presents(dt, live.filter((r) => this.#mine(r)));
    if (this.host) this.#judge(live);
    for (const r of live) {
      if (r.time !== null || r.dist < this.goal || !this.#mine(r)) continue;
      r.time = this.time;
      this.send({ t: 'fin', seat: r.seat, time: round(r.time) });
      this.events.push({ type: 'table' });
      if (r.id === 0) this._end(this.place);
    }
    if ((this.wait -= dt) <= 0) { this.wait += EVERY; this.#report(); }
  }

  _taken(g, r, thrown) {
    super._taken(g, r, thrown);
    this.send({ t: 'gift', seat: r.seat, gift: g.id });
  }

  _throw(from, to) {
    super._throw(from, to);
    this.send({ t: 'ball', seat: from.seat, to: to.seat });
  }

  /** Everybody sees the hit; only the one who computes the sleigh slows it down. */
  _land(r) {
    if (this.#mine(r)) super._land(r);
    else if (!r.out) this.events.push({ type: 'splat', racer: r, mine: false });
  }

  #judge(live) {
    if (this.cut >= this.laps * GATES || live.length <= 3) return;
    const late = live.filter((r) => r.dist < this.nextGate);
    if (late.length > 1) return;
    const last = late[0] ?? [...live].sort((a, b) => a.dist - b.dist)[0];
    this.cut++;
    this.send({ t: 'out', seat: last.seat, cut: this.cut });
    this.#drop(last);
  }

  #drop(r) {
    if (r.out || r.time !== null) return;
    const left = this.racers.filter((o) => !o.out).length;
    Object.assign(r, { out: true, place: left });
    this.events.push({ type: 'out', id: r.id, name: r.name, left: left - 1 }, { type: 'table' });
    if (r.id === 0) this._end(left);
  }

  #report() {
    const pack = ({ sleigh: s, dist }) => [s.x, s.y, s.z, s.h, s.vx, s.vz, s.steer, s.slip, dist].map(round).concat((s.boosting || s.push > 0 ? 1 : 0) + (s.air > 0 ? 2 : 0));
    const [me] = this.racers;
    if (!me.out) this.send({ t: 's', s: pack(me) });
    if (!this.host) return;
    const list = this.racers.filter((r) => r.id && !r.human && !r.out).map((r) => [r.seat, ...pack(r)]);
    if (list.length) this.send({ t: 'ai', list });
  }

  /** Takes a message of another player; `people` are the ids in the order of the seats. */
  hear(m, people) {
    if (m.t === 's') this.#note(people.indexOf(m.id), m.s);
    else if (m.t === 'ai' && !this.host) for (const [seat, ...s] of m.list) this.#note(seat, s);
    else if (m.t === 'gift') { const g = this.gifts.list[m.gift]; if (g && !(g.wait > 0)) { this.gifts.take(m.gift); this.events.push({ type: 'gift', gift: g, mine: false }); } } else if (m.t === 'ball') { const [a, b] = [this.bySeat(m.seat), this.bySeat(m.to)]; if (a && b && a !== b) this.balls.throw(a, b); } else if (m.t === 'out') { const r = this.bySeat(m.seat); if (Number.isInteger(m.cut)) this.cut = Math.max(this.cut, m.cut); if (r) this.#drop(r); } else if (m.t === 'fin') { const r = this.bySeat(m.seat); if (r && r.id) { r.time = m.time; this.events.push({ type: 'table' }); } }
  }

  #note(seat, s) {
    const r = this.bySeat(seat);
    if (!r || r.id === 0 || s.length !== 10 || !s.every(Number.isFinite)) return;
    r.past.push({ at: this.clock, s });
    if (r.past.length > 12) r.past.shift();
    r.dist = s[8];
  }

  #replay(r, dt) {
    const { past, sleigh } = r;
    if (!past.length) return;
    const now = this.clock - LATE;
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
    sleigh.y = flying ? lerp(sleigh.y, at(1), soft) : this.valley.heightAt(sleigh.x, sleigh.z);
  }

  /** Who is still there: the host drives on for those who left. */
  setPeople(host, present) {
    this.host = host;
    for (const r of this.racers) if (r.id && r.human && !present(r.seat)) {
      r.human = false;
      r.sleigh.power = r.base0;
      this.events.push({ type: 'left', name: r.name });
    }
  }

  /** All eight, best first; places of those still driving are not final. */
  get table() {
    const order = this.order;
    return [...this.racers].sort((a, b) => (a.out ? a.place : order.indexOf(a) + 1) - (b.out ? b.place : order.indexOf(b) + 1)).map((r, i) => ({ place: i + 1, name: r.name, seat: r.seat, me: r.id === 0, human: r.human, out: r.out, time: r.time }));
  }

  /** True once no other person is driving any more. */
  get settled() { return this.racers.every((r) => !r.human || r.out || r.time !== null); }
}
