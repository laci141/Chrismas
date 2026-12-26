// Falling snow, spray from the runners, tracks in the snow, stars, boost crystals and trail markers.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GATES } from '../sim/race.js';
import { PATH_HALF, TRAIL_HALF } from '../sim/valley.js';
import { giftGeometry } from './buildings.js';
import { Field } from './field.js';
import { RHYTHM_GLSL } from './rhythm.js';
import { lamps, starShape } from './village.js';

const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

export class Snowfall {
  constructor(scene, sprite, count) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 3 }, () => Math.random()), 3));
    this.uniforms = { uMap: { value: sprite }, uTime: { value: 0 }, uTall: { value: 800 }, uDrift: { value: new THREE.Vector3() } };
    const points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `uniform float uTime, uTall; varying float vA;
        void main(){ vec3 box = vec3(56., 30., 56.); float own = fract(position.x * 71.3 + position.z * 13.7);
          vec3 p = position * box; p.y -= uTime * (1.4 + own * 1.3); p.x += uTime * .9 + sin(uTime * (.6 + own) + own * 40.) * .7;
          p = mod(p - cameraPosition, box) - box * .5 + cameraPosition;
          vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float far = length(v.xyz);
          vA = smoothstep(27., 14., far) * smoothstep(.8, 3., far) * .8; gl_PointSize = clamp((.05 + own * .06) * uTall / -v.z, 1., 14.); }`,
      fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ gl_FragColor = vec4(vec3(.62, .70, .86), texture2D(uMap, gl_PointCoord).a * vA); }',
    }));
    points.frustumCulled = false;
    points.renderOrder = 5;
    scene.add(points);
    this.setCount = (n) => g.setDrawRange(0, n);
  }
}

export class Spray {
  constructor(scene, sprite, count = 1100) {
    this.count = count;
    this.next = 0;
    this.p = new Float32Array(count * 3);
    this.v = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.data = new Float32Array(count * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aData', new THREE.BufferAttribute(this.data, 4)); // rgb, size (0 = off)
    this.uniforms = { uMap: { value: sprite }, uTall: { value: 800 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 aData; uniform float uTall; varying vec3 vC; varying float vA; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vC = aData.rgb; vA = clamp(aData.w * 2.5, 0., 1.) * smoothstep(1., 4., -v.z); gl_PointSize = aData.w <= 0. ? 0. : clamp(aData.w * uTall / -v.z, 1., 120.); }',
      fragmentShader: 'uniform sampler2D uMap; varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC, texture2D(uMap, gl_PointCoord).a * vA * .75); }',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);
    this.size = new Float32Array(count);
    this.fall = new Float32Array(count);
  }

  emit(x, y, z, vx, vy, vz, { life = 0.8, size = 0.5, color = [0.62, 0.7, 0.86], fall = 9 } = {}) {
    const i = this.next;
    this.next = (i + 1) % this.count;
    this.p.set([x, y, z], i * 3);
    this.v.set([vx, vy, vz], i * 3);
    this.life[i] = life;
    this.size[i] = size / life;
    this.fall[i] = fall;
    this.data.set([...color, size], i * 4);
  }

  update(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) { this.data[i * 4 + 3] = 0; continue; }
      this.life[i] -= dt;
      this.v[i * 3 + 1] -= this.fall[i] * dt;
      const slow = 1 - 1.3 * dt;
      for (let k = 0; k < 3; k++) { this.v[i * 3 + k] *= slow; this.p[i * 3 + k] += this.v[i * 3 + k] * dt; }
      this.data[i * 4 + 3] = Math.max(0, this.size[i] * this.life[i]);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aData.needsUpdate = true;
  }
}

