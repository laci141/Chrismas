// Boulders with a cap of snow. One rough shape in three variations, painted with the rock picture.

import * as THREE from 'three';
import { createRng } from '../core/math.js';
import { Field } from './field.js';

function boulder(seed, fine) {
  const g = new THREE.IcosahedronGeometry(1, fine);
  const rng = createRng(seed);
  const cuts = Array.from({ length: 11 }, () => new THREE.Vector3(rng() - 0.5, rng() - 0.35, rng() - 0.5).normalize().multiplyScalar(0.68 + rng() * 0.24));
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Every cut slices the ball with a plane, which leaves flat broken faces.
    for (const c of cuts) { const d = v.dot(c) / c.lengthSq(); if (d > 1) v.addScaledVector(c, 1 - d); }
    p.setXYZ(i, v.x * 1.15, v.y * 0.95, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** @returns one field for each of the three shapes */
export function placeRocks(scene, rocks, picture) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRock = { value: picture };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (instanceMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(instanceMatrix) * normal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW, vN; uniform sampler2D uRock;')
      .replace('#include <map_fragment>', `
        vec3 n = normalize(vN); vec3 w = pow(abs(n), vec3(4.)); w.y *= .15; w /= w.x + w.y + w.z;
        vec3 stone = texture2D(uRock, vW.zy * .22).rgb * w.x + texture2D(uRock, vW.xz * .22).rgb * w.y + texture2D(uRock, vW.xy * .22).rgb * w.z;
        diffuseColor.rgb = mix(stone, vec3(.88, .92, 1.), smoothstep(.74, .92, n.y + (stone.g - .4) * .14)); // snow only on top, columns upright (w.y)`);
  };
  const object = new THREE.Object3D();
  return [0, 1, 2].map((kind) => {
    const spots = rocks.filter((_, i) => i % 3 === kind).map((r) => {
      object.position.set(r.x, r.y + r.size * 0.32, r.z);
      object.rotation.y = r.turn;
      object.scale.setScalar(r.size);
      object.updateMatrix();
      return { x: r.x, z: r.z, matrix: object.matrix.clone() };
    });
    const field = new Field(scene, spots, boulder(31 + kind, 3), material, { light: boulder(31 + kind, 1) });
    field.receiveShadow = true;
    return field;
  });
}
