// Church, cabins, bakery and market stalls. Each is a photograph of the front, cut along the snowy roof, with
// walls and roof built behind it. All numbers are pixels of the picture when it is 2576 wide.

import * as THREE from 'three';
import { flat, Sheet } from './photoKit.js';

const FRONT = 1258;
const DEEP = 9;
const SNOW = [930, 759, 990, 775]; // a clean piece of the roof of the cabin

const HOUSES = {
  church: { middle: 326, wall: [95, 558, 955], side: [428, 955, 556, 1258], tiles: 3, wood: [110, 1140, 150, 1190],
    roof: [[50, 945], [58, 890], [110, 820], [200, 740], [290, 676], [326, 657], [362, 676], [450, 745], [540, 825], [592, 885], [606, 945]], hang: 1056,
    tower: { x: [245, 408], y: [520, 760], spire: [219, 434, 522, 205], z: -0.6 } },
  cabin: { middle: 961, wall: [700, 1222, 985], side: [1046, 985, 1212, 1258], tiles: 3, wood: [735, 1170, 880, 1235],
    roof: [[634, 975], [650, 915], [720, 870], [820, 800], [900, 758], [961, 748], [1025, 760], [1100, 805], [1190, 862], [1272, 915], [1291, 975]], hang: 1078, chimney: [1097, 1180, 700, 850] },
  chalet: { middle: 1615, wall: [1366, 1863, 830], side: [1698, 830, 1860, 1258], tiles: 3, wood: [1375, 1165, 1530, 1235],
    roof: [[1287, 782], [1302, 722], [1380, 685], [1470, 625], [1550, 580], [1615, 567], [1680, 580], [1760, 625], [1850, 680], [1928, 725], [1944, 782]], hang: 893, chimney: [1453, 1515, 562, 632] },
  bakery: { middle: 2249, wall: [2034, 2463, 835], side: [2040, 835, 2205, 1258], tiles: 3, wood: [2040, 990, 2190, 1008],
    roof: [[1966, 795], [1978, 745], [2050, 690], [2130, 610], [2200, 545], [2249, 530], [2300, 545], [2370, 612], [2450, 690], [2520, 748], [2532, 795]], hang: 905, chimney: [2358, 2413, 552, 645] },
};

/** Walls, roof and cut-out front. `z0` is the front, `deep` how far it goes back. */
function gabled(p, { wall: [x0, x1, eave], side, tiles, roof, hang, snow = SNOW }, z0, deep, base) {
  const back = z0 - deep;
  const shape = [...roof, [roof.at(-1)[0], hang], [x1 + 14, hang], [x1 + 14, base], [x0 - 14, base], [x0 - 14, hang], [roof[0][0], hang]];
  const contour = shape.map(([x, y]) => new THREE.Vector2(x, -y));
  const list = [];
  for (const [i, k, m] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    let t = [shape[i], shape[k], shape[m]];
    if ((t[1][0] - t[0][0]) * (t[0][1] - t[2][1]) - (t[0][1] - t[1][1]) * (t[2][0] - t[0][0]) < 0) t = [t[0], t[2], t[1]];
    list.push(p.shape(t.map(([x, y]) => [x, y, z0])));
    list.push(p.patch([t[0], t[2], t[1]].map(([x, y]) => [p.X(x), p.Y(y), back]), [t[0], t[2], t[1]]));
  }
  for (const [s, x] of [[1, x1], [-1, x0]]) list.push(p.side(s, x, [eave - 6, base], [z0 - 0.02, back + 0.02], side, tiles));
  // Snow on the roof.
  const [u0, v0, u1, v1] = snow;
  for (let i = 0; i < roof.length - 1; i++) {
    const at = (n, z) => [p.X(roof[n][0]), p.Y(roof[n][1]), z];
    list.push(p.patch([at(i, z0), at(i + 1, z0), at(i + 1, back), at(i, back)], [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]));
  }
  return list;
}

function block(p, [x0, x1, y0, y1], z0, deep) {
  const box = [x0, y0, x1, y1];
  return [p.face(box, z0), p.back(box, z0 - deep, box), p.side(1, x1, [y0, y1], [z0, z0 - deep], box), p.side(-1, x0, [y0, y1], [z0, z0 - deep], box)];
}

function finish(list) {
  for (const g of list) g.deleteAttribute('normal');
  const g = flat(list);
  g.computeVertexNormals();
  return g;
}

