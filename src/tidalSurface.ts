import { LUNAR_TIDE, SOLAR_TIDE } from './types';

export const EARTH_RADIUS = 2.08;
export const WATER_BASE_RADIUS = EARTH_RADIUS * 1.115;
export const WATER_FLOOR = -0.075;
export const WATER_BLEND = 0.095;

// The vectors pack angular wave number directly. Frequencies are radians/second.
// Small swell only: relief and potential are still authored independently.
export const SWELLS = [
  { k: [4.1, 2.6, -1.7], omega: 0.78, phase: 0.25, height: 0.0027 },
  { k: [-2.3, 5.8, 2.9], omega: 0.57, phase: 1.37, height: 0.00165 },
  { k: [3.6, -3.0, 6.1], omega: 0.93, phase: -0.62, height: 0.00095 },
] as const;
export const SWELL_MAX_HEIGHT = SWELLS.reduce((sum, w) => sum + w.height, 0);
export const SWELL_MAX_SPEED = SWELLS.reduce((sum, w) => sum + w.height * w.omega, 0);
export const WATER_SURFACE_BOUND = WATER_BASE_RADIUS * (1 + LUNAR_TIDE + SOLAR_TIDE + SWELL_MAX_HEIGHT);

export function equilibriumPotential(cosLunar: number, cosSolar: number): number {
  return LUNAR_TIDE * 0.5 * (3 * cosLunar * cosLunar - 1)
       + SOLAR_TIDE * 0.5 * (3 * cosSolar * cosSolar - 1);
}

export function fusedRelief(potential: number): number {
  const q = Math.max(0, 1 - Math.abs(potential - WATER_FLOOR) / WATER_BLEND);
  return Math.max(WATER_FLOOR, potential) + WATER_BLEND * q ** 3 / 6;
}

export function fusedReliefSlope(potential: number): number {
  const q = Math.max(0, 1 - Math.abs(potential - WATER_FLOOR) / WATER_BLEND);
  return potential >= WATER_FLOOR ? 1 - 0.5 * q * q : 0.5 * q * q;
}

export function swellHeight(x: number, y: number, z: number, time: number): number {
  let result = 0;
  for (const { k, omega, phase, height } of SWELLS) {
    result += height * Math.sin(x * k[0] + y * k[1] + z * k[2] - time * omega + phase);
  }
  return result;
}

const f = (value: number) => Number.isInteger(value) ? value.toFixed(1) : String(value);
const rampGlsl = SWELLS.map(({ k, omega, phase, height }, i) => `
  vec3 k${i} = vec3(${k.map(f).join(', ')});
  float p${i} = dot(dir, k${i}) - time * ${f(omega)} + (${f(phase)});
  s.radius += ${f(height)} * sin(p${i});
  s.gradient += ${f(height)} * cos(p${i}) * k${i};`).join('\n');

// Surface is star-shaped about Earth. Along a ray use signed radial fields
// dB = r - (1 + floor), dT = r - (1 + potential). Cubic smooth-min yields a
// single fused zero surface, whose radius we solve directly (no ray marching).
// These fields aren't Euclidean signed distances away from the surface.
// Polynomial smooth min: Iñigo Quílez, https://iquilezles.org/articles/smin/
export const TIDAL_FIELD_GLSL = /* glsl */ `
  struct TidalSample {
    float radius;
    vec3 gradient;
    float potential;
  };

  TidalSample sampleTide(vec3 dir, vec3 moon, vec3 sun, float time) {
    TidalSample s;
    float lm = dot(dir, moon);
    float ls = dot(dir, sun);
    s.potential = 0.5 * ((3.0 * lm * lm - 1.0) * ${LUNAR_TIDE} + (3.0 * ls * ls - 1.0) * ${SOLAR_TIDE});
    float delta = s.potential - (${WATER_FLOOR});
    float q = max(0.0, 1.0 - abs(delta) / ${WATER_BLEND});
    float blend = (1.0 / 6.0) * ${WATER_BLEND} * q * q * q;
    float weight = mix(0.5 * q * q, 1.0 - 0.5 * q * q, step(0.0, delta));
    s.radius = 1.0 + max(${WATER_FLOOR}, s.potential) + blend;
    s.gradient = weight * 3.0 * (${LUNAR_TIDE} * lm * moon + ${SOLAR_TIDE} * ls * sun);
    ${rampGlsl}
    s.gradient -= dir * dot(dir, s.gradient);
    return s;
  }
`;
