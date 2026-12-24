// The village: twelve houses that light up one by one, garlands and the big tree in the middle.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { houseGeometry } from './houses.js';
import { bigTree } from './trees.js';

const TREE = 19;
const BULBS = ['#ffb347', '#ff5a4a', '#ffd97a', '#6fd08c', '#7fb4ff'];

export function glowSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,.75)');
  g.addColorStop(0.45, 'rgba(255,255,255,.16)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Small lamps: points with their own size, colour and switch-on order (0..1 of the stars at home). */
export function lamps(list, sprite, size = 1) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((l) => [l.x, l.y, l.z]), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap((l) => new THREE.Color(l.color).toArray()), 3));
  g.setAttribute('aFrom', new THREE.Float32BufferAttribute(list.map((l) => l.from ?? 0), 1));
  const uniforms = { uMap: { value: sprite }, uHome: { value: 0 }, uTime: { value: 0 }, uTall: { value: 800 }, uSize: { value: size } };
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 color; attribute float aFrom; uniform float uHome, uTime, uTall, uSize; varying vec3 vC;
      void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p;
        float on = smoothstep(aFrom - .001, aFrom + .04, uHome);
        float blink = .82 + .18 * sin(uTime * 2. + position.x * 3. + position.y * 5.);
        vC = color * on * blink * 2.6; gl_PointSize = on < .01 ? 0. : clamp(uSize * uTall / -p.z, 1.5, 90.); }`,
    fragmentShader: 'uniform sampler2D uMap; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(uMap, gl_PointCoord).a, 1.); }',
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.uniforms = uniforms;
  return points;
}

export function starShape(r = 1, inner = 0.45, depth = 0.3) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const k = i % 2 ? r * inner : r;
    const a = (i / 10) * Math.PI * 2;
    s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * k, Math.cos(a) * k);
  }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.08 * r, bevelThickness: 0.1 * r, bevelSegments: 1 }).translate(0, 0, -depth / 2);
}

export class Village {
  constructor(scene, valley, pictures, time, sprite) {
    this.lit = new Float32Array(12);
    this.lampData = valley.houses.map((h) => new THREE.Vector3(h.x + Math.sin(h.h) * 5, h.z + Math.cos(h.h) * 5, 0));
    this.lampData.push(new THREE.Vector3(0, 0, 0));
    const shapes = [0, 1, 2, 3].map(houseGeometry);
    this.houses = valley.houses.map((h) => {
      const material = new THREE.MeshStandardMaterial({ map: pictures.timbered, emissiveMap: pictures['timbered-glow'], emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.9 });
      const mesh = new THREE.Mesh(shapes[h.kind], material);
      mesh.position.set(h.x, 0, h.z);
      mesh.rotation.y = h.h;
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    });
    scene.add(bigTree(pictures, time, TREE));
    const bulbs = [];
    for (let i = 0; i < 230; i++) {
      const k = i / 230;
      const a = i * 0.62;
      const r = (1 - k) * 4.1 + 0.25;
      bulbs.push({ x: Math.sin(a) * r, y: 3.6 + k * (TREE - 4.4), z: Math.cos(a) * r, color: BULBS[i % 5], from: 0.03 + k * 0.92 });
    }
    // Garlands from every house to the tree; each one belongs to its house.
    valley.houses.forEach((h, n) => {
      const [x0, z0] = [h.x + Math.sin(h.h) * 0.6, h.z + Math.cos(h.h) * 0.6];
      for (let i = 1; i < 15; i++) {
        const t = i / 15;
        bulbs.push({ x: x0 * (1 - t), z: z0 * (1 - t), y: 7 + 5 * t - Math.sin(t * Math.PI) * 3.2, color: BULBS[i % 3], from: (n + 0.6) / 12 });
      }
    });
    this.#market(scene, valley, pictures, bulbs);
    this.bulbs = lamps(bulbs, sprite, 0.75);
    scene.add(this.bulbs);
    this.top = new THREE.Mesh(starShape(1.1), new THREE.MeshStandardMaterial({ color: '#c98a2a', emissive: '#ffb53d', emissiveIntensity: 0.05, roughness: 0.4 }));
    this.top.position.y = TREE + 0.5;
    scene.add(this.top);
    this.light = new THREE.PointLight('#ffb067', 0, 95, 1.5);
    this.light.position.y = 10;
    scene.add(this.light);
  }

  #market(scene, valley, pictures, bulbs) {
    for (const t of [pictures.planks, pictures.barrel]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const wood = new THREE.MeshStandardMaterial({ map: pictures.planks, color: '#d8b48c', roughness: 0.9 });
    const barrel = new THREE.MeshStandardMaterial({ map: pictures.barrel, roughness: 0.85 });
    const snow = new THREE.MeshStandardMaterial({ color: '#e9efff', roughness: 0.95 });
    const goods = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    this.stallLight = new THREE.MeshStandardMaterial({ color: '#6b4a2a', emissive: '#ffae52', emissiveIntensity: 0.5 });
    const box = (w, h, d, x, y, z, tilt = 0) => new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z).toNonIndexed();
    const posts = [];
    for (const x of [-1.75, 1.75]) for (const z of [-0.85, 0.95]) posts.push(box(0.12, 2.5, 0.12, x, 1.25, z));
    const frame = mergeGeometries([...posts, box(3.6, 1, 0.12, 0, 0.5, 0.9), box(3.6, 0.1, 0.7, 0, 1.04, 0.72), box(3.6, 2.4, 0.08, 0, 1.2, -0.9), box(4.1, 0.09, 2.7, 0, 2.62, 0, 0.16)]);
    const cap = mergeGeometries([box(4.15, 0.24, 2.75, 0, 2.78, 0, 0.16), box(0.5, 0.1, 0.4, -1.3, 1.13, 0.72)]);
    const pile = [];
    for (let i = 0; i < 17; i++) {
      const g = i % 3 ? new THREE.SphereGeometry(0.13, 8, 6).toNonIndexed() : box(0.26, 0.26, 0.26, 0, 0, 0);
      g.translate(-0.9 + (i % 9) * 0.29, 1.22 + (i > 8 ? 0.16 : 0), 0.62 + (i % 2) * 0.2);
      const c = new THREE.Color(['#c22a38', '#e0b04a', '#2f7d4f', '#d9deea', '#3a63b5'][i % 5]).toArray();
      g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: g.attributes.position.count * 3 }, (_, k) => c[k % 3]), 3));
      pile.push(g);
    }
    const heap = mergeGeometries(pile);
    const lamp = mergeGeometries([-1.1, 0, 1.1].map((x) => new THREE.SphereGeometry(0.11, 8, 6).toNonIndexed().translate(x, 2.25, 0.8)));
    // The lathe gives the staves their belly; the picture goes round twice.
    const cask = new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.43, 0.32], [0.45, 0.5], [0.43, 0.68], [0.34, 1], [0.33, 0.96], [0, 0.95]].map((p) => new THREE.Vector2(...p)), 16);
    for (let i = 0; i < cask.attributes.uv.count; i++) cask.attributes.uv.setXY(i, cask.attributes.uv.getX(i) * 3, cask.attributes.position.getY(i));
    for (const s of valley.stalls) {
      const stall = new THREE.Group();
      const parts = [[frame, wood], [cap, snow], [heap, goods], [lamp, this.stallLight], [cask, barrel], [cask, barrel]].map(([g, m]) => new THREE.Mesh(g, m));
      parts[4].position.set(2.35, 0, 0.5);
      parts[5].position.set(2.6, 0, -0.5);
      for (const p of parts) p.castShadow = p.receiveShadow = true;
      stall.add(...parts);
      stall.position.set(s.x, 0, s.z);
      stall.rotation.y = s.h;
      scene.add(stall);
      stall.updateMatrixWorld();
      for (let k = 0; k < 9; k++) { const v = new THREE.Vector3(-1.9 + k * 0.475, 2.42 - Math.sin((k / 8) * Math.PI) * 0.12, 1.36).applyMatrix4(stall.matrixWorld); bulbs.push({ x: v.x, y: v.y, z: v.z, color: BULBS[k % 5], from: 0.02 }); }
    }
  }

  update(time, dt, home, camera) {
    const share = home / 12;
    for (let i = 0; i < 12; i++) {
      this.lit[i] += ((i < home ? 1 : 0) - this.lit[i]) * Math.min(1, dt * 1.6);
      this.houses[i].material.emissiveIntensity = this.lit[i] * 2.6;
      this.lampData[i].z = this.lit[i] * 0.26;
    }
    this.lampData[12].z = share * 0.14;
    this.light.intensity = share * 170;
    this.top.material.emissiveIntensity = home >= 12 ? 3.4 : 0.05 + share * 0.5;
    this.top.rotation.y = Math.atan2(camera.position.x, camera.position.z);
    this.stallLight.emissiveIntensity = 0.5 + share * 2.2;
    this.bulbs.uniforms.uHome.value += (share - this.bulbs.uniforms.uHome.value) * Math.min(1, dt * 1.5);
    this.bulbs.uniforms.uTime.value = time;
  }
}
