// The pictures. All of them are needed for the first frame, so they load together.

import * as THREE from 'three';

const FILES = { cedar: true, 'cedar-normal': false, pine: true, 'pine-normal': false, cliff: true, range: true, planks: true, barrel: true, timbered: true, 'timbered-glow': true, 'sky-milkyway': true };

export async function loadAssets(onProgress = () => {}) {
  const loader = new THREE.TextureLoader();
  const names = Object.keys(FILES);
  let done = 0;
  const list = await Promise.all(names.map(async (name) => {
    const texture = await loader.loadAsync(`assets/${name}.webp`);
    if (FILES[name]) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    onProgress(++done / names.length);
    return [name, texture];
  }));
  return Object.fromEntries(list);
}
