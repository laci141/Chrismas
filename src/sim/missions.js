// Three tasks a day for those who play alone. Every finished task counts towards new sleigh colours.

import { createRng } from '../core/math.js';

const POOL = [
  { id: 'four', text: 'Bring home 4 stars at once', goal: 1, count: (e) => e.type === 'deliver' && e.stars.length >= 4 },
  { id: 'gifts', text: 'Open 10 presents', goal: 10, count: (e) => e.type === 'gift' && e.mine },
  { id: 'stars', text: 'Bring home 9 stars', goal: 9, count: (e) => (e.type === 'deliver' ? e.stars.length : 0) },
  { id: 'drift', text: 'Do 5 perfect drifts', goal: 5, count: (e) => e.type === 'drift' && e.level === 2 },
  { id: 'podium', text: 'Reach the finish of a knockout race', goal: 1, count: (e, g) => e.type === 'finish' && g.kind === 'race' && e.reached },
  { id: 'throw', text: 'Throw 2 snowballs', goal: 2, count: (e) => e.type === 'gift' && e.mine && e.thrown },
  { id: 'lap', text: 'Finish a ghost lap', goal: 1, count: (e, g) => e.type === 'finish' && g.kind === 'ghost' },
  { id: 'fly', text: 'Fly over 3 jumps', goal: 3, count: (e) => e.type === 'flight' },
];
const GOLD = { id: 'gold', text: 'Find the golden present', goal: 1, count: (e) => e.type === 'gift' && e.gift.kind === 'gold' };

/** Colours of the sleigh, and how many finished tasks open them. */
export const PAINTS = [
  { name: 'Red', color: '#b8202c', need: 0 }, { name: 'Green', color: '#2f7d4f', need: 1 }, { name: 'Blue', color: '#3a63b5', need: 3 }, { name: 'Purple', color: '#6b3fa0', need: 5 },
  { name: 'Silver', color: '#c9ced8', need: 8 }, { name: 'Midnight', color: '#1d2740', need: 12 }, { name: 'Rose', color: '#d8749a', need: 16 }, { name: 'Gold', color: '#e0ac2e', need: 21 },
];

export class Missions {
  /** @param saved what `state` gave the last time */
  constructor(day, saved = null) {
    this.day = day;
    this.total = saved?.total ?? 0;
    const rng = createRng(day * 7 + 3);
    const left = [...POOL];
    this.list = [GOLD, ...[0, 1].map(() => left.splice(Math.floor(rng() * left.length), 1)[0])];
    this.progress = saved?.day === day ? { ...saved.progress } : {};
  }

  get state() { return { day: this.day, total: this.total, progress: this.progress }; }

  get paints() { return PAINTS.filter((p) => this.total >= p.need); }

  get rows() { return this.list.map((m) => ({ text: m.text, done: this.#of(m) >= m.goal, now: Math.min(m.goal, this.#of(m)), goal: m.goal })); }

  #of(m) { return this.progress[m.id] ?? 0; }

  /** Returns the tasks that this event finished, each with the colour it opened, if any. */
  hear(event, game) {
    const finished = [];
    for (const m of this.list) {
      const before = this.#of(m);
      const plus = before >= m.goal ? 0 : Number(m.count(event, game));
      if (!plus) continue;
      this.progress[m.id] = before + plus;
      if (before + plus < m.goal) continue;
      this.total++;
      finished.push({ text: m.text, paint: PAINTS.find((p) => p.need === this.total) ?? null });
    }
    return finished;
  }
}
