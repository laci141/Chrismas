// Snowy trees from photographs, after the plants of Touge Night: a star of crossed cards that share one
// picture, plus level cards with the crown seen from above. Cards seen edge-on are left out.

import * as THREE from 'three';
import { Field } from './field.js';

const CANOPY = 256; // square at the lower right of every plant picture
const KINDS = { spruce: { height: 14.5, root: 0.5 }, cedar: { height: 13, root: 0.5 }, pine: { height: 10, root: 0.354 } };
const kindOf = (t, i) => (t.pine ? 'pine' : i % 4 ? 'spruce' : 'cedar');

/** @param cards upright cards; the simple shape for far away has two and no crown from above */
export function starGeometry({ height, root }, image, cards = 4) {
  const share = (image.width - CANOPY) / image.width;
  const half = (height * (image.width - CANOPY)) / image.height / 2;
  const data = { position: [], normal: [], aRight: [], aUp: [], uv: [] };
  const index = [];
  const card = (centre, r, u, w, h, box) => {
    const at = data.position.length / 3;
    const n = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]];
    for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) data.position.push(centre[k] + r[k] * a * w + u[k] * b * h);
      data.normal.push(...n);
      data.aRight.push(...r);
      data.aUp.push(...u);
      data.uv.push(box[0] + ((box[2] - box[0]) * (a + 1)) / 2, box[1] + (box[3] - box[1]) * b);
    }
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  const shift = (0.5 - root) * 2 * half;
  for (let i = 0; i < cards; i++) {
    const a = (i / cards) * Math.PI;
    card([Math.cos(a) * shift, 0, Math.sin(a) * shift], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], half, height, [0.002, 0, share - 0.002, 1]);
  }
  for (const [y, k] of cards < 4 ? [] : [[0.3, 0.95], [0.52, 0.72], [0.74, 0.42]]) {
    const w = half * k;
    card([0, height * y, w], [1, 0, 0], [0, 0, -1], w, w * 2, [share + 0.004, 0, 1, CANOPY / image.height - 0.002]);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, list] of Object.entries(data)) g.setAttribute(name, new THREE.Float32BufferAttribute(list, name === 'uv' ? 2 : 3));
  g.setIndex(index);
  return g;
}

export function treeMaterial(map, normals, tall, time) {
  const material = new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uNormals: { value: normals }, uPicture: { value: new THREE.Vector2(map.image.width, map.image.height) }, uTall: { value: tall }, uTime: time });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aRight, aUp; uniform float uTall, uTime; varying vec3 vCardN, vCardR, vCardU, vPlant;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float bend = position.y / uTall; bend *= bend * uTall * .010;
        transformed.x += bend * sin(uTime * 1.1 + instanceMatrix[3].x * .7);
        transformed.z += bend * sin(uTime * .83 + instanceMatrix[3].z * .7);
        mat3 turn = mat3(instanceMatrix);
        vCardN = normalize(turn * normal); vCardR = normalize(turn * aRight); vCardU = normalize(turn * aUp);
        vPlant = (instanceMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNormals; uniform vec2 uPicture; varying vec3 vCardN, vCardR, vCardU, vPlant;')
      .replace('#include <map_fragment>', `
        vec3 eye = cameraPosition - vPlant;
        float facing = dot(normalize(eye), vCardN);
        float grain = fract(52.98 * fract(dot(floor(gl_FragCoord.xy), vec2(.0671, .00584))));
        if (abs(facing) < .16 + grain * .16) discard;
        // A tree right in front of the camera dissolves instead of hiding the sleigh.
        if (length(eye) < 3. + grain * 4.) discard;
        vec4 leaf = texture2D(map, vMapUv);
        vec2 step2 = fwidth(vMapUv) * uPicture;
        leaf.a *= 1. + .28 * max(0., log2(max(max(step2.x, step2.y), 1e-4)));
        diffuseColor *= leaf;`)
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.;
        vec3 relief = texture2D(uNormals, vMapUv).xyz * 2. - 1.;
        vec3 world = relief.x * vCardR + relief.y * vCardU + relief.z * vCardN * sign(facing);
        if (abs(vCardN.y) < .5) {
          vec3 toEye = normalize(vec3(eye.x, 0., eye.z) + 1e-4);
          vec3 across = vec3(toEye.z, 0., -toEye.x);
          world = relief.x * sign(dot(vCardR, across)) * across + vec3(0., relief.y, 0.) + relief.z * toEye;
        }
        vec3 normal = normalize((viewMatrix * vec4(world, 0.)).xyz);
        vec3 nonPerturbedNormal = normal;`);
  };
  return material;
}

/** @returns one field for each kind of tree */
export function plantTrees(scene, trees, pictures, time) {
  const object = new THREE.Object3D();
  return Object.entries(KINDS).map(([name, kind]) => {
    const map = pictures[name];
    const spots = trees.filter((t, i) => kindOf(t, i) === name).map((t) => {
      object.position.set(t.x, t.y - 0.25, t.z);
      object.rotation.y = t.turn;
      object.scale.setScalar(t.scale);
      object.updateMatrix();
      return { x: t.x, z: t.z, matrix: object.matrix.clone(), color: new THREE.Color().setScalar(t.tone * (name === 'spruce' ? 1.7 : 1)) };
    });
    return new Field(scene, spots, starGeometry(kind, map.image), treeMaterial(map, pictures[`${name}-normal`], kind.height, time), { size: 9, light: starGeometry(kind, map.image, 2) });
  });
}

/** The decorated tree in the middle of the village. */
export function bigTree(pictures, time, height) {
  const map = pictures['christmas-tree'];
  const mesh = new THREE.InstancedMesh(starGeometry({ height, root: 0.5 }, map.image), treeMaterial(map, pictures['christmas-tree-normal'], height * 3, time), 1);
  mesh.setMatrixAt(0, new THREE.Matrix4().setPosition(0, -0.3, 0));
  mesh.setColorAt(0, new THREE.Color(1.6, 1.6, 1.6));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
