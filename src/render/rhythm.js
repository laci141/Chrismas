// Slow light: it rises for 1.5 s, shines for 6 s, fades for 1.5 s and rests for 2 s. Never faster: light that
// flashes more than three times a second can cause seizures (WCAG 2.3.1), and this stays far below.

export const CYCLE = 11;

export const RHYTHM_GLSL = /* glsl */ `
  float rhythm(float t){ t = mod(t, 11.); return smoothstep(0., 1.5, t) * (1. - smoothstep(7.5, 9., t)); }
`;
