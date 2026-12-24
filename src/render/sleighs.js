// Sleighs, drivers and reindeer. The three models come from photographs (tools/build-models.py), reins
// and straps are simple shapes. Everything of one kind is drawn at once; the legs of the reindeer are moved
// on the graphics card.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { giftGeometry } from './buildings.js';

const SEAT = [0, 1.01, -0.57]; // where the driver sits in the sleigh

/** Collects painted shapes. `paint` 1 takes the colour of the sleigh, `glow` shines by itself. */
class Bench {
  constructor() { this.list = []; }

  add(shape, color, { at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], paint = 0, glow = 0 } = {}) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
    const n = g.attributes.position.count;
    const c = new THREE.Color(color);
    const fill = (width, value) => new THREE.BufferAttribute(Float32Array.from({ length: n * width }, (_, i) => value[i % width]), width);
    g.setAttribute('color', fill(3, c.toArray()));
    g.setAttribute('aKind', fill(2, [paint, glow]));
    g.deleteAttribute('uv');
    this.list.push(g);
    return this;
  }

  merge() { return mergeGeometries(this.list); }
}

const curve = (points, r, n = 18, sides = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n, r, sides);

/** Presents on the floor of the sleigh. */
function giftsGeometry() {
  return mergeGeometries([[0, -0.27, 0.56, 0.5, 0.46, 0.2], [1, 0.24, 0.56, 0.55, 0.42, -0.3], [4, 0.36, 0.56, 0.2, 0.36, 0.5], [2, -0.02, 0.84, 0.52, 0.4, 0.5], [3, -0.4, 0.56, 0.18, 0.3, -0.2]]
    .map(([kind, x, y, z, size, turn]) => giftGeometry(kind, size).rotateY(turn).translate(x, y, z)));
}

/** Reins and the straps to the animals. */
function cargoGeometry() {
  const b = new Bench();
  for (const x of [-1, 1]) {
    b.add(curve([[x * 0.3, 1.6, 0.08], [x * 0.42, 1.5, 1.2], [x * 0.56, 1.22, 2.6], [x * 0.62, 1.15, 3.75]], 0.012, 14, 4), '#4a2418');
    for (const d of [-0.26, 0.26]) b.add(curve([[x * 0.5, 0.56, 1.74], [x * 0.6 + d * 0.7, 0.72, 2.6], [x * 0.62 + d, 0.86, 3.7]], 0.016, 8, 4), '#5c1a20');
  }
  return b.merge();
}

const decode = (text, Type) => new Type(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);

function photoGeometry(data, at = [0, 0, 0]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(decode(data.pos, Int16Array), (v) => (v / 32767) * data.reach), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(decode(data.nor, Int8Array), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(decode(data.uv, Uint16Array), 2, true));
  if (data.leg) g.setAttribute('aLeg', new THREE.BufferAttribute(decode(data.leg, Float32Array), 4));
  g.setIndex(new THREE.BufferAttribute(decode(data.index, Uint16Array), 1));
  return g.translate(...at);
}

// Joints in metres: height and z of shoulder and knee, of hip and hock.
const LEGS = /* glsl */ `
  // Slow: a trot, diagonal legs together. Fast: a gallop, hind legs close together, then the fore legs,
  // then a moment in the air. Legs lift quickly and push longer.
  float trot = aGait.x + aLeg.z; float left_ = step(0., position.x);
  float run = aGait.x + (aLeg.w < 1.5 ? 3.35 + .75 * left_ : .55 * left_); run += .38 * sin(run);
  float swing = mix(sin(trot) * .50, sin(run) * (aLeg.w < 1.5 ? .66 : .60), aGait.z) * aGait.y;
  float bend = mix(max(0., cos(trot)), pow(max(0., cos(run)), .8), aGait.z) * aGait.y;
  bool fore = aLeg.w < 1.5; bool leg = aLeg.w > .5 && aLeg.w < 2.5;
  if (leg) {
    vec2 knee = fore ? vec2(.343, .246) : vec2(.519, -.822); vec2 hip = fore ? vec2(.735, .257) : vec2(.897, -.649);
    float a = bend * (fore ? 1.35 : -.75) * aLeg.y; float c = cos(a), s = sin(a);
    vec2 k = transformed.yz - knee; transformed.yz = knee + vec2(c * k.x - s * k.y, s * k.x + c * k.y);
    a = (swing + (fore ? .12 : .30) * bend) * aLeg.x; c = cos(a); s = sin(a);
    k = transformed.yz - hip; transformed.yz = hip + vec2(c * k.x + s * k.y, -s * k.x + c * k.y);
  } else { float head = smoothstep(.55, 1.05, position.z); transformed.y += sin(aGait.x * 2. + .8) * .045 * aGait.y * head; transformed.z += sin(aGait.x * 2.) * .02 * aGait.y * head; }
  // In the gallop the body rocks: shoulders up while the hind legs push, then down over the fore legs.
  float rock = sin(aGait.x + .9) * .075 * aGait.y * aGait.z; float c0 = cos(rock), s0 = sin(rock);
  vec2 b0 = transformed.yz - vec2(1.05, 0.); transformed.yz = vec2(1.05, 0.) + vec2(c0 * b0.x + s0 * b0.y, -s0 * b0.x + c0 * b0.y);
  transformed.y += mix(abs(sin(aGait.x)) * .06, (.5 + .5 * sin(aGait.x + 2.4)) * .10, aGait.z) * aGait.y;`;

