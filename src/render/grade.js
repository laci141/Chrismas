// Final look, tone mapping and output in one draw: speed blur, colour balance, vignette.

import * as THREE from 'three';

export function createGrade() {
  return new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: null }, uBlur: { value: 0 }, uAspect: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uBlur, uAspect; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 away = vUv - vec2(.5, .55); float edge = smoothstep(.2, .7, length(away * vec2(min(uAspect, 1.9) * .62, 1.)));
        edge *= 1. - smoothstep(.50, .66, vUv.y); // the sky stays sharp
        float jitter = hash(gl_FragCoord.xy);
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        if (uBlur > .001) {
          vec3 sum = c;
          for (int i = 0; i < 6; i++) sum += min(texture2D(tDiffuse, vUv - away * (float(i) + jitter) / 6. * uBlur * edge).rgb, vec3(6.));
          c = sum / 7.;
        }
        float l = dot(c, vec3(.2126, .7152, .0722));
        c *= mix(vec3(.88, .97, 1.14), vec3(1.05, 1., .95), smoothstep(.02, .55, l));
        c = max(mix(vec3(l), c, 1.12), 0.);
        c *= 1. - .34 * smoothstep(.35, 1.15, length((vUv - .5) * vec2(1.25, 1.1)) * 1.35);
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (jitter - .5) / 255.;
      }`,
  });
}
