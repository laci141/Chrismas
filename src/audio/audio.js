// All sound is made in code: wind, runners, sleigh bells, chimes, and two old carols on a music box
// ("Jingle Bells", 1857, and "Silent Night", 1818).

import { PACE } from '../sim/sleigh.js';

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const hz = (n) => 440 * 2 ** ((NOTE[n[0]] + (Number(n.at(-1)) - 4) * 12 - 9) / 12);
const JINGLE = { beat: 0.27, notes: 'E5 1,E5 1,E5 2,E5 1,E5 1,E5 2,E5 1,G5 1,C5 1.5,D5 .5,E5 4,F5 1,F5 1,F5 1.5,F5 .5,F5 1,E5 1,E5 1,E5 .5,E5 .5,E5 1,D5 1,D5 1,E5 1,D5 2,G5 2,E5 1,E5 1,E5 2,E5 1,E5 1,E5 2,E5 1,G5 1,C5 1.5,D5 .5,E5 4,F5 1,F5 1,F5 1.5,F5 .5,F5 1,E5 1,E5 1,E5 .5,E5 .5,G5 1,G5 1,F5 1,D5 1,C5 4,- 4' };
const SILENT = { beat: 0.62, notes: 'G4 1.5,A4 .5,G4 1,E4 3,G4 1.5,A4 .5,G4 1,E4 3,D5 2,D5 1,B4 3,C5 2,C5 1,G4 3,A4 2,A4 1,C5 1.5,B4 .5,A4 1,G4 1.5,A4 .5,G4 1,E4 3,A4 2,A4 1,C5 1.5,B4 .5,A4 1,G4 1.5,A4 .5,G4 1,E4 3,D5 2,D5 1,F5 1.5,D5 .5,B4 1,C5 3,E5 3,C5 1.5,G4 .5,E4 1,G4 1.5,F4 .5,D4 1,C4 5,- 4' };
const parse = ({ beat, notes }) => notes.split(',').map((n) => { const [name, length] = n.split(' '); return { f: name === '-' ? 0 : hz(name), t: Number(length) * beat }; });
const SONGS = { race: parse(JINGLE), calm: parse(SILENT) };

export class Sound {
  constructor(muted) { this.muted = muted; }

