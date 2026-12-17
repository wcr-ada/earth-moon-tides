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
// Two broad, out-of-phase packets. The weak second harmonic makes the motion ease and spring back.
export const ELASTIC_PACKETS = [
  { center: [0.88, 0.41, -0.23], k: [-1.7, 5.2, 2.6], omega: 1.28, phase: 0.55, height: 0.0094 },
  { center: [-0.92, -0.31, 0.24], k: [1.8, -5.8, -2.2], omega: 1.07, phase: -1.01, height: 0.0077 },
] as const;
const PACKET_START = 0.14;
const PACKET_WIDTH = 0.68;
const REBOUND = 0.19;
export const ELASTIC_MAX_HEIGHT = Math.max(...ELASTIC_PACKETS.map(w => w.height)) * (1 + REBOUND);
// The caps don't intersect, so only one local packet contributes at a point.
export const WATER_MAX_MOTION = SWELL_MAX_HEIGHT + ELASTIC_MAX_HEIGHT;
export const WATER_SURFACE_BOUND = WATER_BASE_RADIUS * (1 + LUNAR_TIDE + SOLAR_TIDE + WATER_MAX_MOTION);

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

export function elasticSample(x: number, y: number, z: number, time: number) {
  let height = 0;
  const gradient = [0, 0, 0];
  for (const w of ELASTIC_PACKETS) {
    const c = w.center;
    const u = (x * c[0] + y * c[1] + z * c[2] - PACKET_START) / PACKET_WIDTH;
    const a = Math.max(0, Math.min(1, u));
    const mask = a ** 3 * (10 + a * (-15 + a * 6));
    const slope = 30 * a * a * (1 - a) ** 2 / PACKET_WIDTH;
    const p = x * w.k[0] + y * w.k[1] + z * w.k[2] - time * w.omega + w.phase;
    const wave = Math.sin(p) + REBOUND * Math.sin(2 * p);
    const dWave = Math.cos(p) + 2 * REBOUND * Math.cos(2 * p);
    height += w.height * mask * wave;
    for (let j = 0; j < 3; j++) gradient[j] += w.height * (slope * wave * c[j] + mask * dWave * w.k[j]);
  }
  return { height, gradient };
}

const f = (value: number) => Number.isInteger(value) ? value.toFixed(1) : String(value);
const rampGlsl = SWELLS.map(({ k, omega, phase, height }, i) => `
  vec3 k${i} = vec3(${k.map(f).join(', ')});
  float p${i} = dot(dir, k${i}) - time * ${f(omega)} + (${f(phase)});
  s.radius += ${f(height)} * sin(p${i});
  s.gradient += ${f(height)} * cos(p${i}) * k${i};`).join('\n');

const packetGlsl = ELASTIC_PACKETS.map(({ center, k, omega, phase, height }) => `
    addElastic(s, dir, time, vec3(${center.map(f).join(', ')}),
      vec3(${k.map(f).join(', ')}), ${f(omega)}, ${f(phase)}, ${f(height)});`).join('');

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

  void addElastic(inout TidalSample s, vec3 dir, float time, vec3 center,
                  vec3 k, float omega, float phase, float height) {
    float a = clamp((dot(dir, center) - ${f(PACKET_START)}) / ${f(PACKET_WIDTH)}, 0.0, 1.0);
    float mask = a * a * a * (10.0 + a * (-15.0 + a * 6.0));
    float slope = 30.0 * a * a * (1.0 - a) * (1.0 - a) / ${f(PACKET_WIDTH)};
    float p = dot(dir, k) - time * omega + phase;
    float wave = sin(p) + ${f(REBOUND)} * sin(2.0 * p);
    float dWave = cos(p) + ${f(2 * REBOUND)} * cos(2.0 * p);
    s.radius += height * mask * wave;
    s.gradient += height * (slope * wave * center + mask * dWave * k);
  }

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
    ${packetGlsl}
    s.gradient -= dir * dot(dir, s.gradient);
    return s;
  }
`;
