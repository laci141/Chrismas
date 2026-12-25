// One sleigh with its reindeer. Arcade handling: the reindeer pull, the runners hold sideways, a held
// drift lets go of the snow and charges a short push that comes when the key is released.

import { approach, clamp, saturate, wrapAngle } from '../core/math.js';
import { RIM, TRAIL_HALF } from './valley.js';

export const TOP = 17.5; // m/s
/** The rules were tuned at 27 m/s. Everything that depends on speed is multiplied by this, so TOP is the only number to change. */
export const PACE = TOP / 27;
const BRAKE = 24 * PACE;
export const WIND = 0.12; // more top speed in the full slipstream
const FLIGHT = 0.34; // seconds in the air that count as a jump, not a hop
const JUMP = 0.2; // part of the tank for a clean landing
const ICE = 0.38; // hold on ice, share of the hold on snow
const TURN = PACE ** 0.3; // slower sleighs also turn a little slower
const FALL = 20;
export const RADIUS = 1.5;
export const REST = Object.freeze({ steer: 0, gas: 0, brake: 0, drift: false, boost: false });

export class Sleigh {
  constructor(valley) {
    this.valley = valley;
    this.power = 1; // skill of a rival; 1 for the player
    this.load = 0; // stars on board
    this.place(0, 0, 0);
  }

  place(x, z, h) {
    Object.assign(this, { x, z, h, vx: 0, vz: 0, vy: 0, steer: 0, slip: 0, charge: 0, push: 0, tank: 0.4, air: 0, boosting: false, drifting: false, hit: 0, slow: 0, peace: 0, draft: 0, clean: false, wall: 0 });
    this.y = this.valley.heightAt(x, z);
    this.away = this.valley.offTrail(x, z);
    this.seen = 0;
    return this;
  }

  get speed() { return this.vx * Math.sin(this.h) + this.vz * Math.cos(this.h); }

  step(dt, input) {
    const { valley } = this;
    this.hit = 0;
    this.landed = 0;
    this.clean = false;
    this.released = 0;
    if ((this.seen -= dt) <= 0) { this.away = valley.offTrail(this.x, this.z); this.seen = 0.1; }
    const deep = saturate((this.away - TRAIL_HALF) / 5); // powder beside the trail
    const flat = Math.hypot(this.x, this.z) < 70 ? 0 : deep;
    const sin = Math.sin(this.h);
    const cos = Math.cos(this.h);
    let ahead = this.vx * sin + this.vz * cos;
    let left = this.vx * cos - this.vz * sin;
    const ground = this.air === 0;

    this.steer = approach(this.steer, clamp(input.steer, -1, 1), dt * 6.5);
    const wasDrifting = this.drifting;
    this.drifting = input.drift && ahead > 8 * PACE && (ground || wasDrifting);
    if (this.drifting) this.charge = Math.min(2, this.charge + dt * (0.35 + Math.abs(this.steer)));
    else if (wasDrifting) {
      if (this.charge > 0.7) { this.released = this.charge > 1.6 ? 2 : 1; this.push = this.released * 0.75; }
      this.charge = 0;
    }
    this.slow = Math.max(0, this.slow - dt);
    this.peace = Math.max(0, this.peace - dt);
    this.boosting = Boolean(input.boost) && this.tank > 0.01 && !this.slow;
    if (this.boosting) this.tank = Math.max(0, this.tank - dt * 0.36);
    this.push = Math.max(0, this.push - dt);

    const fast = this.boosting || this.push > 0;
    const top = (TOP * this.power - this.load * 0.9 * PACE) * (fast ? 1.36 : 1 + WIND * this.draft) * (1 - 0.13 * flat) * (this.slow ? 0.55 : 1);
    if (ground) {
      const pull = (fast ? 25 : 14.5) * PACE * this.power;
      const gas = fast ? 1 : input.gas;
      if (ahead < top) ahead += Math.min(top - ahead, pull * gas * Math.max(0.12, 1 - (ahead / top) ** 2) * dt);
      else ahead -= (ahead - top) * (this.slow ? 2.4 : 0.9) * dt;
      // A part of the brake only stops and holds, also on a slope; the full brake drives backwards after that.
      if (input.brake && input.brake < 1) ahead = approach(ahead, 0, BRAKE * input.brake * dt);
      else if (input.brake) ahead = ahead > 0.2 ? Math.max(0, ahead - BRAKE * dt) : Math.max(-4, ahead - 7 * dt);
      else if (!gas) ahead -= ahead * (0.28 + 0.25 * flat) * dt;
      const [gx, gz] = valley.slopeAt(this.x, this.z);
      ahead -= clamp((gx * sin + gz * cos) * 8.5, -5, 6.5) * PACE * dt;
      const grip = (valley.icy?.(this.x, this.z) ? ICE : 1) * (this.drifting ? 1.5 : 7) * (1 - 0.09 * this.load);
      const kept = left * Math.exp(-grip * dt);
      // Sideways speed is turned into forward speed, otherwise every corner would brake hard.
      const total = Math.hypot(ahead, left);
      if (ahead > 0 && !(input.brake === 1)) ahead = Math.max(ahead, Math.sqrt(Math.max(0, total * total - kept * kept)) * (1 - 0.1 * dt * (this.drifting ? 3 : 1)));
      left = kept;
      // The animals can also turn on the spot, so nobody stays stuck with the nose against a tree.
      const agile = Math.max(0.42, saturate(Math.abs(ahead) / (5 * PACE))) * (1 - 0.3 * saturate(ahead / (36 * PACE))) * TURN;
      this.h = wrapAngle(this.h + this.steer * agile * (this.drifting ? 2.35 : 1.62) * (ahead < -0.5 ? -1 : 1) * dt);
      // With the nose against a tree the animals look for the free side by themselves, as nobody can see what holds them.
      if (this.wall && input.gas && Math.abs(input.steer) < 0.1 && Math.abs(ahead) < 2.5 * PACE) this.h = wrapAngle(this.h + this.wall * 1.7 * dt);
    } else this.h = wrapAngle(this.h + this.steer * 0.7 * dt);
    this.wall = 0;

    this.vx = ahead * sin + left * cos;
    this.vz = ahead * cos - left * sin;
    this.slip = left;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.#fall(dt);
    this.#bump();
  }

