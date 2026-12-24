// Many equal things spread over the valley: trees, rocks, poles. Only those in view are drawn; the ones
// near the player also throw shadows, the far ones may use a simpler shape.

import * as THREE from 'three';

const SHADOW = 78; // metres; the shadow picture reaches 48 to each side

export class Field {
  /** @param spots x, z, matrix, color (optional)  @param size radius of the largest one in metres */
  constructor(scene, spots, geometry, material, { shadow = true, size = 6, light = null } = {}) {
    Object.assign(this, { spots, size, geometry, light });
    const make = (casts) => {
      const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
      if (spots[0]?.color) mesh.setColorAt(0, spots[0].color);
      mesh.frustumCulled = false;
      mesh.castShadow = casts;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    [this.near, this.far] = [make(shadow), make(false)];
  }

  set receiveShadow(on) { this.near.receiveShadow = this.far.receiveShadow = on; }

  /** Graphics "Low" uses the simpler shape far away. */
  setLow(low) { if (this.light) this.far.geometry = low ? this.light : this.geometry; }

  /** @param view x, z, and the direction (sin, cos) and half width (cosine) of what the camera sees */
  update({ x, z, sin, cos, half }) {
    const count = [0, 0];
    const wide = Math.sqrt(1 - half * half);
    for (const s of this.spots) {
      const [dx, dz] = [s.x - x, s.z - z];
      const far = Math.hypot(dx, dz);
      const near = far < SHADOW;
      // Distance to the edge of the view, positive outside.
      if (!near && Math.abs(dx * cos - dz * sin) * half - (dx * sin + dz * cos) * wide > this.size) continue;
      const mesh = near ? this.near : this.far;
      const i = count[near ? 0 : 1]++;
      mesh.setMatrixAt(i, s.matrix);
      if (s.color) mesh.setColorAt(i, s.color);
    }
    [this.near, this.far].forEach((mesh, k) => {
      mesh.count = count[k];
      for (const [a, width] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) {
        if (!a) continue;
        a.clearUpdateRanges();
        a.addUpdateRange(0, count[k] * width);
        a.needsUpdate = count[k] > 0;
      }
    });
  }
}
