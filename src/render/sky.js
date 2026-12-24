// Night sky. The Milky Way picture lies on both sides of the dome, so it is seen in either direction.
// It is dark at first and comes back piece by piece with every star that is brought home.

import * as THREE from 'three';
import { NOISE_GLSL } from './glsl.js';

export class Sky {
  constructor(scene, picture) {
    this.uniforms = { uPicture: { value: picture }, uHome: { value: 0 }, uAurora: { value: 0 }, uTime: { value: 0 } };
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `
        varying vec3 vDir; uniform sampler2D uPicture; uniform float uHome, uAurora, uTime;
        ${NOISE_GLSL}
        void main(){
          vec3 d = normalize(vDir); float up = max(d.y, 0.);
          vec3 c = mix(vec3(.050, .080, .165), vec3(.006, .011, .034), pow(min(up * 1.5, 1.), .6));
          c += vec3(.035, .030, .045) * exp(-up * 9.);
          float side = d.z < 0. ? -1. : 1.;
          vec3 f = vec3(0., .50, side * .866), r = vec3(side, 0., 0.), u = cross(f, r);
          float a = dot(d, f);
          if (a > .05) {
            vec2 q = vec2(dot(d, r), dot(d, u)) / a;
            vec2 uv = vec2(q.x / 2.7, q.y / 1.52) + .5;
            if (all(greaterThan(uv, vec2(0.))) && all(lessThan(uv, vec2(1.)))) {
              vec3 sky = texture2D(uPicture, uv).rgb;
              float piece = vnoise(uv * vec2(7., 4.) + side * 9.) * .6 + vnoise(uv * vec2(17., 10.)) * .25 + .06;
              float lit = smoothstep(piece, piece + .1, uHome * 1.06);
              float glint = .9 + .25 * sin(uTime * 2.3 + hash12(floor(uv * 900.)) * 40.);
              c += sky * sky * (.05 + 2.3 * lit * glint) + sky * .24 * lit;
              // The edge of a piece that is just coming back shines for a moment.
              c += vec3(1., .75, .35) * sky * 1.5 * lit * (1. - smoothstep(piece + .1, piece + .22, uHome * 1.06));
            }
          }
          if (uAurora > .01 && d.y > .02) {
            vec2 p = d.xz / (d.y + .28);
            float wave = vnoise(p * vec2(1.3, 1.) + vec2(uTime * .03, 0.)) * 4.;
            float band = pow(1. - abs(sin(p.x * 1.1 + wave)), 5.);
            float rays = .55 + .45 * vnoise(vec2(p.x * 16. + wave * 3., uTime * .35));
            c += mix(vec3(.05, .75, .38), vec3(.42, .16, .62), smoothstep(.12, .5, d.y)) * band * rays * uAurora * .34 * smoothstep(.04, .2, d.y) * (1. - smoothstep(.45, .8, d.y));
          }
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), material);
    dome.frustumCulled = false;
    dome.renderOrder = -10;
    scene.add(dome);
  }

  addMountains(scene, picture) {
    const map = picture.clone();
    map.wrapS = THREE.MirroredRepeatWrapping;
    map.repeat.x = 6;
    map.needsUpdate = true;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1180, 1180, 384, 72, 1, true), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, color: new THREE.Color(1.5, 1.75, 2.5), alphaTest: 0.5 }));
    ring.position.y = 122;
    ring.renderOrder = -9;
    scene.add(ring);
  }

  update(time, home, aurora) {
    this.uniforms.uTime.value = time;
    this.uniforms.uHome.value = home;
    this.uniforms.uAurora.value = aurora;
  }
}
