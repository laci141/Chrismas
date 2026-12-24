// Sleighs, drivers and reindeer, built from simple shapes. Everything of one kind is drawn at once;
// the legs of the reindeer are moved on the graphics card.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { starShape } from './village.js';

const GOLD = '#d9a441';
const DARK = '#2a1a14';

/** Collects painted shapes. `paint` 1 takes the colour of the sleigh, `glow` shines by itself. */
class Bench {
  constructor() { this.list = []; }

  add(shape, color, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], paint = 0, glow = 0, leg = [0, 0, 0, 0] } = {}) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
    const n = g.attributes.position.count;
    const c = new THREE.Color(color);
    const fill = (width, value) => new THREE.BufferAttribute(Float32Array.from({ length: n * width }, (_, i) => value[i % width]), width);
    g.setAttribute('color', fill(3, c.toArray()));
    g.setAttribute('aKind', fill(2, [paint, glow]));
    g.setAttribute('aLeg', fill(4, leg)); // hip height, hip z, phase, 1 upper or 2 lower part
    g.deleteAttribute('uv');
    this.list.push(g);
    return this;
  }

  merge() { return mergeGeometries(this.list); }
}

const ball = (w = 10, h = 8) => new THREE.SphereGeometry(1, w, h);
const rod = (r0, r1, len, n = 7) => new THREE.CylinderGeometry(r1, r0, len, n);
const curve = (points, r, n = 18, sides = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n, r, sides);

