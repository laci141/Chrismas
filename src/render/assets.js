// The pictures and models. All of them are needed for the first frame, so they load together.

import * as THREE from 'three';

const FILES = { cedar: true, 'cedar-normal': false, pine: true, 'pine-normal': false, cliff: true, spruce: true, 'spruce-normal': false, 'christmas-tree': true, 'christmas-tree-normal': false, mountains: true, village: true, 'village-glow': true, stalls: true, 'stalls-glow': true, gifts: true, barrel: true, timbered: true, 'timbered-glow': true, 'sky-milkyway': true, reindeer: true, sleigh: true, 'sleigh-mask': false, driver: true, 'driver-mask': false };
const MODELS = ['reindeer', 'sleigh', 'driver'];

/** A second and a third try, because one lost file would stop the whole game. */
async function stubborn(load) {
  for (let left = 2; ; left--) {
    try { return await load(); } catch (error) {
      if (!left) throw Object.assign(new Error('A file did not arrive', { cause: error }), { network: true });
      await new Promise((ok) => setTimeout(ok, 700));
    }
  }
}

export async function loadAssets(onProgress = () => {}) {
  const loader = new THREE.TextureLoader();
  const names = Object.keys(FILES);
  let done = 0;
  const total = names.length + MODELS.length;
  const pictures = Promise.all(names.map(async (name) => {
    const texture = await stubborn(() => loader.loadAsync(`assets/${name}.webp`));
    if (FILES[name]) texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    onProgress(++done / total);
    return [name, texture];
  }));
  const models = Promise.all(MODELS.map(async (name) => {
    const model = await stubborn(async () => {
      const answer = await fetch(`assets/${name}.json`);
      if (!answer.ok) throw new Error(`${name}.json: ${answer.status}`);
      return answer.json();
    });
    onProgress(++done / total);
    return [name, model];
  }));
  return { pictures: Object.fromEntries(await pictures), models: Object.fromEntries(await models) };
}
