# threejs-earth-moon-tides

Interactive **Three.js** 3D visualization of **Earth–Moon Orbital Mechanics, Fluid Tidal Bulges, and Lunar Phases**, featuring real-time custom GLSL fluid shaders, UnrealBloom post-processing, swirling tidal flow particles, a 3D cutaway Lunar Interior viewport, and live telemetry HUD panels.

## Key Rendering & Simulation Features

- **Fluid Tidal Bulge GLSL Shader**: Real-time quadrupole tidal deformation ($P_2(\cos\theta)$) driven by both lunar and solar gravity vectors, layered with multi-octave FBM fluid wave advection, caustic bands, and Fresnel plasma rim glow.
- **Tidal Flow Particle Streams**: 700 GPU-updated luminous particles advecting around the Earth's ocean shell and swelling dynamically with the sub-lunar and antipodal tidal bulges.
- **UnrealBloom HDR Post-Processing**: Built with Three.js `EffectComposer` + `UnrealBloomPass` + `OutputPass` for cinematic glow on the fluid shell, force arrows, orbit trail, and twinkling starfield.
- **Procedural Earth & Moon PBR Assets**: Zero external image dependencies—continents, bathymetry oceans, deserts, polar ice, specular map, drifting clouds, and cratered lunar albedo/bump maps generated procedurally at startup.
- **3D Cutaway Lunar Interior**: Secondary WebGL viewport rendering a rotating cross-section of the Moon (Crust, Mantle, Outer Core, and animated molten GLSL Inner Core).
- **Interactive Telemetry HUD & Audio**: Live orbital force vectors, synodic tidal amplitude charts, clickable 8-phase lunar cycle selector, Syzygy vs. Quadrature bar comparisons, and an optional Web Audio API deep-space ambient drone.

## Run Locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Controls

- **Drag / Scroll**: Orbit and zoom the 3D Earth–Moon system
- **Space**: Play / Pause simulation
- **L**: Toggle 3D projected callout labels
- **R**: Reset camera view
- **Click any Lunar Phase card or preset**: Jump directly to New Moon, First Quarter, Full Moon, or Last Quarter
