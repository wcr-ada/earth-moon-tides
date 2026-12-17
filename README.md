# earth-moon-tides

Interactive Three.js visualization of Earth–Moon orbital motion, equilibrium tidal bulges, lunar phases, and lunar interior structure.

## Rendering and simulation

- Earth and Moon use the bundled color and surface-detail maps, with procedural fallbacks if those maps fail to load. Clouds, day/night lighting, and the thin atmosphere are rendered separately.
- A transparent tidal contour keeps the lunar and solar quadrupole displacement readable without obscuring the land and ocean. Small tracers advect on the same field in the vertex shader. The base shell and P₂ displacement are blended with a cubic smooth union of signed radial fields. Its radius is solved directly, not ray-marched; away from the surface these are not Euclidean distances. Tiny continuous swell and two localized, out-of-phase ripples deform the mesh and its normals. The decorative waves pause with playback but do not speed up with the orbit. They do not affect the underlying tide. This is a display surface, not a numerical water-flow solver.
- A subdued star field and narrow force arrows leave the focus on the planets. The orbit guide fades over Earth's projected disk without changing the underlying path. Glow is limited to the brightest highlights.
- The lunar cross-section, bilingual telemetry, lunar phase presets, and optional ambient audio are retained.
- The orbit is circular and the Earth–Moon distance is fixed; choosing a phase does not also choose perigee. Sunlight and the solar tide use one direction. The tide index in the shared Sun–Moon plane is normalized to 1 at alignment and is not measured in metres. The main view is from space; phase cards show the idealized illuminated disk from Earth, oriented for the Northern Hemisphere. Eclipses, local water depths, coasts and real tide times are not modeled.

## Run Locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Verification

`npm test` checks the four major phase alignments, fixed orbital radius, Earth-view lit fractions, and the periodic normalized spring/neap index. The tests also check that the rounded blend shoulders have continuous derivatives and that visual swell stays bounded. For a browser smoke test, select each phase at 1440 × 900 and 390 × 844: the Moon and sunlight label remain in the overview, and the controls do not overlap the scene. On narrow screens, scroll to reach all the charts.

## Controls

- **Drag / Scroll**: Orbit and zoom the 3D Earth–Moon system
- **Space**: Play / Pause simulation
- **L**: Toggle 3D projected callout labels
- **R**: Reset camera view
- **Click any Lunar Phase card or preset**: Pause and reframe the space view at the selected phase
