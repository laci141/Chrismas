// Snow on the ground: the same triangles the game drives on. Steep parts show rock, the trail is groomed,
// wind draws ripples and single crystals sparkle. Lit houses throw warm light on the snow around them.

import * as THREE from 'three';
import { CELL, HALF, N } from '../sim/valley.js';
import { NOISE_GLSL, noisePicture } from './glsl.js';

const TILE = 32; // cells

/** Red: metres to the trail, green: metres to a side path or shortcut. */
function trailMap(valley) {
  const size = 1024;
  const data = new Uint8Array(size * size * 2).fill(255);
  const draw = (x0, z0, channel) => {
    const [cx, cz] = [x0 + HALF, z0 + HALF];
    for (let z = Math.floor(cz - 15); z <= cz + 15; z++) for (let x = Math.floor(cx - 15); x <= cx + 15; x++) {
      if (x < 0 || z < 0 || x >= size || z >= size) continue;
      const d = Math.round(Math.hypot(x + 0.5 - cx, z + 0.5 - cz) * 17);
      const k = (z * size + x) * 2 + channel;
      if (d < data[k]) data[k] = d;
    }
  };
  for (let s = 0; s < valley.length; s += 1.5) { const p = valley.trail(s); draw(p.x, p.z, 0); }
  for (const { points } of valley.paths) points.forEach((p, i) => { draw(p.x, p.z, 1); const q = points[i + 1]; if (q) draw((p.x + q.x) / 2, (p.z + q.z) / 2, 1); });
  const map = new THREE.DataTexture(data, size, size, THREE.RGFormat);
  map.unpackAlignment = 1;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function buildGround(scene, valley, cliff, lamps) {
  const position = new Float32Array(N * N * 3);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) position.set([x * CELL - HALF, valley.ground[z * N + x], z * CELL - HALF], (z * N + x) * 3);
  // One set of corners, cut into tiles, so that only what the camera sees is drawn.
  const whole = new THREE.BufferGeometry();
  whole.setAttribute('position', new THREE.BufferAttribute(position, 3));
  const tiles = [];
  const all = [];
  for (let tz = 0; tz < N - 1; tz += TILE) for (let tx = 0; tx < N - 1; tx += TILE) {
    const index = [];
    const box = new THREE.Box3();
    for (let z = tz; z < tz + TILE; z++) for (let x = tx; x < tx + TILE; x++) {
      const k = z * N + x;
      index.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
      for (const c of [k, k + 1, k + N, k + N + 1]) box.expandByPoint(new THREE.Vector3().fromArray(position, c * 3));
    }
    all.push(...index);
    tiles.push({ index, sphere: box.getBoundingSphere(new THREE.Sphere()) });
  }
  whole.setIndex(all);
  whole.computeVertexNormals();
  cliff.wrapS = cliff.wrapT = THREE.RepeatWrapping;
  const trail = trailMap(valley);
  const dress = (shader) => {
    Object.assign(shader.uniforms, { uNoise: { value: noisePicture() }, uCliff: { value: cliff }, uTrail: { value: trail }, uLamps: { value: lamps } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW, vN; uniform sampler2D uCliff, uTrail; uniform vec3 uLamps[13];
        ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `
        vec3 wn = normalize(vN); float far = length(cameraPosition - vW);
        vec2 ways = texture2D(uTrail, (vW.xz + 512.) / 1024.).rg * 15.;
        float side = 1. - smoothstep(3.9, 5.0, ways.g); float trail = max(1. - smoothstep(7.2, 8.6, ways.r), side);
        float drift = vnoise(vW.xz * .05) * .6 + vnoise(vW.xz * .21) * .4;
        vec3 snow = mix(vec3(.70, .77, .92), vec3(.93, .95, 1.), drift);
        snow = mix(snow, vec3(.66, .73, .88) * (.94 + .12 * vnoise(vW.xz * vec2(1.7, 1.7))), trail * .85);
        // Two worn tracks and a low bank of snow show the side paths.
        snow *= 1. - .16 * side * smoothstep(.75, .35, abs(ways.g - 1.1)); snow += .10 * smoothstep(1.1, .0, abs(ways.g - 5.3)) * (1. - smoothstep(8.6, 7.2, ways.r));
        float rock = smoothstep(.82, .66, wn.y + (vnoise(vW.xz * .16) - .5) * .22) * (1. - trail);
        if (rock > .01) {
          vec3 w = pow(abs(wn), vec3(4.)); w.y *= .15; w /= w.x + w.y + w.z;
          vec3 stone = texture2D(uCliff, vW.zy * .06).rgb * w.x + texture2D(uCliff, vW.xz * .06).rgb * w.y + texture2D(uCliff, vW.xy * .06).rgb * w.z;
          snow = mix(snow, stone * .9, rock);
        }
        diffuseColor.rgb = snow;`)
      .replace('#include <normal_fragment_maps>', `
        if (far < 90.) {
          vec2 q = vW.xz * vec2(.9, .55) + vnoise(vW.xz * .12) * 3.; float e = .25;
          float a = vnoise(q * 1.6), bx = vnoise((q + vec2(e, 0.)) * 1.6), bz = vnoise((q + vec2(0., e)) * 1.6);
          vec3 tilt = vec3(a - bx, 0., a - bz) * (.75 - .5 * trail) * (1. - far / 90.) * (1. - rock);
          normal = normalize(normal + (viewMatrix * vec4(tilt, 0.)).xyz);
        }`)
      .replace('#include <emissivemap_fragment>', `
        if (dot(vW.xz, vW.xz) < 9500.) {
          float warm = 0.;
          for (int i = 0; i < 13; i++) { vec2 to = vW.xz - uLamps[i].xy; warm += uLamps[i].z * exp(-dot(to, to) / (i == 12 ? 260. : 60.)); }
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .56, .22) * warm;
        }
        if (far < 60.) {
          vec2 grid = vW.xz * 26.; vec2 cell = floor(grid); float dot_ = 1. - smoothstep(.12, .34, length(fract(grid) - .5)); float pick = hash12(cell);
          float turn = sin(dot(cell, vec2(12.7, 4.3)) + dot(cameraPosition, vec3(1.7, .9, 1.3)) * .9);
          totalEmissiveRadiance += vec3(.75, .88, 1.) * step(.988, pick) * smoothstep(.86, 1., turn) * 1.7 * dot_ * smoothstep(3., 9., far) * (1. - far / 60.) * (1. - rock);
        }`);
  };
  // Snow hardly shines, so "Low" can do without the shine; that saves much, as snow fills half of the picture.
  const [full, simple] = [new THREE.MeshStandardMaterial({ roughness: 0.92 }), new THREE.MeshLambertMaterial()];
  full.onBeforeCompile = simple.onBeforeCompile = dress;
  const meshes = tiles.map(({ index, sphere }) => {
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) g.setAttribute(name, whole.attributes[name]);
    g.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
    g.boundingSphere = sphere;
    const mesh = new THREE.Mesh(g, full);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  });
  return { setLow(low) { for (const m of meshes) m.material = low ? simple : full; } };
}
