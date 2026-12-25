// Stars together, online: three minutes, one sky. All players gather the same stars; when the twelve are home,
// twelve new ones fall. Everybody computes their own sleigh and says what it picks up, loses and brings home.

import { Gifts, unwrap } from './gifts.js';
import { CARRY, CRASH, EVENING, scatterStars, STARS } from './hunt.js';
import { headFor } from './pilot.js';
import { EVERY, note, pack, replay } from './replay.js';
import { collide, Sleigh } from './sleigh.js';
import { DROP } from './valley.js';

export class Together {
  /** @param people name for every taken seat, from seat 0   @param send passes a message to the others */
  constructor(valley, { people, seat, seed, send }) {
    Object.assign(this, { kind: 'hunt', online: true, team: true, valley, seed: seed % 1e9, send, limit: EVENING, time: 0, clock: 0, wait: 0, done: false, wave: 0, total: 0, events: [] });
    // In the gaps between the houses, looking out.
    const place = (s) => { const a = ([6, 7, 5, 8, 4, 9, 3, 10][s] * Math.PI) / 6; return new Sleigh(valley).place(Math.sin(a) * 35, Math.cos(a) * 35, a); };
    this.racers = [seat, ...people.keys()].filter((s, i) => i === 0 || s !== seat).map((s, id) => ({ id, seat: s, name: people[s], human: true, out: false, sleigh: place(s), dist: 0, past: [], count: 0 }));
    this.player = this.racers[0].sleigh;
    this.sleighs = this.racers.map((r) => r.sleigh);
    // Presents are everybody's own: nobody finds them empty because of a friend.
    this.gifts = new Gifts(valley, { seed: this.seed, kinds: ['turbo', 'rush'], paths: true });
    this.#fall();
  }

  bySeat(seat) { return this.racers.find((r) => r.seat === seat); }

  /** Stars on the player's own sleigh. */
  get carried() { return this.stars.filter((s) => s.state === 'carried' && s.by === this.racers[0]); }

  /** Stars of this sky that are home; the houses of the village shine by it. */
  get home() { return this.stars.filter((s) => s.state === 'home').length; }

  get table() { return [...this.racers].sort((a, b) => b.count - a.count || a.seat - b.seat).map((r) => ({ name: r.name, seat: r.seat, me: r.id === 0, count: r.count })); }

  get settled() { return this.done; }

  #fall() { this.stars = scatterStars(this.valley, this.seed + this.wave * 977).map((s) => ({ ...s, fell: { x: s.x, y: s.y, z: s.z } })); }

  #tell(what, ids) { this.send({ t: 'star', what, wave: this.wave, ids }); }

  step(dt, input) {
    const p = this.player;
    this.time += dt;
    this.clock += dt;
    p.step(dt, input);
    for (const r of this.racers.slice(1)) { if (r.out) continue; replay(r, this.clock, dt, this.valley); collide(p, r.sleigh, true); }
    if ((this.wait -= dt) <= 0) { this.wait += EVERY; this.send({ t: 's', s: pack(this.racers[0]) }); }
    if (this.done) return;
    if (this.time >= this.limit) { this.done = true; this.events.push({ type: 'finish', total: this.total, home: this.home, medal: null }); return; }
    this.gifts.step(dt, [{ sleigh: p }], (gift) => { unwrap(gift.kind, p); this.events.push({ type: 'gift', gift, mine: true }); });
    let count = this.carried.length;
    for (const s of this.stars) {
      s.wait = Math.max(0, (s.wait ?? 0) - dt);
      if (s.state !== 'fallen' || s.wait || count >= CARRY || Math.hypot(s.x - p.x, s.z - p.z) > 4.2) continue;
      this.#take(s, this.racers[0]);
      this.#tell('pick', [s.id]);
      p.tank = Math.min(1, p.tank + 0.3);
      this.events.push({ type: 'pick', star: s, count: ++count });
    }
    if (p.hit > CRASH && count) {
      const s = this.carried.at(-1);
      this.#lose(s, 1.2);
      this.#tell('lose', [s.id]);
      this.events.push({ type: 'spill', star: s });
    }
    if (this.carried.length && Math.hypot(p.x, p.z) < DROP) {
      const ids = this.carried.map((s) => s.id);
      this.#tell('home', ids); // before a new sky can fall
      p.tank = 1;
      this.#bring(this.racers[0], ids);
    }
    p.load = this.carried.length;
  }

  #take(s, r) { Object.assign(s, { state: 'carried', by: r, carrier: r.id ? r.sleigh : null }); }

  /** A lost star lies where it fell from the sky, for everybody the same place. */
  #lose(s, wait = 0) { Object.assign(s, s.fell, { state: 'fallen', by: null, carrier: null, wait }); }

  #bring(r, ids) {
    const stars = this.stars.filter((s) => ids.includes(s.id) && s.state !== 'home');
    if (!stars.length) return;
    for (const s of stars) Object.assign(s, { state: 'home', by: r, carrier: null });
    r.count += stars.length;
    this.total += stars.length;
    const { home } = this;
    this.events.push({ type: 'deliver', stars, home, mine: r.id === 0, name: r.name, left: STARS - home });
    if (home < STARS) return;
    this.wave++;
    this.#fall();
    this.events.push({ type: 'wave', wave: this.wave });
  }

  /** Takes a message of another player; `people` are the ids in the order of the seats. */
  hear(m, people) {
    const r = this.bySeat(people.indexOf(m.id));
    if (!r || r.id === 0) return;
    if (m.t === 's') { note(r, m.s, this.clock); return; }
    if (m.t !== 'star' || m.wave !== this.wave) return;
    if (m.what === 'home') { this.#bring(r, m.ids); return; }
    for (const s of this.stars) {
      if (!m.ids.includes(s.id) || s.state === 'home') continue;
      if (m.what === 'lose') { if (s.by === r) this.#lose(s, 1.2); continue; }
      // Two at the same star: the lower seat keeps it, and everybody decides so.
      if (s.state === 'carried' && s.by.seat < r.seat) continue;
      this.#take(s, r);
    }
  }

  /** Stars of somebody who leaves fall again. */
  setPeople(host, present) {
    for (const r of this.racers) if (r.id && !r.out && !present(r.seat)) {
      r.out = true;
      for (const s of this.stars) if (s.state === 'carried' && s.by === r) this.#lose(s);
      this.events.push({ type: 'left', name: r.name, stars: true });
    }
  }

  reset() {
    const { player: p, valley } = this;
    const at = valley.trail(valley.nearest(p.x, p.z).s);
    const { tank, load } = p;
    p.place(at.x, at.z, at.h);
    Object.assign(p, { tank, load });
    this.events.push({ type: 'reset' });
  }

  auto() {
    const p = this.player;
    const open = this.stars.filter((s) => s.state === 'fallen').sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const goal = this.carried.length === CARRY || !open.length ? { x: 0, z: 0 } : open[0];
    return headFor(p, goal.x, goal.z);
  }
}