function sleighGeometry() {
  const b = new Bench();
  // Side panel with the high back and the curled front; drawn in (z, y).
  const side = new THREE.Shape();
  side.moveTo(-1.35, 1.35);
  side.bezierCurveTo(-1.62, 1.0, -1.25, 0.55, -1.05, 0.42);
  side.lineTo(0.95, 0.42);
  side.bezierCurveTo(1.45, 0.46, 1.75, 0.95, 1.5, 1.22);
  side.bezierCurveTo(1.32, 1.36, 1.2, 1.12, 1.32, 1.02);
  side.bezierCurveTo(1.2, 0.78, 0.75, 0.86, 0.35, 0.84);
  side.bezierCurveTo(-0.2, 0.82, -0.65, 0.9, -0.85, 1.3);
  side.bezierCurveTo(-0.95, 1.5, -1.25, 1.52, -1.35, 1.35);
  const panel = new THREE.ExtrudeGeometry(side, { depth: 0.07, bevelEnabled: false, curveSegments: 8 });
  for (const x of [-0.62, 0.55]) b.add(panel, '#ffffff', { at: [x + 0.07, 0, 0], turn: [0, -Math.PI / 2, 0], paint: 1 });
  b.add(new THREE.BoxGeometry(1.2, 0.08, 2.1), DARK, { at: [0, 0.46, -0.02] });
  b.add(new THREE.BoxGeometry(1.16, 0.95, 0.08), '#ffffff', { at: [0, 0.98, -1.18], turn: [-0.16, 0, 0], paint: 1 });
  b.add(new THREE.BoxGeometry(1.16, 0.6, 0.08), '#ffffff', { at: [0, 0.72, 1.2], turn: [0.42, 0, 0], paint: 1 });
  b.add(new THREE.BoxGeometry(1.1, 0.34, 0.5), '#6b2430', { at: [0, 0.68, -0.18] });
  for (const x of [-0.6, 0.6]) {
    b.add(curve([[x, 1.36, -1.32], [x, 0.94, -0.62], [x, 0.86, 0.3], [x, 0.98, 1.2], [x, 1.26, 1.46]], 0.045), GOLD);
    b.add(curve([[x, 0.1, -1.6], [x, 0.05, -1], [x, 0.05, 1.1], [x, 0.16, 1.7], [x, 0.55, 2.02], [x, 0.72, 1.84]], 0.045, 26), GOLD);
    for (const z of [-0.9, 0, 0.9]) b.add(rod(0.03, 0.03, 0.44), GOLD, { at: [x * 0.97, 0.25, z], turn: [0.18, 0, 0] });
  }
  // The back is what the player sees most: golden frame, a star and a wreath.
  const lean = (x, y) => [x, y, -1.235 - (y - 0.98) * 0.16];
  b.add(curve([lean(-0.54, 0.56), lean(-0.54, 1.3), lean(-0.3, 1.42), lean(0, 1.47), lean(0.3, 1.42), lean(0.54, 1.3), lean(0.54, 0.56), lean(0, 0.52), lean(-0.54, 0.56)], 0.032, 40, 5), GOLD);
  b.add(new THREE.TorusGeometry(0.27, 0.075, 7, 20), '#2c6b45', { at: lean(0, 0.98), turn: [-0.16, 0, 0] });
  for (let i = 0; i < 7; i++) b.add(ball(6, 5), '#e0303c', { at: lean(Math.sin(i * 0.9) * 0.27, 0.98 + Math.cos(i * 0.9) * 0.27).map((v, k) => v - (k === 2 ? 0.07 : 0)), size: [0.04, 0.04, 0.04], glow: 0.25 });
  b.add(starShape(0.15, 0.45, 0.05), '#ffd76a', { at: lean(0, 0.98), glow: 0.5 });
  // Sack with presents.
  b.add(ball(12, 9), '#7a5636', { at: [0, 1.05, -0.78], size: [0.5, 0.52, 0.38] });
  for (const [x, y, z, c, r] of [[-0.24, 1.5, -0.8, '#3f8f5f', '#f3e2b0'], [0.2, 1.56, -0.74, '#d8dbe8', '#c2303c'], [0.0, 1.66, -0.92, '#3c62a8', '#f0c04a']]) {
    b.add(new THREE.BoxGeometry(0.3, 0.3, 0.3), c, { at: [x, y, z], turn: [0.2, x * 4, 0.15] });
    b.add(new THREE.BoxGeometry(0.315, 0.315, 0.07), r, { at: [x, y, z], turn: [0.2, x * 4, 0.15] });
  }
  // Driver.
  b.add(rod(0.36, 0.2, 0.72, 10), '#ffffff', { at: [0, 1.14, -0.12], paint: 1 });
  b.add(new THREE.TorusGeometry(0.34, 0.07, 6, 14), '#f4f4f8', { at: [0, 0.84, -0.12], turn: [Math.PI / 2, 0, 0] });
  for (const x of [-1, 1]) {
    b.add(curve([[x * 0.2, 1.4, -0.1], [x * 0.36, 1.2, 0.12], [x * 0.18, 1.14, 0.42]], 0.085, 8), '#ffffff', { paint: 1 });
    b.add(ball(8, 6), DARK, { at: [x * 0.17, 1.14, 0.46], size: [0.09, 0.09, 0.09] });
  }
  b.add(ball(12, 9), '#e2ab87', { at: [0, 1.66, -0.1], size: [0.17, 0.19, 0.18] });
  b.add(ball(10, 7), '#f6f6fa', { at: [0, 1.56, 0.0], size: [0.17, 0.2, 0.13] });
  b.add(new THREE.TorusGeometry(0.17, 0.055, 6, 14), '#f6f6fa', { at: [0, 1.77, -0.11], turn: [Math.PI / 2 - 0.12, 0, 0] });
  b.add(curve([[0, 1.76, -0.11], [0, 1.96, -0.16], [0.03, 2.04, -0.3], [0.05, 1.96, -0.42]], 0.1, 8), '#ffffff', { paint: 1 });
  b.add(ball(8, 6), '#f6f6fa', { at: [0.05, 1.92, -0.45], size: [0.08, 0.08, 0.08] });
  // Lantern on the front.
  b.add(rod(0.02, 0.02, 0.5), GOLD, { at: [0, 1.2, 1.36] });
  b.add(rod(0.09, 0.09, 0.2, 6), '#ffc46b', { at: [0, 1.5, 1.36], glow: 1 });
  b.add(new THREE.ConeGeometry(0.13, 0.12, 6), GOLD, { at: [0, 1.66, 1.36] });
  for (const x of [-0.62, 0.62]) b.add(curve([[x * 0.28, 1.14, 0.46], [x * 0.8, 1.1, 1.8], [x, 1.18, 3.1]], 0.014, 10, 4), '#5c3420');
  return b.merge();
}

