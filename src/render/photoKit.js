// Tools for buildings made from one straight front photograph, taken over from Touge Night.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BAY = 4; // metres between two columns of vertices

export const flat = (list) => mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));

/** One picture. All `px`, `py` and boxes [x0, y0, x1, y1] are pixels of the raw file; +Z faces the road. */
export class Sheet {
  /** @param cut part [x, y, width, height] of the raw file that is in the texture
   *  @param middle column that stands at x = 0   @param ground row that stands at y = 0 */
  constructor({ cut, scale, middle, ground }) {
    Object.assign(this, { cut, scale, middle, ground });
  }

  X(px) { return (px - this.middle) * this.scale; }

  Y(py) { return (this.ground - py) * this.scale; }

  /** Lays a part of the picture over a shape whose own coordinates run from 0 to 1. */
  dress(geometry, [x0, y0, x1, y1]) {
    const [x, y, w, h] = this.cut;
    const { uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + (x1 - x0) * uv.getX(i) - x) / w, 1 - (y1 - (y1 - y0) * uv.getY(i) - y) / h);
    return geometry;
  }

  /** Free corners [px, py, z], painted straight from the front; three or four, counter-clockwise from the front. */
  shape(corners) {
    const [x, y, w, h] = this.cut;
    const order = corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => [this.X(corners[i][0]), this.Y(corners[i][1]), corners[i][2]]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [(corners[i][0] - x) / w, 1 - (corners[i][1] - y) / h]), 2));
    return g;
  }

  /** Any shape in metres with one corner of `source` for each of its corners. */
  patch(corners, source) {
    const [x, y, w, h] = this.cut;
    const order = corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => corners[i]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(order.flatMap((i) => [(source[i][0] - x) / w, 1 - (source[i][1] - y) / h]), 2));
    return g;
  }

  /** Upright panel facing the road. */
  face([x0, y0, x1, y1], z, source = [x0, y0, x1, y1]) {
    const width = this.X(x1) - this.X(x0);
    return this.dress(new THREE.PlaneGeometry(width, this.Y(y0) - this.Y(y1), Math.max(1, Math.round(width / BAY)), 1), source)
      .translate((this.X(x0) + this.X(x1)) / 2, (this.Y(y0) + this.Y(y1)) / 2, z).toNonIndexed();
  }

  /** Side wall at column px, seen from the right (side 1) or the left (-1), with the picture repeated `tiles` times. */
  side(side, px, [y0, y1], [front, back], source, tiles = 1) {
    const deep = (front - back) / tiles;
    return flat(Array.from({ length: tiles }, (_, i) => this.dress(new THREE.PlaneGeometry(deep, this.Y(y0) - this.Y(y1)), source)
      .rotateY((side * Math.PI) / 2).translate(this.X(px), (this.Y(y0) + this.Y(y1)) / 2, front - deep * (i + 0.5))));
  }

  /** Level panel at row py, seen from above (1) or below (-1). */
  deck(up, [x0, x1], py, [front, back], source) {
    const width = this.X(x1) - this.X(x0);
    return this.dress(new THREE.PlaneGeometry(width, front - back, Math.max(1, Math.round(width / BAY)), 1), source)
      .rotateX((-up * Math.PI) / 2).translate((this.X(x0) + this.X(x1)) / 2, this.Y(py), (front + back) / 2).toNonIndexed();
  }

  /** The wall behind, plain. */
  back([x0, y0, x1, y1], z, source) {
    return this.dress(new THREE.PlaneGeometry(this.X(x1) - this.X(x0), this.Y(y0) - this.Y(y1)), source)
      .rotateY(Math.PI).translate((this.X(x0) + this.X(x1)) / 2, (this.Y(y0) + this.Y(y1)) / 2, z).toNonIndexed();
  }
}
