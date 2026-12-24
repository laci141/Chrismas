// Value noise and a hash for ground and sky. The noise comes from a small picture: one look instead of
// four computed corners, which counts on a phone. Materials that use it need the uniform `uNoise`.

import * as THREE from 'three';
import { createRng } from '../core/math.js';

const SIZE = 256;

let picture;
export function noisePicture() {
  if (picture) return picture;
  const rng = createRng(20);
  // Half floats, so that slopes made from small differences stay smooth.
  const data = Uint16Array.from({ length: SIZE * SIZE }, () => THREE.DataUtils.toHalfFloat(rng()));
  picture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RedFormat, THREE.HalfFloatType);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = picture.minFilter = THREE.LinearFilter;
  picture.needsUpdate = true;
  return picture;
}

export const NOISE_GLSL = /* glsl */ `
  uniform sampler2D uNoise;
  float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return texture2D(uNoise, (i + f + .5) / 256.).r; }
`;
