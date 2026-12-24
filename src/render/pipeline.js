// Scene to screen for Medium and High:
//   1. the scene, multisampled, into one floating-point image;
//   2. a clean copy: broken pixels (NaN, infinity) are replaced by a neighbour. One such pixel would
//      otherwise be spread by the bloom blur into a black band across half the screen;
//   3. bloom, at half resolution;
//   4. grade, tone mapping and output in a single pass.
// Only step 1 pays for multisampling.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { createGrade } from './grade.js';

const CLEAN = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    uniform sampler2D uImage; varying vec2 vUv;
    // Looks at the exponent bits: comparisons with NaN may be optimised away, integers are not.
    bool broken(vec3 c){ return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
    void main(){
      vec3 c = texture2D(uImage, vUv).rgb;
      if (broken(c)) {
        ivec2 at = ivec2(gl_FragCoord.xy); ivec2 last = textureSize(uImage, 0) - 1;
        c = texelFetch(uImage, clamp(at + ivec2(2, 0), ivec2(0), last), 0).rgb;
        if (broken(c)) c = texelFetch(uImage, clamp(at + ivec2(0, 3), ivec2(0), last), 0).rgb;
        if (broken(c)) c = vec3(0.);
      }
      gl_FragColor = vec4(clamp(c, 0., 48.), 1.);
    }`,
};

export class Pipeline {
  constructor(renderer, scene, camera, { samples }) {
    Object.assign(this, { renderer, scene, camera });
    const target = (options) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...options });
    this.sceneTarget = target({ samples });
    this.image = target({ depthBuffer: false });
    this.cleanMaterial = new THREE.ShaderMaterial({ ...CLEAN, uniforms: { uImage: { value: this.sceneTarget.texture } }, depthTest: false, depthWrite: false });
    this.clean = new FullScreenQuad(this.cleanMaterial);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.4, 0.55, 1);
    this.grade = createGrade();
    this.grade.uniforms.tDiffuse.value = this.image.texture;
    this.final = new FullScreenQuad(this.grade);
  }

  setSize(width, height, ratio) {
    const w = Math.max(2, Math.round(width * ratio));
    const h = Math.max(2, Math.round(height * ratio));
    this.sceneTarget.setSize(w, h);
    this.image.setSize(w, h);
    this.bloom.setSize(w / 2, h / 2);
  }

  render(dt) {
    const { renderer } = this;
    renderer.setRenderTarget(this.sceneTarget);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(this.image);
    this.clean.render(renderer);
    this.bloom.render(renderer, null, this.image, dt, false);
    renderer.setRenderTarget(null);
    this.final.render(renderer);
  }

  dispose() {
    this.sceneTarget.dispose();
    this.image.dispose();
    this.bloom.dispose();
    this.cleanMaterial.dispose();
    this.grade.dispose();
    this.clean.dispose();
    this.final.dispose();
  }
}
