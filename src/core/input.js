// Keyboard and touch, reduced to the few wishes a sleigh understands.

const KEYS = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake',
  Space: 'drift', KeyE: 'boost', Enter: 'boost',
};
const ONCE = { KeyR: 'reset', KeyM: 'mute', KeyP: 'pause', Escape: 'pause', KeyF: 'full', KeyN: 'map' };

export class Input {
  constructor(buttons, onAction, isPlaying) {
    this.down = new Set();
    this.touch = false;
    this.fingers = new Map();
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.matches?.('input')) return; // typing a name
      if (ONCE[e.code] && !e.repeat) onAction(ONCE[e.code]);
      if (!KEYS[e.code] || !isPlaying()) return;
      e.preventDefault();
      this.setTouch(false);
      this.down.add(e.code);
    });
    addEventListener('keyup', (e) => this.down.delete(e.code));
    addEventListener('blur', () => this.clear());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setTouch(true); });
    // A thumb may slide from one button to the next.
    const find = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-hold]');
    const hold = (e) => { const b = find(e); if (b && buttons.contains(b)) this.fingers.set(e.pointerId, b.dataset.hold); else if (this.fingers.has(e.pointerId)) this.fingers.set(e.pointerId, null); this.#paint(buttons); };
    buttons.addEventListener('pointerdown', (e) => { e.preventDefault(); e.target.releasePointerCapture?.(e.pointerId); hold(e); });
    addEventListener('pointermove', (e) => { if (this.fingers.has(e.pointerId)) hold(e); });
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { if (this.fingers.delete(e.pointerId)) this.#paint(buttons); });
    buttons.addEventListener('contextmenu', (e) => e.preventDefault());
    if (matchMedia('(pointer: coarse)').matches) this.setTouch(true);
  }

  #paint(buttons) {
    const on = new Set(this.fingers.values());
    for (const b of buttons.querySelectorAll('[data-hold]')) b.classList.toggle('on', on.has(b.dataset.hold));
  }

  setTouch(on) {
    if (this.touch === on) return;
    this.touch = on;
    document.body.classList.toggle('touch', on);
  }

  clear() { this.down.clear(); this.fingers.clear(); }

  read() {
    const on = new Set([...[...this.down].map((c) => KEYS[c]), ...this.fingers.values()]);
    const brake = on.has('brake') ? 1 : 0;
    return { steer: (on.has('left') ? 1 : 0) - (on.has('right') ? 1 : 0), gas: on.has('gas') || (this.touch && !brake) ? 1 : 0, brake, drift: on.has('drift'), boost: on.has('boost') };
  }
}