  /** Only a click or a key may start sound in a browser. */
  wake() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Context) return;
    const ctx = (this.ctx = new Context());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const limit = ctx.createDynamicsCompressor();
    this.master.connect(limit).connect(ctx.destination);
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.31;
    const back = ctx.createGain();
    back.gain.value = 0.33;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.4;
    this.wet.connect(echo).connect(back).connect(echo);
    echo.connect(this.master);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const bed = (type, frequency, q) => {
      const src = ctx.createBufferSource();
      Object.assign(src, { buffer: noise, loop: true });
      const filter = ctx.createBiquadFilter();
      Object.assign(filter, { type });
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master);
      src.start();
      return { filter, gain };
    };
    this.wind = bed('bandpass', 420, 0.8);
    this.runners = bed('bandpass', 2600, 0.7);
    this.rumble = bed('lowpass', 95, 0.9);
    this.nextNote = ctx.currentTime + 0.3;
    this.step = 0;
    this.bell = 0;
    this.nextDrum = 0;
  }

  setMuted(muted) {
    this.muted = muted;
    this.master?.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  play(song) {
    if (song === this.song) return;
    this.song = song;
    this.step = 0;
    if (this.ctx) this.nextNote = this.ctx.currentTime + 0.5;
  }

  tone(f, { at = 0, length = 0.6, level = 0.12, type = 'sine', to = f, wet = true } = {}) {
    const { ctx } = this;
    if (!ctx || !f) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (to !== f) osc.frequency.exponentialRampToValueAtTime(to, t + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(this.master);
    if (wet) gain.connect(this.wet);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  chime(list, gap = 0.09, level = 0.11) { list.forEach((n, i) => { this.tone(hz(n), { at: i * gap, length: 0.9, level }); this.tone(hz(n) * 2.76, { at: i * gap, length: 0.25, level: level * 0.3 }); }); }

  event(e) {
    if (!this.ctx) return;
    if (e.type === 'pick') this.chime(['E5', 'G5', 'B5', 'E6'].slice(0, 1 + e.count), 0.08);
    else if (e.type === 'deliver') this.chime(['C5', 'E5', 'G5', 'C6', 'E6', 'G6'], 0.11, 0.13);
    else if (e.type === 'gift') { if (e.mine) { this.tone(190, { to: 70, length: 0.14, level: 0.22, type: 'triangle', wet: false }); this.chime(['G5', 'B5', 'D6', 'G6'], 0.05, 0.09); } } else if (e.type === 'splat') { if (e.mine) this.tone(300, { to: 90, length: 0.25, level: 0.2, type: 'triangle' }); }
    else if (e.type === 'spill') this.tone(700, { to: 180, length: 0.5, type: 'triangle' });
    else if (e.type === 'shard') this.tone(hz('A5'), { to: hz('E6'), length: 0.16, level: 0.08 });
    else if (e.type === 'count') this.tone(hz('G4'), { length: 0.35, level: 0.2 });
    else if (e.type === 'go') this.chime(['G5', 'C6'], 0.02, 0.2);
    else if (e.type === 'out') { this.tone(hz('E4'), { length: 0.4, type: 'triangle', level: 0.16 }); this.tone(hz('C4'), { at: 0.17, length: 0.6, type: 'triangle', level: 0.16 }); }
    else if (e.type === 'finish') this.chime(['G4', 'C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C6'], 0.13, 0.15);
    else if (e.type === 'buried') { if (e.mine) this.tone(130, { to: 40, length: 0.5, level: 0.3, type: 'triangle', wet: false }); }
    else if (e.type === 'safe') this.chime(['C5', 'E5', 'G5', 'C6'], 0.07, 0.13);
    else if (e.type === 'clean') this.chime(['D5', 'A5', 'D6'], 0.05, 0.1);
    else if (e.type === 'wind') this.tone(420, { to: 760, length: 0.7, level: 0.035 });
    else if (e.type === 'push') this.tone(260, { to: 900, length: 0.35, level: 0.09, type: 'triangle' });
    else if (e.type === 'hit') { this.tone(110, { to: 45, length: 0.3, level: 0.3, type: 'triangle', wet: false }); }
  }

  update(dt, { speed = 0, slip = 0, air = 0, playing = false, drums = false, rumble = 0 }) {
    const { ctx } = this;
    if (!ctx) return;
    const now = ctx.currentTime;
    const v = playing ? speed / (30 * PACE) : 0;
    this.wind.gain.gain.setTargetAtTime(0.018 + v * v * 0.09, now, 0.15);
    this.wind.filter.frequency.setTargetAtTime(320 + v * 620 + Math.sin(now * 0.4) * 90, now, 0.3);
    this.runners.gain.gain.setTargetAtTime(air || !playing ? 0 : v * 0.03 + Math.min(1, Math.abs(slip) / 9) * 0.07, now, 0.06);
    // Bells ring with every bound of the reindeer.
    if (playing && speed > 2 && !air) {
      this.bell += dt * (2.2 + (speed / PACE) * 0.16);
      if (this.bell > 1) {
        this.bell %= 1;
        const f = 3300 + Math.random() * 700;
        this.tone(f, { length: 0.16, level: 0.016 });
        this.tone(f * 1.34, { at: 0.012, length: 0.12, level: 0.012 });
        this.tone(f * 0.83, { at: 0.03, length: 0.14, level: 0.012 });
      }
    }
    // A soft roll before a gate, for the last one only; it swells and stops with the danger.
    this.roll = Math.max(0, Math.min(1, (this.roll ?? 0) + (drums ? dt / 3 : -dt * 4)));
    while (this.roll > 0 && drums && this.nextDrum < now + 0.1) {
      const at = Math.max(0, this.nextDrum - now);
      this.tone(96 + Math.random() * 10, { at, to: 58, length: 0.13, level: 0.05 + this.roll * 0.13, type: 'triangle', wet: false });
      this.nextDrum = Math.max(this.nextDrum, now) + 0.095;
    }
    this.rumble.gain.gain.setTargetAtTime(rumble * 0.75, now, 0.35);
    const notes = SONGS[this.song];
    while (notes && this.nextNote < now + 0.25) {
      const n = notes[this.step % notes.length];
      const at = Math.max(0, this.nextNote - now);
      if (n.f && !this.muted) {
        this.tone(n.f, { at, length: 1.3, level: 0.06 });
        this.tone(n.f * 4, { at, length: 0.35, level: 0.012 });
        if (n.t > 0.5) this.tone(n.f / 2, { at, length: 1.1, level: 0.03, type: 'triangle' });
      }
      this.nextNote += n.t;
      this.step++;
    }
    if (this.nextNote < now - 1) this.nextNote = now + 0.1; // after a pause of the tab
  }

  sleep() { this.ctx?.suspend?.(); }
}