/** Front at z = 0 looking along +z, centred on x = 0. */
export function buildingGeometry(name) {
  const h = HOUSES[name];
  const p = new Sheet({ cut: [30, 195, 2520, 1075], scale: 0.0165, middle: h.middle, ground: FRONT });
  const list = gabled(p, h, 0, DEEP, FRONT);
  if (h.chimney) {
    const [x0, x1, y0, y1] = h.chimney;
    const deep = (x1 - x0) * p.scale;
    list.push(...block(p, [x0, x1, y0, y1 + 60], -3, deep), p.deck(1, [x0, x1], y0 + 14, [-3, -3 - deep], SNOW));
  }
  if (h.tower) {
    const { x, y, spire: [s0, s1, base, tip], z } = h.tower;
    const deep = (x[1] - x[0]) * p.scale;
    list.push(...block(p, [...x, ...y], z, deep));
    const over = ((s1 - s0) * p.scale - deep) / 2;
    const c = [[s0, z + over], [s1, z + over], [s1, z - deep - over], [s0, z - deep - over]].map(([px, pz]) => [p.X(px), p.Y(base), pz]);
    const top = [0, p.Y(tip), z - deep / 2];
    const source = [[s0 + 16, base - 8], [s1 - 16, base - 8], [326, tip + 6]];
    for (let i = 0; i < 4; i++) list.push(p.patch([c[i], c[(i + 1) % 4], top], source));
    list.push(p.patch([c[3], c[2], c[1], c[0]], [[250, 660], [400, 660], [400, 700], [250, 700]]));
  }
  return finish(list);
}

/** The three stalls: ornaments, gingerbread, toys. */
export function stallGeometry(kind) {
  const dx = [0, 840, 1681][kind];
  const move = (list) => list.map(([x, y]) => [x + dx, y]);
  const middle = 448 + dx;
  const wall = [[148, 756], [984, 1592], [1820, 2428]][kind];
  const p = new Sheet({ cut: [40, 355, 2510, 745], scale: 0.0058, middle, ground: 1092 });
  const plank = [wall[0] + 40, 905, wall[1] - 40, 1062];
  const stall = {
    wall: [...wall, 585], side: plank, tiles: 1, snow: [420 + dx, 372, 480 + dx, 384], hang: 645,
    roof: move([[50, 560], [66, 520], [120, 486], [230, 440], [330, 394], [400, 370], [448, 364], [500, 372], [560, 400], [650, 454], [760, 500], [835, 530], [862, 570]]),
  };
  return finish(gabled(p, stall, 1.1, 2.3, 1092));
}

// Front, bow and size of the presents in the picture.
const GIFTS = [
  { front: [178, 330, 722, 650], bow: [205, 97, 695, 308], size: [1, 0.62, 0.8] },
  { front: [984, 335, 1594, 650], bow: [1045, 112, 1537, 324], size: [1, 0.6, 0.8] },
  { front: [1842, 335, 2402, 650], bow: [1903, 115, 2330, 310], size: [1, 0.64, 0.8] },
  { front: [172, 862, 732, 1296], bow: null, size: [1, 0.8, 0.45] },
  { front: [1950, 938, 2292, 1370], bow: [1952, 784, 2293, 946], size: [0.62, 0.86, 0.62] },
];

/** One present, standing on y = 0. `size` in metres is the width of a wide one. */
export function giftGeometry(kind, size) {
  const { front, bow, size: [w, h, d] } = GIFTS[kind % GIFTS.length];
  const p = new Sheet({ cut: [150, 85, 2280, 1300], scale: 1, middle: 0, ground: 0 });
  const box = new THREE.BoxGeometry(w * size, h * size, d * size).translate(0, (h * size) / 2, 0).toNonIndexed();
  const list = [p.dress(box, front)];
  if (bow) {
    const [x0, y0, x1, y1] = bow;
    const wide = 0.86 * w * size;
    const high = (wide * (y1 - y0)) / (x1 - x0);
    for (const turn of [0, Math.PI / 2]) for (const flip of [0, Math.PI]) list.push(p.dress(new THREE.PlaneGeometry(wide, high), [x0, y0, x1, y1]).toNonIndexed().translate(0, h * size + high * 0.42, 0).rotateY(turn + flip));
  }
  return finish(list);
}
