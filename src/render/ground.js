// Snow on the ground: the same triangles the game drives on. Steep parts show rock, the trail is groomed,
// wind draws ripples and single crystals sparkle. Lit houses throw warm light on the snow around them.

import * as THREE from 'three';
import { CELL, HALF, N } from '../sim/valley.js';
import { NOISE_GLSL } from './glsl.js';

function trailMap(valley) {
  const size = 1024;
  const near = new Float32Array(size * size).fill(15);
  for (let s = 0; s < valley.length; s += 1.5) {
    const p = valley.trail(s);
    const [cx, cz] = [p.x + HALF, p.z + HALF];
    for (let z = Math.floor(cz - 15); z <= cz + 15; z++) for (let x = Math.floor(cx - 15); x <= cx + 15; x++) {
      if (x < 0 || z < 0 || x >= size || z >= size) continue;
      const d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (d < near[z * size + x]) near[z * size + x] = d;
    }
  }
  const map = new THREE.DataTexture(Uint8Array.from(near, (d) => Math.round(d * 17)), size, size, THREE.RedFormat);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function buildGround(scene, valley, cliff, lamps) {
  const position = new Float32Array(N * N * 3);
  const index = [];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const k = z * N + x;
    position.set([x * CELL - HALF, valley.ground[k], z * CELL - HALF], k * 3);
    if (x < N - 1 && z < N - 1) index.push(k, k + N, k + 1, k + 1, k + N, k + N + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  cliff.wrapS = cliff.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uCliff: { value: cliff }, uTrail: { value: trailMap(valley) }, uLamps: { value: lamps } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vW, vN; uniform sampler2D uCliff, uTrail; uniform vec3 uLamps[13];
        ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', `
        vec3 wn = normalize(vN); float far = length(cameraPosition - vW);
        float trail = 1. - smoothstep(7.2, 8.6, texture2D(uTrail, (vW.xz + 512.) / 1024.).r * 15.);
        float drift = vnoise(vW.xz * .05) * .6 + vnoise(vW.xz * .21) * .4;
        vec3 snow = mix(vec3(.70, .77, .92), vec3(.93, .95, 1.), drift);
        snow = mix(snow, vec3(.66, .73, .88) * (.94 + .12 * vnoise(vW.xz * vec2(1.7, 1.7))), trail * .85);
        float rock = smoothstep(.74, .56, wn.y + (vnoise(vW.xz * .16) - .5) * .22) * (1. - trail);
        if (rock > .01) {
          vec3 w = pow(abs(wn), vec3(4.)); w /= w.x + w.y + w.z;
          vec3 stone = texture2D(uCliff, vW.zy * .06).rgb * w.x + texture2D(uCliff, vW.xz * .06).rgb * w.y + texture2D(uCliff, vW.xy * .06).rgb * w.z;
          snow = mix(snow, stone * .8, rock);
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
  const mesh = new THREE.Mesh(g, material);
  mesh.receiveShadow = true;
  scene.add(mesh);
}