/** Two tracks behind every sleigh, kept for the last 230 metres. */
export class Tracks {
  constructor(scene, sleighs, length = 330) {
    this.length = length;
    this.at = Array.from({ length: sleighs }, () => ({ n: 0, last: null }));
    const verts = sleighs * length * 8;
    this.position = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const index = new Uint32Array(sleighs * length * 12);
    for (let q = 0; q < sleighs * length * 2; q++) index.set([0, 1, 2, 2, 1, 3].map((k) => q * 4 + k), q * 6);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.position);
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#0f1a38', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
  }

  clear() {
    this.position.array.fill(0);
    this.position.needsUpdate = true;
    for (const a of this.at) Object.assign(a, { n: 0, last: null });
  }

  lay(i, pose, valley) {
    const a = this.at[i];
    if (pose.air > 0) { a.last = null; return; }
    const edge = [-0.66, -0.54, 0.54, 0.66].map((d) => {
      const [x, z] = [pose.x + Math.cos(pose.h) * d, pose.z - Math.sin(pose.h) * d];
      return [x, valley.heightAt(x, z) + 0.035, z];
    });
    if (a.last) {
      const gone = Math.hypot(pose.x - a.x, pose.z - a.z);
      if (gone < 0.7) return;
      if (gone < 6) {
        const base = (i * this.length + a.n) * 24;
        [a.last[0], a.last[1], edge[0], edge[1], a.last[2], a.last[3], edge[2], edge[3]].forEach((p, k) => this.position.array.set(p, base + k * 3));
        this.position.addUpdateRange(base, 24);
        this.position.needsUpdate = true;
        a.n = (a.n + 1) % this.length;
      }
    }
    Object.assign(a, { last: edge, x: pose.x, z: pose.z });
  }
}