/** kind: 'photo' for sleigh and driver, 'deer', 'gifts', 'cargo'. `gain` brings painted parts to the brightness of the paint. */
function material(kind, ghost, map = null, mask = null, gain = 1) {
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: kind === 'cargo', roughness: kind === 'deer' ? 0.9 : 0.62, alphaTest: kind === 'gifts' ? 0.5 : 0, transparent: ghost, opacity: ghost ? 0.42 : 1, depthWrite: !ghost });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uMask: { value: mask }, uGain: { value: gain } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 aTint; varying vec3 vTint; varying float vNose; ${kind === 'deer' ? 'attribute vec3 aGait; attribute vec4 aLeg;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTint = aTint; vNose = 0.;${kind === 'deer' ? `vNose = step(2.5, aLeg.w) * step(.9, aTint.r);\n${LEGS}` : ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vNose; uniform sampler2D uMask; uniform float uGain;')
      .replace('#include <map_fragment>', kind === 'cargo' ? '' : `#include <map_fragment>
        ${kind === 'photo' ? `vec3 spot = texture2D(uMask, vMapUv).rgb;
        diffuseColor.rgb *= uGain > 5. ? 1.55 : 1.; // dark lacquer needs more light at night
        float tone = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
        if (vTint.r >= 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vTint * tone * uGain, spot.r);` : 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .03, .02), vNose);'}`)
      .replace('#include <emissivemap_fragment>', `${kind === 'photo' ? 'totalEmissiveRadiance += vec3(1., .62, .26) * spot.g * 2.6;' : ''}
        // Snow all around throws light back, so the side turned away is never black.
        totalEmissiveRadiance += diffuseColor.rgb * vec3(.20, .23, .31);
        totalEmissiveRadiance += vec3(1., .04, .02) * vNose * 1.6;${ghost ? ' totalEmissiveRadiance += vec3(.15, .3, .55);' : ''}`);
  };
  m.customProgramCacheKey = () => `${kind}${ghost}`;
  return m;
}

export class Fleet {
  constructor(scene, count, { pictures, models }, ghost = false) {
    this.count = count;
    const make = (geometry, n, ...paint) => {
      const mesh = new THREE.InstancedMesh(geometry, material(paint[0], ghost, ...paint.slice(1)), n);
      geometry.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3));
      mesh.frustumCulled = false;
      mesh.castShadow = !ghost;
      scene.add(mesh);
      return mesh;
    };
    this.sleighs = make(photoGeometry(models.sleigh), count, 'photo', pictures.sleigh, pictures['sleigh-mask'], 8);
    this.drivers = make(photoGeometry(models.driver, SEAT), count, 'photo', pictures.driver, pictures['driver-mask'], 3.4);
    this.cargo = make(cargoGeometry(), count, 'cargo');
    this.gifts = make(giftsGeometry(), count, 'gifts', pictures.gifts);
    this.deer = make(photoGeometry(models.reindeer), count * 2, 'deer', pictures.reindeer);
    this.deer.geometry.setAttribute('aGait', new THREE.InstancedBufferAttribute(new Float32Array(count * 6), 3));
    // Everything that stands where the sleigh stands shares its places.
    this.drivers.instanceMatrix = this.cargo.instanceMatrix = this.gifts.instanceMatrix = this.sleighs.instanceMatrix;
    this.object = new THREE.Object3D();
    this.object.rotation.order = 'YXZ';
    this.tilt = Array.from({ length: count }, (_, i) => ({ pitch: 0, roll: 0, swing: 0, stride: i * 1.7 }));
  }

  /** `plain` leaves the sleigh in the red of the photograph. */
  tint(i, color, plain = false) {
    const c = new THREE.Color(color);
    this.sleighs.geometry.attributes.aTint.setXYZ(i, plain ? -1 : c.r, c.g, c.b);
    this.drivers.geometry.attributes.aTint.setXYZ(i, c.r, c.g, c.b);
    // Only the player's first reindeer has a shining nose.
    for (const k of [0, 1]) this.deer.geometry.attributes.aTint.setXYZ(i * 2 + k, i === 0 && k === 0 && this.count > 1 ? 1 : 0, 0, 0);
    for (const m of [this.sleighs, this.drivers, this.deer]) m.geometry.attributes.aTint.needsUpdate = true;
  }

  show(n) { this.sleighs.count = this.drivers.count = this.cargo.count = this.gifts.count = n; this.deer.count = n * 2; }

  /** `pose`: x, y, z, h, steer, speed, air. */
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
    // Animals run faster mostly with longer strides: 1.5 a second in the trot, 2.7 at full speed.
    const gallop = Math.min(1, Math.max(0, (pose.speed - 9) / 6));
    t.stride = (t.stride + dt * Math.PI * 2 * (pose.speed < 0.3 ? 0 : 1.1 + Math.min(36, pose.speed) * 0.045)) % (Math.PI * 200);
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
      gait.setXYZ(i * 2 + side, t.stride + side * 0.7, Math.min(1, pose.speed / 7) * (flying ? 0.55 : 0.95), gallop);
    }
  }

  commit() {
    this.sleighs.instanceMatrix.needsUpdate = true;
    this.deer.instanceMatrix.needsUpdate = true;
    this.deer.geometry.attributes.aGait.needsUpdate = true;
  }
}