  #fall(dt) {
    const g = this.valley.heightAt(this.x, this.z);
    const drop = this.y + (this.vy - FALL * dt) * dt;
    if (this.air > 0 || drop > g + 0.02) {
      this.vy -= FALL * dt;
      this.y += this.vy * dt;
      this.air += dt;
      if (this.y <= g) {
        // Short hops over bumps are not a flight.
        this.landed = this.air > 0.25 ? Math.min(1, -this.vy / 12) : 0;
        // Clean: the runners point where the sleigh flies.
        this.clean = this.air > FLIGHT && this.speed > 9 * PACE && Math.abs(this.slip) < this.speed * 0.12;
        if (this.clean) this.tank = Math.min(1, this.tank + JUMP);
        this.air = 0;
        this.y = g;
        this.vy = 0;
      }
    } else {
      this.vy = clamp((g - this.y) / dt, -14, 9);
      this.y = g;
    }
  }

  #bump() {
    const knock = (nx, nz, deep) => {
      this.x += nx * deep;
      this.z += nz * deep;
      this.wall = nx * Math.cos(this.h) - nz * Math.sin(this.h) < 0 ? -1 : 1;
      const into = this.vx * nx + this.vz * nz;
      if (into >= 0) return;
      this.vx -= nx * into * 1.35;
      this.vz -= nz * into * 1.35;
      this.hit = Math.max(this.hit, -into);
    };
    // The sleigh itself and the animals in front of it.
    for (const [ahead, r] of [[0, RADIUS], [3.4, 0.9]]) {
      const [x, z] = [this.x + Math.sin(this.h) * ahead, this.z + Math.cos(this.h) * ahead];
      this.valley.around(x, z, (s) => {
        const d = Math.hypot(x - s.x, z - s.z);
        if (d < s.r + r && d > 0.001) knock((x - s.x) / d, (z - s.z) / d, s.r + r - d);
      });
    }
    const r = Math.hypot(this.x, this.z);
    if (r > RIM) knock(-this.x / r, -this.z / r, r - RIM);
  }
}

/** Pushes two sleighs apart. In an online race the other one is moved by its own player: `alone` leaves it. */
export function collide(a, b, alone = false) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const d = Math.hypot(dx, dz);
  const deep = RADIUS * 1.9 - d;
  if (deep <= 0 || d < 0.001 || Math.abs(a.y - b.y) > 2) return 0;
  const [nx, nz] = [dx / d, dz / d];
  a.x -= nx * deep / 2; a.z -= nz * deep / 2;
  if (!alone) { b.x += nx * deep / 2; b.z += nz * deep / 2; }
  const into = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
  if (into <= 0) return 0;
  a.vx -= nx * into * 0.6; a.vz -= nz * into * 0.6;
  if (!alone) { b.vx += nx * into * 0.6; b.vz += nz * into * 0.6; }
  return into;
}
