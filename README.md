# earth-moon-tides

Interactive Three.js visualization of Earth–Moon orbital motion, equilibrium tidal bulges, lunar phases, and lunar interior structure.

## Rendering and simulation

- Earth and Moon use the bundled color and surface-detail maps, with procedural fallbacks if those maps fail to load. Clouds, day/night lighting, and the thin atmosphere are rendered separately.
- A transparent tidal contour keeps the lunar and solar quadrupole displacement readable without obscuring the land and ocean. Small tracers indicate the visualized flow.
- A subdued star field and narrow force arrows leave the focus on the planets. The orbit guide fades over Earth's projected disk without changing the underlying path. Glow is limited to the brightest highlights.
- The lunar cross-section, bilingual telemetry, lunar phase presets, and optional ambient audio are retained.
- Distances, diameters, tides, and lighting are illustrative rather than physically scaled. An equilibrium tide is not a hydrodynamic forecast.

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
