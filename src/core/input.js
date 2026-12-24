// Keyboard and touch, reduced to the few wishes a sleigh understands.

const KEYS = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'gas', ArrowUp: 'gas', KeyS: 'brake', ArrowDown: 'brake',
  Space: 'drift', KeyE: 'boost', Enter: 'boost',
};
const ONCE = { KeyR: 'reset', KeyM: 'mute', KeyP: 'pause', Escape: 'pause', KeyF: 'full', KeyN: 'map' };

const LET_GO = 0.3; // share of the brake when a thumb leaves the gas

/** Thumb to steering: `dx` pixels right of the middle. A small way steers gently, the outer half of an arrow fully. */
export function wheel(dx) {
  const far = Math.min(1, Math.max(0, Math.abs(dx) - 4) / 42);
  return far ? -Math.sign(dx) * far : 0;
}

export class Input {
  constructor(buttons, onAction, isPlaying) {
    this.down = new Set();
    this.touch = false;
    this.fingers = new Map();
    this.wheel = null; // the thumb that steers
    this.buttons = buttons;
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
    // Steering: how far the thumb stands from the middle between the two arrows, anywhere in the left part of
    // the screen. The other thumb may slide from one button to the next. Nobody looks at their thumbs while
    // driving, so a finger that slips off a button keeps its wish until it is lifted.
    const pad = buttons.querySelector('.pad.left');
    const turn = (e) => { const r = pad.getBoundingClientRect(); this.wheel = { id: e.pointerId, steer: wheel(e.clientX - (r.left + r.right) / 2) }; };
    const find = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.pad.right [data-hold]');
    addEventListener('pointerdown', (e) => {
      if (!isPlaying()) return;
      const button = e.target.closest?.('[data-hold]');
      const free = e.pointerType === 'touch' && e.target.id === 'view' && e.clientX < innerWidth * 0.45 && e.clientY > innerHeight * 0.35;
      if (pad.contains(e.target) || free) turn(e); else if (button) this.fingers.set(e.pointerId, button.dataset.hold); else return;
      e.preventDefault();
      e.target.releasePointerCapture?.(e.pointerId);
      this.#paint(buttons);
    });
    addEventListener('pointermove', (e) => {
      if (this.wheel?.id === e.pointerId) turn(e);
      else if (this.fingers.has(e.pointerId)) { const b = find(e); if (b) this.fingers.set(e.pointerId, b.dataset.hold); } else return;
      this.#paint(buttons);
    });
    for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => {
      if (this.wheel?.id === e.pointerId) this.wheel = null; else if (!this.fingers.delete(e.pointerId)) return;
      this.#paint(buttons);
    });
    buttons.addEventListener('contextmenu', (e) => e.preventDefault());
    if (matchMedia('(pointer: coarse)').matches) this.setTouch(true);
  }

  #paint(buttons) {
    const on = new Set(this.fingers.values());
    if (this.wheel?.steer) on.add(this.wheel.steer > 0 ? 'left' : 'right');
    for (const b of buttons.querySelectorAll('[data-hold]')) b.classList.toggle('on', on.has(b.dataset.hold));
  }

  setTouch(on) {
    if (this.touch === on) return;
    this.touch = on;
    document.body.classList.toggle('touch', on);
  }

  clear() { this.down.clear(); this.fingers.clear(); this.wheel = null; this.#paint(this.buttons); }

  read() {
    const on = new Set([...[...this.down].map((c) => KEYS[c]), ...this.fingers.values()]);
    // One thumb has all the buttons on the right: Boost and Drift keep the speed, and nothing pressed means stop.
    const gas = on.has('gas') || (this.touch && (on.has('boost') || on.has('drift'))) ? 1 : 0;
    const brake = on.has('brake') ? 1 : this.touch && !gas ? LET_GO : 0;
    return { steer: this.wheel?.steer ?? (on.has('left') ? 1 : 0) - (on.has('right') ? 1 : 0), gas: brake === 1 ? 0 : gas, brake, drift: on.has('drift'), boost: on.has('boost') };
  }
}