function reindeerGeometry() {
  const b = new Bench();
  const [coat, pale, hoof] = ['#7d5638', '#cdb595', '#231812'];
  b.add(ball(14, 10), coat, { at: [0, 1.1, 0.02], size: [0.27, 0.31, 0.68] });
  b.add(ball(12, 9), coat, { at: [0, 1.16, 0.42], size: [0.25, 0.33, 0.32] });
  b.add(ball(10, 8), pale, { at: [0, 0.98, 0.0], size: [0.22, 0.24, 0.55] });
  b.add(curve([[0, 1.2, 0.5], [0, 1.42, 0.72], [0, 1.68, 0.86]], 0.155, 8, 9), pale);
  b.add(ball(9, 7), pale, { at: [0, 1.26, 0.66], size: [0.17, 0.26, 0.15] });
  b.add(ball(12, 9), coat, { at: [0, 1.76, 0.92], size: [0.13, 0.15, 0.2] });
  b.add(rod(0.115, 0.075, 0.3, 9), coat, { at: [0, 1.7, 1.12], turn: [Math.PI / 2 + 0.28, 0, 0] });
  b.add(ball(9, 7), '#ffffff', { at: [0, 1.68, 1.29], size: [0.075, 0.07, 0.07], paint: 1, glow: 0.5 });
  b.add(ball(8, 6), '#e9dcc6', { at: [0, 1.22, -0.68], size: [0.09, 0.15, 0.09] });
  for (const x of [-1, 1]) {
    b.add(ball(6, 5), '#0c0908', { at: [x * 0.115, 1.8, 1.0], size: [0.03, 0.03, 0.035] });
    b.add(new THREE.ConeGeometry(0.06, 0.22, 6), coat, { at: [x * 0.19, 1.86, 0.84], turn: [-0.3, 0, -x * 1.15] });
    b.add(curve([[x * 0.06, 1.88, 0.86], [x * 0.22, 2.1, 0.68], [x * 0.38, 2.36, 0.66], [x * 0.32, 2.62, 0.84]], 0.026, 12, 5), '#b99a72');
    for (const [from, to] of [[[0.12, 1.98, 0.78], [0.13, 2.12, 1.02]], [[0.3, 2.22, 0.66], [0.27, 2.42, 0.44]], [[0.38, 2.38, 0.67], [0.52, 2.56, 0.7]], [[0.36, 2.5, 0.74], [0.46, 2.66, 0.92]]]) {
      b.add(curve([[x * from[0], from[1], from[2]], [x * to[0], to[1], to[2]]], 0.018, 2, 4), '#b99a72');
    }
  }
  // Harness with bells.
  b.add(new THREE.TorusGeometry(0.33, 0.04, 6, 16), '#a8252f', { at: [0, 1.12, 0.36], size: [0.86, 1.03, 1] });
  for (const a of [-0.9, -0.3, 0.3, 0.9]) b.add(ball(7, 5), '#ffd76a', { at: [Math.sin(a) * 0.29, 1.12 + Math.cos(a) * 0.35, 0.4], size: [0.045, 0.045, 0.045], glow: 0.35 });
  for (const x of [-1, 1]) for (const z of [0.42, -0.46]) {
    // Diagonal pairs swing together, with a little delay.
    const phase = (x * z > 0 ? 0 : Math.PI) + (z > 0 ? 0.35 : 0);
    const [px, hip] = [x * 0.15, 0.98];
    b.add(rod(0.055, 0.1, 0.5, 7), coat, { at: [px, 0.76, z], leg: [hip, z, phase, 1] });
    b.add(rod(0.038, 0.05, 0.44, 7), pale, { at: [px, 0.3, z], leg: [hip, z, phase, 2] });
    b.add(rod(0.06, 0.045, 0.1, 7), hoof, { at: [px, 0.05, z + 0.01], leg: [hip, z, phase, 2] });
  }
  return b.merge();
}

function material(ghost, reindeer) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05, transparent: ghost, opacity: ghost ? 0.4 : 1, depthWrite: !ghost });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aKind; attribute vec4 aLeg; attribute vec3 aTint; attribute vec2 aGait; varying float vGlow;`)
      .replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = mix(vColor.rgb, vColor.rgb * aTint, aKind.x); vGlow = aKind.y * (aKind.x > .5 ? step(.9, aTint.r) * 3. : 1.);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${reindeer ? `
        float swing = sin(aGait.x + aLeg.z) * aGait.y;
        if (aLeg.w > 1.5) {
          float fold = max(0., cos(aGait.x + aLeg.z)) * 1.25 * aGait.y; float c = cos(fold), s = sin(fold);
          vec2 k = transformed.yz - vec2(.52, aLeg.y); transformed.yz = vec2(.52, aLeg.y) + vec2(c * k.x - s * k.y, s * k.x + c * k.y) * vec2(1., 1.);
        }
        if (aLeg.w > .5) { float c = cos(swing), s = sin(swing); vec2 k = transformed.yz - aLeg.xy; transformed.yz = aLeg.xy + vec2(c * k.x + s * k.y, -s * k.x + c * k.y); }
        else if (position.y > 1.3) transformed.z += sin(aGait.x * 2.) * .035 * aGait.y * (position.y - 1.3);
        transformed.y += abs(sin(aGait.x)) * .1 * aGait.y;` : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += vColor.rgb * vGlow * 1.7;${ghost ? ' totalEmissiveRadiance += vec3(.25, .5, .9) * .6;' : ''}`);
  };
  m.customProgramCacheKey = () => `sleigh${ghost}${reindeer}`;
  return m;
}

