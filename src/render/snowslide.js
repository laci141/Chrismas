// The picture of the avalanche: clouds of powder that roll down the slope, and blocks of snow in front of them.

import * as THREE from 'three';
import { createRng } from '../core/math.js';
import { LONG, TOP_SIDE, WARN } from '../sim/avalanche.js';

function puff() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const rng = createRng(7);
  for (let i = 0; i < 40; i++) {
    const [a, r, q] = [rng() * 6.28, rng() ** 0.6 * 18, 5 + rng() * 9];
    const [px, py] = [32 + Math.cos(a) * r, 32 + Math.sin(a) * r];
    const g = x.createRadialGradient(px, py, 0, px, py, q);
    g.addColorStop(0, 'rgba(255,255,255,.36)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(c);
}

export class Snowslide {
  constructor(scene, count = 800, blocks = 110) {
    const rng = createRng(31);
    const spot = () => ({ along: rng() * LONG, back: rng(), up: rng() ** 2, turn: rng() * 6.28, size: rng() });
    this.clouds = Array.from({ length: count }, spot);
    this.stones = Array.from({ length: blocks }, spot);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); // light, size, turn
    this.uniforms = { uMap: { value: puff() }, uTall: { value: 800 }, uFade: { value: 0 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec3 aLook; uniform float uTall; varying float vLight, vTurn, vNear; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vLight = aLook.x; vTurn = aLook.z; vNear = smoothstep(2., 9., -v.z); gl_PointSize = clamp(aLook.y * uTall / -v.z, 1., 260.); }',
      fragmentShader: `uniform sampler2D uMap; uniform float uFade; varying float vLight, vTurn, vNear;
        void main(){ vec2 q = gl_PointCoord - .5; float s = sin(vTurn), c = cos(vTurn); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + .5;
          float a = texture2D(uMap, clamp(q, 0., 1.)).a; vec3 snow = mix(vec3(.17, .24, .46), vec3(.70, .79, 1.), clamp(vLight + (.5 - gl_PointCoord.y) * .35, 0., 1.));
          gl_FragColor = vec4(snow, a * uFade * vNear);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.blocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#e8eefc', roughness: 0.95 }), blocks);
    for (const m of [this.points, this.blocks]) { m.frustumCulled = false; m.visible = false; scene.add(m); }
    this.points.renderOrder = 4;
    this.object = new THREE.Object3D();
  }

  /** "Low" has fewer clouds, but larger ones. */
  setLow(low) { this.shown = low ? 360 : this.clouds.length; this.bigger = low ? 1.5 : 1; this.points.geometry.setDrawRange(0, this.shown); }

  update(time, slide, valley) {
    const on = Boolean(slide?.active) && slide.time > WARN - 1.2;
    this.points.visible = this.blocks.visible = on;
    if (!on) return;
    const { front, weight, from, side } = slide;
    const rolling = front > -2 ? 1 : 0.35;
    this.uniforms.uFade.value = weight * Math.min(1, (slide.time - WARN + 1.2) / 1.2);
    const { position, aLook } = this.points.geometry.attributes;
    const place = (s, lateral) => { const p = valley.trail(from + s.along, lateral * side); return [p.x, valley.heightAt(p.x, p.z), p.z]; };
    for (let i = 0; i < (this.shown ?? this.clouds.length); i++) {
      const s = this.clouds[i];
      // Dense at the front, thinner up the slope where it came from.
      const back = s.back ** 1.5;
      const [x, y, z] = place(s, front + back * (TOP_SIDE + 5 - front));
      const up = s.up * (1.8 + 9 * (1 - back) ** 2 * rolling) + Math.sin(time * 1.7 + s.turn) * 0.3 * rolling;
      position.setXYZ(i, x, y + 0.3 + Math.max(0, up) * (0.4 + 0.6 * weight), z);
      aLook.setXYZ(i, 0.2 + up / 7 + s.size * 0.2, (1.8 + s.size * 3.4) * (1.45 - 0.75 * back) * (this.bigger ?? 1), s.turn + time * 0.5 * rolling * (i % 2 ? 1 : -1));
    }
    position.needsUpdate = aLook.needsUpdate = true;
    this.stones.forEach((s, i) => {
      const [x, y, z] = place(s, front + s.back ** 2 * 26);
      this.object.position.set(x, y + Math.abs(Math.sin(time * 5 + s.turn)) * s.up * 3 * rolling, z);
      this.object.rotation.set(s.turn + time * 4 * (rolling > 0.5 ? 1 : 0), s.turn, 0);
      this.object.scale.setScalar((0.16 + s.size ** 2 * 0.95) * weight);
      this.object.updateMatrix();
      this.blocks.setMatrixAt(i, this.object.matrix);
    });
    this.blocks.instanceMatrix.needsUpdate = true;
  }
}
