// Frames a second, and the rate of the slowest frame, twice a second.

export class Fps {
  constructor(box) {
    this.box = box;
    this.on = false;
    this.clear();
  }

  clear() { Object.assign(this, { n: 0, sum: 0, worst: 0 }); }

  show(on) { this.on = on; this.box.hidden = !on; this.clear(); }

  frame(elapsed) {
    if (!this.on || !(elapsed > 0)) return;
    this.n++;
    this.sum += elapsed;
    this.worst = Math.max(this.worst, elapsed);
    if (this.sum < 0.5) return;
    const [now, low] = this.box.children;
    now.textContent = `${Math.round(this.n / this.sum)} fps`;
    low.textContent = `low ${Math.round(1 / this.worst)}`;
    this.clear();
  }
}
