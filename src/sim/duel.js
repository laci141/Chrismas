// A ghost lap as text that fits into a link, and back. Everything a friend needs is in the link itself, no server.
// Bytes: version, valley, name, time in ms, number of samples, then x, y, z and heading as changes of the change, and a check sum.

import { RATE } from './race.js';
import { VALLEYS } from './valley.js';

export const VERSION = 5; // changes with everything that makes laps faster or slower
const STEPS = [10, 20, 10, 40]; // parts of a metre, and of a radian
const [SHORTEST, LONGEST] = [10, 900]; // seconds
const MOST = 12000; // characters; a usual lap needs about 1200
const REACH = 5000; // metres from the middle of the valley

/** Name of a driver as it may be shown: one line, at most 12 characters. */
export const cleanName = (name) => [...String(name).replace(/[\p{C}\p{Z}]+/gu, ' ').trim()].slice(0, 12).join('').trim() || 'Player';

const sum = (bytes) => bytes.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261) & 0xffff;

async function squeeze(bytes, Stream, most = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw')).getReader();
  const out = [];
  for (let size = 0; ;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) { reader.cancel().catch(() => {}); throw new Error('too long'); }
    out.push(value);
  }
  return new Uint8Array(await new Blob(out).arrayBuffer());
}

const toText = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const toBytes = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** @returns text for the link, or null when the lap is too long to send */
export async function packLap({ name, time, trace, valley = VALLEYS[0] }) {
  if (!trace?.length || time > LONGEST) return null;
  const out = [VERSION, VALLEYS.indexOf(valley)];
  const put = (v) => { let u = v < 0 ? -2 * v - 1 : 2 * v; while (u > 127) { out.push((u % 128) + 128); u = Math.floor(u / 128); } out.push(u); };
  const letters = new TextEncoder().encode(cleanName(name));
  put(letters.length);
  out.push(...letters);
  put(Math.round(time * 1000));
  put(trace.length);
  STEPS.forEach((step, k) => {
    let last = 0;
    let change = 0;
    for (const p of trace) {
      const v = Math.round(p[k] * step);
      put(v - last - change);
      change = v - last;
      last = v;
    }
  });
  const check = sum(out);
  out.push(check & 255, check >> 8);
  const bytes = Uint8Array.from(out);
  // Older browsers cannot compress; their links are longer but work too.
  const text = globalThis.CompressionStream ? `z${toText(await squeeze(bytes, CompressionStream))}` : `r${toText(bytes)}`;
  return text.length > MOST ? null : text;
}

/** @returns {name, time, trace, valley}, or null when the text is damaged, cut off or from another version */
export async function unpackLap(text) {
  try {
    if (!/^[zr][\w-]+$/.test(text) || text.length > MOST) return null;
    let bytes = toBytes(text.slice(1));
    if (text[0] === 'z') bytes = await squeeze(bytes, DecompressionStream, 65536);
    const end = bytes.length - 2;
    if (bytes[0] !== VERSION || sum(bytes.subarray(0, end)) !== (bytes[end] | (bytes[end + 1] << 8))) return null;
    const valley = VALLEYS[bytes[1]];
    if (!valley) return null;
    let at = 2;
    const get = () => {
      let u = 0;
      for (let f = 1; ; f *= 128) {
        if (at >= end || f > 2 ** 35) throw new Error('cut off');
        const b = bytes[at++];
        u += (b & 127) * f;
        if (b < 128) return u % 2 ? -(u + 1) / 2 : u / 2;
      }
    };
    const letters = get();
    if (letters < 1 || at + letters > end) return null;
    const name = cleanName(new TextDecoder().decode(bytes.subarray(at, at += letters)));
    const time = get() / 1000;
    const count = get();
    if (!(time >= SHORTEST && time <= LONGEST) || Math.abs(count - time / RATE) > 3) return null;
    const trace = Array.from({ length: count }, () => []);
    for (const step of STEPS) {
      let v = 0;
      let change = 0;
      for (const p of trace) { change += get(); v += change; p.push(v / step); }
    }
    if (at !== end || trace.some((p) => p.some((v) => !(Math.abs(v) < REACH)))) return null;
    return { name, time, trace, valley };
  } catch {
    return null;
  }
}
