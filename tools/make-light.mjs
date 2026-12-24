// Lighter triangles for graphics "Low": writes the list `light` into the three models. Run after build-models.py.
// Usage: npm install && node tools/make-light.mjs [share of the triangles, 0.35]
// Corners stay where they are, so pictures, joints and colours fit without any other change.

import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

const share = Number(process.argv[2] ?? 0.35);
const decode = (text, Type) => { const b = Buffer.from(text, 'base64'); return new Type(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

await MeshoptSimplifier.ready;
for (const name of ['reindeer', 'sleigh', 'driver']) {
  const file = new URL(`../assets/${name}.json`, import.meta.url);
  const data = JSON.parse(readFileSync(file));
  const index = Uint32Array.from(decode(data.index, Uint16Array));
  const place = Float32Array.from(decode(data.pos, Int16Array), (v) => (v / 32767) * data.reach);
  const uv = Float32Array.from(decode(data.uv, Uint16Array), (v) => v / 65535);
  const [light, error] = MeshoptSimplifier.simplifyWithAttributes(index, place, 3, uv, 2, [0.5, 0.5], null, Math.floor((index.length * share) / 3) * 3, 0.05);
  data.light = Buffer.from(Uint16Array.from(light).buffer).toString('base64');
  writeFileSync(file, JSON.stringify(data));
  console.log(`${name}: ${index.length / 3} -> ${light.length / 3} triangles, error ${error.toFixed(4)}`);
}
