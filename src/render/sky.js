// Night sky. The Milky Way follows the horizon, so it stands over the mountains in every direction.
// It is dark at first and comes back piece by piece with every star that is brought home.

import * as THREE from 'three';
import { NOISE_GLSL, noisePicture } from './glsl.js';

export class Sky {
  constructor(scene, picture) {
    this.uniforms = { uNoise: { value: noisePicture() }, uPicture: { value: picture }, uHome: { value: 0 }, uAurora: { value: 0 }, uTime: { value: 0 } };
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
          // The band runs along the horizon, four times round and mirrored in turn.
          float el = asin(clamp(d.y, -1., 1.)); float turn = atan(d.x, d.z) / 1.5707963 + 2.3;
          float f = fract(turn); f = mod(floor(turn), 2.) > .5 ? 1. - f : f;
          vec2 uv = vec2(f, (el - .10) / .61), wide = vec2(turn, uv.y);
          vec2 gx = dFdx(wide), gy = dFdy(wide);
          if (abs(gx.x) + abs(gy.x) > .5) gx.x = gy.x = 0.;
          vec3 sky = textureGrad(uPicture, clamp(uv, .002, .998), gx * .7, gy * .7).rgb;
          float fade = smoothstep(0., .10, uv.y) * smoothstep(1., .72, uv.y);
          float piece = vnoise(d.xz * 5. + d.y * 3. + 20.) * .6 + vnoise(d.xz * 13. + d.y * 9. + 50.) * .25 + .06; // no seams: made from the direction
          float lit = smoothstep(piece, piece + .1, uHome * 1.06);
          c += (pow(sky, vec3(1.5)) * 2.6 + sky * .16) * mix(.05, 1., lit) * fade;
          c += vec3(1., .75, .35) * sky * 1.5 * lit * fade * (1. - smoothstep(piece + .1, piece + .22, uHome * 1.06));
          // Higher up only single stars, from a quiet part of the picture.
          vec2 high = vec2(.5) + d.xz / (d.y + .6) * vec2(.32, .8);
          vec3 few = textureGrad(uPicture, fract(high), dFdx(high) * .7, dFdy(high) * .7).rgb;
          c += few * few * few * 1.6 * (1. - fade) * smoothstep(.45, .75, el);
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
    dome.renderOrder = 2; // after everything solid: what is hidden costs nothing
    scene.add(dome);
  }

  addMountains(scene, picture) {
    const map = picture.clone();
    map.wrapS = THREE.MirroredRepeatWrapping;
    map.repeat.x = 6;
    map.needsUpdate = true;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1180, 1180, 384, 72, 1, true), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, color: new THREE.Color(1.5, 1.75, 2.5), alphaTest: 0.5 }));
    ring.position.y = 122;
    ring.renderOrder = 1;
    scene.add(ring);
  }

  update(time, home, aurora) {
    this.uniforms.uTime.value = time;
    this.uniforms.uHome.value = home;
    this.uniforms.uAurora.value = aurora;
  }
}