export class Fleet {
  constructor(scene, count, ghost = false) {
    this.count = count;
    const make = (geometry, n, reindeer) => {
      const mesh = new THREE.InstancedMesh(geometry, material(ghost, reindeer), n);
      geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3));
      geometry.setAttribute('aGait', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
      mesh.frustumCulled = false;
      mesh.castShadow = !ghost;
      scene.add(mesh);
      return mesh;
    };
    this.sleighs = make(sleighGeometry(), count, false);
    this.deer = make(reindeerGeometry(), count * 2, true);
    this.object = new THREE.Object3D();
    this.object.rotation.order = 'YXZ';
    this.tilt = Array.from({ length: count }, () => ({ pitch: 0, roll: 0, swing: 0 }));
  }

  tint(i, color) {
    const c = new THREE.Color(color);
    this.sleighs.geometry.attributes.aTint.setXYZ(i, c.r, c.g, c.b);
    // Only the player's first reindeer has a shining nose.
    for (const k of [0, 1]) this.deer.geometry.attributes.aTint.setXYZ(i * 2 + k, ...(i === 0 && k === 0 ? [1, 0.06, 0.03] : [0.08, 0.05, 0.04]));
    for (const m of [this.sleighs, this.deer]) m.geometry.attributes.aTint.needsUpdate = true;
  }

  show(n) { this.sleighs.count = n; this.deer.count = n * 2; }

  /** `pose`: x, y, z, h, steer, speed, gait, air. */
  set(i, pose, valley, dt) {
    const { object, tilt: { [i]: t } } = this;
    const [sin, cos] = [Math.sin(pose.h), Math.cos(pose.h)];
    const at = (ahead, left) => [pose.x + sin * ahead + cos * left, pose.z + cos * ahead - sin * left];
    const height = (a, l) => valley.heightAt(...at(a, l));
    const flying = pose.air > 0.05;
    const pitch = flying ? -Math.atan2(pose.vy ?? 0, 24) * 0.7 : -Math.atan2(height(1.4, 0) - height(-1.4, 0), 2.8);
    const roll = flying ? 0 : Math.atan2(height(0, -0.7) - height(0, 0.7), 1.4);
    const k = Math.min(1, dt * (flying ? 4 : 14));
    t.pitch += (pitch - t.pitch) * k;
    t.roll += (roll - (pose.steer ?? 0) * Math.min(1, pose.speed / 20) * 0.09 - t.roll) * k;
    t.swing += ((pose.steer ?? 0) * 0.2 - t.swing) * Math.min(1, dt * 7);
    object.position.set(pose.x, pose.y, pose.z);
    object.rotation.set(t.pitch, pose.h, -t.roll);
    object.updateMatrix();
    this.sleighs.setMatrixAt(i, object.matrix);
    const gait = this.deer.geometry.attributes.aGait;
    for (const side of [0, 1]) {
      const left = side ? -0.62 : 0.62;
      const turn = pose.h + t.swing;
      const x = pose.x + sin * 1.7 + Math.sin(turn) * 2.05 + cos * left;
      const z = pose.z + cos * 1.7 + Math.cos(turn) * 2.05 - sin * left;
      const y = flying ? pose.y - Math.sin(t.pitch) * 3.4 : valley.heightAt(x, z);
      object.position.set(x, y, z);
      object.rotation.set(t.pitch, turn, 0);
      object.updateMatrix();
      this.deer.setMatrixAt(i * 2 + side, object.matrix);
      gait.setXY(i * 2 + side, pose.gait * (0.95 - 0.012 * Math.min(30, pose.speed)) + side * 0.7, Math.min(1, pose.speed / 9) * (flying ? 0.55 : 0.95));
    }
  }

  commit() {
    this.sleighs.instanceMatrix.needsUpdate = true;
    this.deer.instanceMatrix.needsUpdate = true;
    this.deer.geometry.attributes.aGait.needsUpdate = true;
  }
}
