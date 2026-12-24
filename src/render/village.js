// The village: twelve houses that light up one by one, garlands and the big tree in the middle.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../core/math.js';
import { buildingGeometry, giftGeometry, stallGeometry } from './buildings.js';
import { houseGeometry } from './houses.js';
import { RHYTHM_GLSL } from './rhythm.js';
import { bigTree } from './trees.js';

const TREE = 17;
// Which houses are not half-timbered; the others follow the plan of the valley.
const SPECIAL = { 1: 'bakery', 3: 'church', 5: 'cabin', 7: 'chalet', 9: 'cabin', 11: 'chalet' };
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
      ${RHYTHM_GLSL}
      void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p;
        float on = smoothstep(aFrom - .001, aFrom + .04, uHome);
        // Neighbours take turns, so the whole never gets dark.
        float blink = .22 + .78 * rhythm(uTime + fract(position.x * 7.3 + position.y * 3.1 + position.z * 5.7) * 11.);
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

function photo(map, glow) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, emissiveMap: glow, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.9 });
  // The snow all around lights the shaded sides a little.
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.13, .15, .21);'); };
  return m;
}

export class Village {
  constructor(scene, valley, pictures, time, sprite) {
    this.lit = new Float32Array(12);
    this.lampData = valley.houses.map((h) => new THREE.Vector3(h.x + Math.sin(h.h) * 5, h.z + Math.cos(h.h) * 5, 0));
    this.lampData.push(new THREE.Vector3(0, 0, 0));
    const shapes = [0, 1, 2, 3].map(houseGeometry);
    const special = Object.fromEntries([...new Set(Object.values(SPECIAL))].map((name) => [name, buildingGeometry(name)]));
    this.houses = valley.houses.map((h, i) => {
      const name = SPECIAL[i];
      const mesh = name
        ? new THREE.Mesh(special[name], photo(pictures.village, pictures['village-glow']))
        : new THREE.Mesh(shapes[h.kind], photo(pictures.timbered, pictures['timbered-glow']));
      mesh.position.set(h.x, 0, h.z);
      mesh.rotation.y = h.h;
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      return mesh;
    });
    scene.add(bigTree(pictures, time, TREE));
    const bulbs = [];
    for (let i = 0; i < 190; i++) {
      const k = 1 - Math.sqrt(1 - i / 190);
      const a = i * 2.4; // the golden angle spreads them evenly
      const r = (1 - k) * 4.7 + 0.2;
      bulbs.push({ x: Math.sin(a) * r, y: 2.9 + k * (TREE - 3.6), z: Math.cos(a) * r, color: BULBS[i % 5], from: 0.03 + k * 0.92 });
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
    const barrel = new THREE.MeshStandardMaterial({ map: pictures.barrel, roughness: 0.85 });
    pictures.barrel.wrapS = pictures.barrel.wrapT = THREE.RepeatWrapping;
    this.stallLight = photo(pictures.stalls, pictures['stalls-glow']);
    const shapes = [0, 1, 2].map(stallGeometry);
    // The lathe gives the staves their belly; the picture goes round several times.
    const cask = new THREE.LatheGeometry([[0, 0], [0.34, 0], [0.43, 0.32], [0.45, 0.5], [0.43, 0.68], [0.34, 1], [0.33, 0.96], [0, 0.95]].map((p) => new THREE.Vector2(...p)), 16);
    for (let i = 0; i < cask.attributes.uv.count; i++) cask.attributes.uv.setXY(i, cask.attributes.uv.getX(i) * 3, cask.attributes.position.getY(i));
    valley.stalls.forEach((s, n) => {
      const stall = new THREE.Group();
      const parts = [new THREE.Mesh(shapes[n % 3], this.stallLight), new THREE.Mesh(cask, barrel), new THREE.Mesh(cask, barrel)];
      parts[1].position.set(2.4, 0, 0.6);
      parts[2].position.set(2.6, 0, -0.45);
      for (const p of parts) p.castShadow = p.receiveShadow = true;
      stall.add(...parts);
      stall.position.set(s.x, 0, s.z);
      stall.rotation.y = s.h;
      scene.add(stall);
      stall.updateMatrixWorld();
      for (let k = 0; k < 7; k++) { const v = new THREE.Vector3(-2.1 + k * 0.7, 3.25 + (1 - Math.abs(k - 3) / 3) * 0.85, 1.25).applyMatrix4(stall.matrixWorld); bulbs.push({ x: v.x, y: v.y, z: v.z, color: BULBS[k % 5], from: 0.02 }); }
    });
    // Presents under the big tree.
    const rng = createRng(24);
    const pile = Array.from({ length: 30 }, (_, i) => {
      const a = (i / 30) * Math.PI * 2 + rng() * 0.2;
      const r = 1.7 + (i % 3) * 0.75 + rng() * 0.3;
      return giftGeometry(i, 0.75 + rng() * 0.55).rotateY(a + (rng() - 0.5) * 0.9).translate(Math.sin(a) * r, 0, Math.cos(a) * r);
    });
    const gifts = new THREE.Mesh(mergeGeometries(pile), new THREE.MeshStandardMaterial({ map: pictures.gifts, alphaTest: 0.5, roughness: 0.5 }));
    gifts.castShadow = gifts.receiveShadow = true;
    scene.add(gifts);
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
    this.stallLight.emissiveIntensity = 0.55 + share * 0.9;
    this.bulbs.uniforms.uHome.value += (share - this.bulbs.uniforms.uHome.value) * Math.min(1, dt * 1.5);
    this.bulbs.uniforms.uTime.value = time;
  }
}
