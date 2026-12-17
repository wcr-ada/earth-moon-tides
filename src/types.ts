export interface SimulationState {
  /** Normalized lunar synodic phase [0, 1): 0 = New Moon, 0.25 = First Quarter, 0.5 = Full Moon, 0.75 = Last Quarter */
  phase: number;
  /** Earth axial rotation angle in radians */
  earthRotation: number;
  /** Elapsed simulation time in seconds */
  elapsed: number;
  /** Playback state */
  paused: boolean;
  /** Time speed multiplier */
  speed: number;
  /** Show 3D projected callout labels */
  showLabels: boolean;

}

export interface LunarPhaseDef {
  id: string;
  name: string;
  sublabel: string;
  phaseCenter: number;
  row: 1 | 2;
}

export const SYNODIC_MONTH_DAYS = 29.53;
export const SIDEREAL_MONTH_DAYS = 27.32;
export const MEAN_DISTANCE_KM = 384400;
// A circular, fixed-distance orbit isolates the effect of Sun–Earth–Moon alignment.
export const ORBIT_RADIUS = 5.45;
export const ORBIT_TILT = Math.PI / 10; // illustrative inclination, not a physical scale
export const SUN_DIRECTION = [-1, 0, 0] as const; // Earth toward Sun, in scene coordinates
export const LUNAR_TIDE = 0.255;
export const SOLAR_TIDE = 0.11;

export function lunarOrbitPosition(phase: number): [number, number, number] {
  const angle = (phase - 0.5) * Math.PI * 2;
  const z = Math.sin(angle) * ORBIT_RADIUS;
  return [Math.cos(angle) * ORBIT_RADIUS, z * Math.sin(ORBIT_TILT), z * Math.cos(ORBIT_TILT)];
}

export function equilibriumIndex(phase: number): number {
  // Amplitude of the second harmonic in the shared Sun–Moon orbital plane after superposing both P₂ terms.
  return Math.hypot(
    LUNAR_TIDE * Math.cos(phase * Math.PI * 4) + SOLAR_TIDE,
    LUNAR_TIDE * Math.sin(phase * Math.PI * 4)
  ) / (LUNAR_TIDE + SOLAR_TIDE);
}

export function lunarIlluminatedFraction(phase: number): number {
  return (1 - Math.cos(phase * Math.PI * 2)) * 0.5;
}

/** Ordered to match the 2x4 panel layout from the reference visual */
export const LUNAR_PHASES: LunarPhaseDef[] = [
  { id: 'full', name: 'FULL MOON', sublabel: '(Day 14.8)', phaseCenter: 0.5, row: 1 },
  { id: 'waning-gibbous', name: 'WANING', sublabel: 'GIBBOUS', phaseCenter: 0.625, row: 1 },
  { id: 'last-quarter', name: 'LAST', sublabel: 'QUARTER', phaseCenter: 0.75, row: 1 },
  { id: 'waning-crescent', name: 'WANING', sublabel: 'CRESCENT', phaseCenter: 0.875, row: 1 },
  { id: 'new', name: 'NEW MOON', sublabel: '(Day 0)', phaseCenter: 0.0, row: 2 },
  { id: 'waxing-crescent', name: 'WAXING', sublabel: 'CRESCENT', phaseCenter: 0.125, row: 2 },
  { id: 'first-quarter', name: 'FIRST', sublabel: 'QUARTER', phaseCenter: 0.25, row: 2 },
  { id: 'waxing-gibbous', name: 'WAXING', sublabel: 'GIBBOUS', phaseCenter: 0.375, row: 2 },
];

export function getActivePhaseIndex(phase: number): number {
  const norm = ((phase % 1) + 1) % 1;
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < LUNAR_PHASES.length; i++) {
    const center = LUNAR_PHASES[i].phaseCenter;
    let d = Math.abs(norm - center);
    if (d > 0.5) d = 1 - d;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}