/** The twelve fallen stars with their beams of light. */
export class Stars {
  constructor(scene, sprite) {
    this.mesh = new THREE.InstancedMesh(starShape(0.75), new THREE.MeshStandardMaterial({ color: '#ffcf5a', emissive: '#ffb02e', emissiveIntensity: 2.2, roughness: 0.35 }), 12);
    const beam = new THREE.CylinderGeometry(0.9, 1.9, 75, 16, 1, true).translate(0, 37.5, 0);
    this.beams = new THREE.InstancedMesh(beam, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `uniform float uTime; varying float vY, vE, vOn; ${RHYTHM_GLSL}
        void main(){ vY = uv.y; vOn = .12 + .88 * rhythm(uTime + mod(instanceMatrix[3].x * .37 + instanceMatrix[3].z * .23, 11.)); vec4 w = instanceMatrix * vec4(position, 1.); vec3 n = normalize(mat3(instanceMatrix) * normal); vE = abs(dot(normalize(cameraPosition - w.xyz), n)); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: 'varying float vY, vE, vOn; void main(){ gl_FragColor = vec4(vec3(1., .74, .34) * pow(1. - vY, 1.6) * vE * vE * .95 * vOn, 1.); }',
    }), 12);
    for (const m of [this.mesh, this.beams]) { m.frustumCulled = false; scene.add(m); }
    this.beams.renderOrder = 3;
    this.object = new THREE.Object3D();
    this.flights = [];
    this.sprite = sprite;
  }

  /** Stars leave the village tree for the sky. */
  launch(count) { for (let i = 0; i < count; i++) this.flights.push({ t: -i * 0.28, a: Math.random() * 6.28 }); }

  update(time, dt, stars, pose, spray) {
    const { object } = this;
    this.beams.material.uniforms.uTime.value = time;
    let on = 0;
    for (let i = 0; i < 12; i++) {
      const s = stars?.[i];
      let beam = HIDE;
      object.scale.setScalar(1);
      if (!s || s.state === 'home') object.scale.setScalar(0);
      else if (s.state === 'carried') {
        const a = time * 2.4 + on * 1.57;
        const bearer = s.carrier ?? pose; // online also a friend's sleigh
        on++;
        object.position.set(bearer.x - Math.sin(bearer.h) * 0.8 + Math.sin(a) * 0.85, bearer.y + 2.35 + Math.sin(time * 3 + on) * 0.1, bearer.z - Math.cos(bearer.h) * 0.8 + Math.cos(a) * 0.85);
        object.scale.setScalar(0.34);
      } else {
        object.position.set(s.x, s.y + 1.5 + Math.sin(time * 1.8 + i) * 0.22, s.z);
        beam = new THREE.Matrix4().makeTranslation(s.x, s.y, s.z);
      }
      object.rotation.y = time * 1.5 + i;
      object.updateMatrix();
      this.mesh.setMatrixAt(i, object.matrix);
      this.beams.setMatrixAt(i, beam);
    }
    this.mesh.instanceMatrix.needsUpdate = this.beams.instanceMatrix.needsUpdate = true;
    for (const f of this.flights) {
      f.t += dt;
      if (f.t < 0) continue;
      const y = 6 + f.t * f.t * 26;
      const r = Math.max(0.4, 5 - f.t * 1.4);
      for (let k = 0; k < 2; k++) spray.emit(Math.sin(f.a + f.t * 4) * r, y - k * 0.6, Math.cos(f.a + f.t * 4) * r, 0, 2, 0, { life: 0.9, size: 1.1, color: [3, 1.9, 0.7], fall: 1 });
    }
    this.flights = this.flights.filter((f) => f.t < 2.7);
  }
}

export class Shards {
  constructor(scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.42).scale(0.7, 1.25, 0.7), new THREE.MeshStandardMaterial({ color: '#8fd0ff', emissive: '#3aa0ff', emissiveIntensity: 1.7, roughness: 0.2 }), 80);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.object = new THREE.Object3D();
  }

  update(time, list) {
    this.mesh.count = list?.length ?? 0;
    list?.forEach((s, i) => {
      this.object.position.set(s.x, s.y + 1.05 + Math.sin(time * 2.5 + i) * 0.12, s.z);
      this.object.rotation.y = time * 2 + i;
      this.object.scale.setScalar(s.wait ? 0 : 1);
      this.object.updateMatrix();
      this.mesh.setMatrixAt(i, this.object.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Pink lights that drift slowly ahead on the way to the next star. */
export class Guide {
  constructor(scene, sprite) {
    this.count = 16;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.count * 3), 3));
    g.setAttribute('aOn', new THREE.BufferAttribute(new Float32Array(this.count), 1));
    this.uniforms = { uMap: { value: sprite }, uTall: { value: 800 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'attribute float aOn; uniform float uTall; varying float vA; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vA = aOn * smoothstep(3., 9., -v.z); gl_PointSize = vA < .01 ? 0. : clamp(1.5 * uTall / -v.z, 3., 60.); }',
      fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ float a = texture2D(uMap, gl_PointCoord).a; float core = smoothstep(.25, .5, a); gl_FragColor = vec4(mix(vec3(1.5, .03, .62), vec3(2.6, .7, 1.7), smoothstep(.75, 1., a)), max(core * .95, a * .8) * vA); }',
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);
  }

  update(time, way, valley) {
    this.points.visible = Boolean(way);
    if (!way) return;
    const { position, aOn } = this.points.geometry.attributes;
    const { points } = way;
    const gap = 6.5;
    const flow = (time * 3) % gap; // metres a second, slower than any sleigh
    let [k, done] = [0, 0];
    for (let i = 0; i < this.count; i++) {
      const at = 7 + i * gap + flow;
      let len = 0;
      while (k < points.length - 1 && done + (len = Math.hypot(points[k + 1].x - points[k].x, points[k + 1].z - points[k].z)) < at) { done += len; k++; }
      if (k >= points.length - 1) { aOn.setX(i, 0); continue; }
      const t = (at - done) / len;
      const [x, z] = [points[k].x + (points[k + 1].x - points[k].x) * t, points[k].z + (points[k + 1].z - points[k].z) * t];
      position.setXYZ(i, x, valley.heightAt(x, z) + 0.75 + Math.sin(time * 1.3 + i) * 0.12, z);
      aOn.setX(i, Math.min(1, (i * gap + flow) / 5) * Math.min(1, ((this.count - i) * gap - flow) / 20));
    }
    position.needsUpdate = aOn.needsUpdate = true;
  }
}

/** Streaks of air between a sleigh and the one it follows. */
export class Airflow {
  constructor(scene, count = 30) {
    this.spots = Array.from({ length: count }, (_, i) => ({ a: i * 2.4, r: 1 + (i % 5) * 0.17, at: (i * 0.37) % 1, long: 1.3 + (i % 4) * 0.6 }));
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.7, 2.3), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), count);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
    this.object = new THREE.Object3D();
  }

  update(time, racer, me) {
    const draft = racer?.sleigh.draft ?? 0;
    this.mesh.visible = draft > 0.05;
    if (!this.mesh.visible) return;
    if (racer.lead) this.lead = racer.lead.sleigh;
    if (!this.lead) return;
    const { object, lead } = this;
    this.mesh.material.opacity = draft * 0.42;
    const [dx, dy, dz] = [me.x - lead.x, me.y - lead.y, me.z - lead.z];
    object.rotation.y = Math.atan2(dx, dz);
    const [sin, cos] = [Math.sin(object.rotation.y), Math.cos(object.rotation.y)];
    this.spots.forEach((s, i) => {
      const t = (s.at + time * 0.9) % 1; // from the sleigh in front to the one behind
      const side = Math.cos(s.a) * s.r;
      object.position.set(lead.x + dx * t + cos * side, lead.y + dy * t + 1.3 + Math.sin(s.a) * s.r * 0.75, lead.z + dz * t - sin * side);
      object.scale.set(1, 1, s.long * Math.sin(t * Math.PI));
      object.updateMatrix();
      this.mesh.setMatrixAt(i, object.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

const CONFETTI = [[2.6, 1.6, 0.4], [2.3, 0.25, 0.3], [0.35, 1.7, 0.7], [0.45, 0.8, 2.4], [2.3, 2.2, 2.1]];

/** Presents on the trail, and the snowballs that come out of them. */
export class Presents {
  constructor(scene, map) {
    const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.5, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.42 });
    const gold = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.25, metalness: 0.4, color: '#ffd24a', emissive: '#ffae1a', emissiveIntensity: 0.55 });
    gold.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(1., .72, .16) * (.35 + 1.6 * dot(diffuseColor.rgb, vec3(.33)));'); };
    this.meshes = Object.fromEntries([['turbo', 0], ['rush', 2], ['snowball', 4], ['gold', 0]].map(([kind, picture]) => [kind, new THREE.InstancedMesh(giftGeometry(picture, kind === 'snowball' ? 1.9 : 1.5), kind === 'gold' ? gold : material, 50)]));
    this.balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.38, 12, 9), new THREE.MeshStandardMaterial({ color: '#f4f8ff', emissive: '#8fa8dc', emissiveIntensity: 0.5, roughness: 0.9 }), 12);
    for (const m of [...Object.values(this.meshes), this.balls]) { m.frustumCulled = false; m.castShadow = true; m.count = 0; scene.add(m); }
    this.object = new THREE.Object3D();
  }

  update(time, game, spray) {
    const { object } = this;
    const count = { turbo: 0, rush: 0, snowball: 0, gold: 0 };
    object.scale.setScalar(1);
    for (const g of game.gifts?.list ?? []) {
      if (g.wait > 0) continue;
      object.position.set(g.x, g.y + 0.45 + Math.sin(time * 1.4 + g.id) * 0.13, g.z);
      object.rotation.y = g.h + Math.PI + Math.sin(time * 0.7 + g.id) * 0.5;
      object.updateMatrix();
      this.meshes[g.kind].setMatrixAt(count[g.kind]++, object.matrix);
    }
    for (const [kind, m] of Object.entries(this.meshes)) { m.count = count[kind]; m.instanceMatrix.needsUpdate = true; }
    const balls = (game.balls?.list ?? []).slice(0, 12);
    balls.forEach((b, i) => {
      const t = b.t / b.time;
      const { x, y, z } = b.to.sleigh;
      object.position.set(b.x + (x - b.x) * t, b.y + (y + 1.2 - b.y) * t + Math.sin(t * Math.PI) * b.high, b.z + (z - b.z) * t);
      object.updateMatrix();
      this.balls.setMatrixAt(i, object.matrix);
      spray.emit(...object.position.toArray(), 0, 0, 0, { life: 0.5, size: 0.35, fall: 2 });
    });
    this.balls.count = balls.length;
    this.balls.instanceMatrix.needsUpdate = true;
  }
}

/** A present bursts: confetti and one soft glow that only fades. */
export function burst(spray, { x, y, z }) {
  for (let i = 0; i < 95; i++) {
    const [a, u, v] = [Math.random() * 6.28, Math.random() * 1.3 - 0.1, 3 + Math.random() * 7];
    spray.emit(x, y + 0.8, z, Math.cos(a) * Math.cos(u) * v, Math.sin(u) * v + 3.5, Math.sin(a) * Math.cos(u) * v, { life: 1.1 + Math.random() * 0.8, size: 0.16 + Math.random() * 0.24, color: CONFETTI[i % 5], fall: 6 });
  }
  spray.emit(x, y + 1, z, 0, 0.5, 0, { life: 0.9, size: 3.4, color: [1.1, 0.75, 0.32], fall: 0 });
}

/** A snowball breaks on a sleigh. */
export function splat(spray, { x, y, z, vx, vz }) {
  for (let i = 0; i < 50; i++) { const a = Math.random() * 6.28; spray.emit(x, y + 1.3, z, vx * 0.7 + Math.cos(a) * 4, 1 + Math.random() * 4, vz * 0.7 + Math.sin(a) * 4, { life: 0.9, size: 0.35 + Math.random() * 0.6 }); }
}

function striped(geometry, bands) {
  const g = geometry.toNonIndexed();
  const { position: p, uv } = g.attributes;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const mid = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
    const along = bands.along === 'x' ? (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3 : mid;
    const color = new THREE.Color(Math.floor(along * bands.n) % 2 ? '#c4222f' : '#f3f4fa');
    for (let k = 0; k < 3; k++) c.set(color.toArray(), (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

function sign(text, color) {
  const c = document.createElement('canvas');
  [c.width, c.height] = [512, 96];
  const x = c.getContext('2d');
  x.fillStyle = color;
  x.fillRect(0, 0, 512, 96);
  x.strokeStyle = '#f0c869';
  x.lineWidth = 6;
  x.strokeRect(6, 6, 500, 84);
  x.fillStyle = '#fff3d6';
  x.font = '700 58px "Grenze Gotisch", Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Candy-cane poles along the trail and an arch at the start and at every gate. */
export function markTrail(scene, valley, sprite) {
  const pole = mergeGeometries([striped(new THREE.CylinderGeometry(0.12, 0.12, 2, 8, 8), { n: 8 })]).translate(0, 1, 0);
  const spots = [];
  const bulbs = [];
  const count = Math.round(valley.length / 20);
  for (let i = 0; i < count; i++) for (const side of [-1, 1]) {
    const p = valley.trail((i / count) * valley.length, side * (TRAIL_HALF + 1.1));
    const y = valley.heightAt(p.x, p.z);
    spots.push(new THREE.Matrix4().makeRotationY(p.h).setPosition(p.x, y - 0.2, p.z));
    bulbs.push({ x: p.x, y: y + 1.95, z: p.z, color: side > 0 ? '#ff7a4a' : '#ffd070' });
  }
  // Side paths have blue lamps, shortcuts green ones, in turn left and right.
  for (const { kind, points, step } of valley.paths) {
    const every = Math.round(17 / step);
    for (let i = Math.round(16 / step), n = 0; i < points.length - 2; i += every, n++) {
      const [p, q] = [points[i], points[i + 1]];
      const h = Math.atan2(q.x - p.x, q.z - p.z);
      const d = (n % 2 ? 1 : -1) * (PATH_HALF + 0.7);
      const [x, z] = [p.x + Math.cos(h) * d, p.z - Math.sin(h) * d];
      if (valley.nearest(x, z).away < TRAIL_HALF + 2) continue;
      const y = valley.heightAt(x, z);
      spots.push(new THREE.Matrix4().makeScale(0.8, 0.72, 0.8).setPosition(x, y - 0.15, z));
      bulbs.push({ x, y: y + 1.4, z, color: kind === 'cut' ? '#38f05a' : '#2f9dff' });
    }
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
  // A little light of their own, so the red and white stay readable at night.
  material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * .30;'); };
  const poles = new Field(scene, spots.map((matrix) => ({ x: matrix.elements[12], z: matrix.elements[14], matrix })), pole, material, { shadow: false, size: 2 });

  const R = TRAIL_HALF + 1.6;
  const arches = [];
  const arch = striped(new THREE.TorusGeometry(R, 0.28, 8, 44, Math.PI), { n: 30, along: 'x' });
  for (let i = 0; i < GATES; i++) {
    const p = valley.trail((i * valley.length) / GATES);
    const y = valley.heightAt(p.x, p.z) - 0.4;
    const place = new THREE.Matrix4().makeRotationY(p.h).setPosition(p.x, y, p.z);
    const mesh = new THREE.Mesh(arch, material);
    mesh.applyMatrix4(place);
    mesh.castShadow = true;
    // Its own shadow material: with the shared one, three.js built a program late, in the middle of a race.
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshStandardMaterial({ map: sign(i ? `Gate ${i}` : 'Start and finish', i ? '#5e1420' : '#173a2c'), side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 0.8 }));
    board.material.emissiveMap = board.material.map;
    board.position.set(0, 7.3, 0);
    board.rotation.y = Math.PI; // read by those who arrive
    board.applyMatrix4(place);
    scene.add(mesh, board);
    arches.push(mesh, board);
    for (let k = 1; k < 26; k++) {
      const a = (k / 26) * Math.PI;
      const v = new THREE.Vector3(Math.cos(a) * (R - 0.35), Math.sin(a) * (R - 0.35), 0).applyMatrix4(place);
      bulbs.push({ x: v.x, y: v.y, z: v.z, color: k % 2 ? '#ffd070' : '#ff6a50' });
    }
  }
  const lights = lamps(bulbs, sprite, 0.7);
  lights.uniforms.uHome.value = 1;
  scene.add(lights);
  return { lights, poles, arches };
}
