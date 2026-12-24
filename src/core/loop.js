// Fixed-timestep driver. Physics always advances in FIXED_DT slices; rendering interpolates between
// the last two physics states, so 60, 120 and 144 Hz displays all see the same simulation.

export const FIXED_DT = 1 / 120;
const MAX_STEPS = 12;

export class FixedLoop {
  constructor({ step, render }) {
    this.step = step;
    this.render = render;
    this.accumulator = 0;
    this.last = null;
    this.paused = false;
  }

  /** Feed a timestamp in milliseconds. Exposed separately from rAF so tests can drive it. */
  tick(now) {
    const elapsed = this.last === null ? 0 : Math.max(0, (now - this.last) / 1000);
    this.last = now;
    let steps = 0;
    if (!this.paused) {
      this.accumulator += Math.min(elapsed, MAX_STEPS * FIXED_DT);
      while (this.accumulator >= FIXED_DT - 1e-9 && steps < MAX_STEPS) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
      this.accumulator = Math.max(0, this.accumulator);
    }
    this.render(Math.min(1, this.accumulator / FIXED_DT), Math.min(elapsed, 0.1), elapsed);
    return steps;
  }

  start() {
    const frame = (now) => {
      this.handle = requestAnimationFrame(frame);
      this.tick(now);
    };
    this.handle = requestAnimationFrame(frame);
  }
}
