// Watches how long the frames take and asks for a lighter picture when they take too long.

const WINDOW = 1.5; // seconds
const SLOW = 0.0215; // seconds for a frame; about 46 frames a second

export class Pace {
  /** @param slower makes the picture lighter, false when nothing is left  @param back takes the last two steps back */
  constructor({ slower, back }) {
    Object.assign(this, { slower, back });
    this.reset();
  }

  reset() { Object.assign(this, { frames: [], sum: 0, tries: 0, before: 0, still: false }); }

  /** @param elapsed real seconds since the last frame */
  frame(elapsed) {
    // Longer than a second: the page was away.
    if (this.still || !(elapsed > 0) || elapsed > 1) return;
    this.frames.push(elapsed);
    if ((this.sum += elapsed) < WINDOW || this.frames.length < 4) return;
    // The middle one: a single hitch while something loads does not count.
    const usual = this.frames.sort((a, b) => a - b)[this.frames.length >> 1];
    this.frames = [];
    this.sum = 0;
    if (usual < SLOW) { this.tries = 0; return; }
    if (this.tries === 2) {
      // A lighter picture did not help: the phone saves its battery and holds 30 frames, for example.
      if (usual > this.before * 0.93) { this.back(); this.still = true; return; }
      this.tries = 0;
    }
    if (!this.tries) this.before = usual;
    this.tries++;
    if (!this.slower()) this.still = true;
  }
}
