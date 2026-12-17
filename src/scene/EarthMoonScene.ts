import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createEarthTextures, createMoonTextures } from '../textures';
import { Lang, TRANSLATIONS } from '../i18n';
import { SUN_DIRECTION, ORBIT_RADIUS, lunarOrbitPosition, SimulationState } from '../types';

import { EARTH_RADIUS, WATER_BASE_RADIUS, WATER_SURFACE_BOUND, TIDAL_FIELD_GLSL } from '../tidalSurface';

const TRACER_OFFSET = 0.016;
const MOON_RADIUS = 0.58;

interface CalloutDef {
  id: keyof typeof TRANSLATIONS.zh.callouts;
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
}

const NEBULA_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAG = /* glsl */ `
  varying vec3 vDir;
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z
    );
  }
  void main() {
    vec3 d = normalize(vDir);
    float latitude = dot(d, normalize(vec3(0.37, 0.91, -0.20)));
    float band = exp(-latitude * latitude * 11.0);
    float gas = 0.66 * noise(d * 3.4) + 0.25 * noise(d * 9.0) + 0.09 * noise(d * 23.0);
    vec3 dark = vec3(0.0025, 0.0045, 0.012);
    vec3 blue = vec3(0.007, 0.015, 0.037);
    vec3 dust = vec3(0.008, 0.006, 0.024);
    gl_FragColor = vec4(dark + blue * band * gas + dust * band * smoothstep(0.43, 0.78, gas), 1.0);
  }
`;

const TIDAL_FLUID_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uMoonDir;
  uniform vec3 uSunDir;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalDir;
  varying float vBulge;
  ${TIDAL_FIELD_GLSL}

  void main() {
    vec3 dir = normalize(position);
    TidalSample s = sampleTide(dir, uMoonDir, uSunDir, uTime);
    // Analytic normal of r(dir)*dir, also continuous across the fused shoulder.
    vec3 n = normalize(dir - s.gradient / s.radius);
    vec4 worldPos = modelMatrix * vec4(dir * (${WATER_BASE_RADIUS} * s.radius), 1.0);
    vLocalDir = dir;
    vBulge = smoothstep(-0.12, 0.34, s.potential);
    vNormalWorld = normalize(mat3(modelMatrix) * n);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const TIDAL_FLUID_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSunDir;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalDir;
  varying float vBulge;

  void main() {
    vec3 d = normalize(vLocalDir);
    vec3 macroNormal = normalize(vNormalWorld);
    vec3 v = normalize(vViewDir);
    float mu = clamp(dot(macroNormal, v), 0.0, 1.0);
    float edge = pow(1.0 - mu, 2.8);
    float fresnel = pow(1.0 - mu, 5.0);

    // These two advecting waves change lighting and translucency, not geometry.
    // Cartesian phases stay continuous at both poles and across the sphere seam.
    vec3 k0 = vec3(3.4, 11.2, -5.6);
    vec3 k1 = vec3(-9.5, 3.7, 7.4);
    float p0 = dot(d, k0) - uTime * 0.83 + 0.6 * sin(dot(d, vec3(2.6, 1.8, -2.3)));
    float p1 = dot(d, k1) + uTime * 0.59;
    vec3 ripple = k0 * (0.0042 * cos(p0)) + k1 * (0.0022 * cos(p1));
    ripple -= macroNormal * dot(macroNormal, ripple);
    vec3 n = normalize(macroNormal - ripple);
    float sunFacing = dot(n, uSunDir);
    float lit = smoothstep(-0.48, 0.65, sunFacing);
    vec3 halfVector = uSunDir + v;
    halfVector *= inversesqrt(max(dot(halfVector, halfVector), 0.001));
    float gleam = pow(max(dot(n, halfVector), 0.0), 32.0) * smoothstep(0.0, 0.37, sunFacing);

    float pattern = 0.56 * sin(p0) + 0.28 * sin(p1) + 0.16 * sin(p0 + p1);
    float ribbon = smoothstep(0.02, 0.93, pattern) * smoothstep(0.03, 0.78, edge);
    vec3 deep = vec3(0.020, 0.13, 0.25);
    vec3 surface = vec3(0.064, 0.52, 0.63);
    vec3 color = mix(deep, surface, edge * 0.69 + lit * 0.23);
    color += vec3(0.07, 0.31, 0.35) * ribbon * (0.25 + 0.43 * lit);
    color += vec3(0.28, 0.29, 0.23) * gleam * edge * 0.24;

    // A transparent volume impression. Keep central geography visible.
    float opacity = (0.012 + edge * 0.32 + fresnel * 0.38 + ribbon * 0.20)
                  * mix(0.61, 1.0, vBulge);
    gl_FragColor = vec4(color, opacity);
  }
`;

const ATMOSPHERE_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const ATMOSPHERE_FRAG = /* glsl */ `
  uniform vec3 uKeyLightDir;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vec3 n = normalize(vNormal);
    float grazing = abs(dot(n, normalize(vViewDir)));
    float rim = exp(-grazing * grazing * 26.0) * smoothstep(0.0, 0.065, grazing);
    float lit = smoothstep(-0.34, 0.70, dot(n, normalize(uKeyLightDir)));
    vec3 sky = mix(vec3(0.026, 0.13, 0.46), vec3(0.098, 0.47, 0.96), lit);
    gl_FragColor = vec4(sky, rim * mix(0.19, 0.69, lit));
  }
`;

const TIDAL_PARTICLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uMoonDir;
  uniform vec3 uSunDir;
  attribute float aSize;
  attribute float aDrift;
  varying float vEnergy;
  ${TIDAL_FIELD_GLSL}

  void main() {
    float angle = uTime * aDrift;
    float c = cos(angle);
    float s = sin(angle);
    vec3 dir = normalize(vec3(c * position.x - s * position.z, position.y,
      s * position.x + c * position.z));
    TidalSample tide = sampleTide(dir, uMoonDir, uSunDir, uTime);
    float radius = ${WATER_BASE_RADIUS} * tide.radius + ${TRACER_OFFSET};
    vec4 world = modelMatrix * vec4(dir * radius, 1.0);
    vec4 mvPos = viewMatrix * world;
    float edge = 1.0 - abs(dot(dir, normalize(cameraPosition - world.xyz)));
    vEnergy = smoothstep(-0.15, 0.35, tide.potential) * (0.30 + 0.70 * edge * edge);
    gl_PointSize = clamp(aSize * (43.0 / -mvPos.z), 1.0, 3.1);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TIDAL_PARTICLE_FRAG = /* glsl */ `
  varying float vEnergy;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float halo = 1.0 - smoothstep(0.05, 0.5, d);
    gl_FragColor = vec4(vec3(0.12, 0.59, 0.69), halo * (0.07 + 0.42 * vEnergy));
  }
`;

const ENERGY_ARROW_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ENERGY_ARROW_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 1.6);
    float pulse = 0.72 + 0.28 * sin(vUv.y * 12.0 - uTime * 6.0);
    vec3 col = uColor * (0.69 + 0.16 * pulse) + vec3(0.16) * fresnel;
    gl_FragColor = vec4(col, 0.94);
  }
`;

// Orbit is an illustrative guide. Do not draw its near edge across the
// geographical disk, even when the guide is in front of the Earth in depth.
const ORBIT_VERT = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const ORBIT_FRAG = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec3 ray = normalize(vWorld - cameraPosition);
    float diskDistance = length(cross(ray, cameraPosition));
    float outside = smoothstep(${(EARTH_RADIUS * 1.025).toFixed(3)}, ${(EARTH_RADIUS * 1.085).toFixed(3)}, diskDistance);
    if (outside <= 0.0) discard;
    float nearSide = dot(normalize(vWorld), normalize(cameraPosition)) * 0.5 + 0.5;
    gl_FragColor = vec4(vec3(0.26, 0.43, 0.61), outside * mix(0.20, 0.65, nearSide));
  }
`;

const STARFIELD_VERT = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  attribute vec3 aColor;
  uniform float uTime;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    float twinkle = 0.62 + 0.38 * sin(uTime * 1.9 + aPhase);
    vAlpha = twinkle;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aScale * (110.0 / -mvPos.z), 1.0, 4.5);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARFIELD_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float core = (1.0 - smoothstep(0.04, 0.5, d));
    float flare = exp(-abs(uv.x) * 18.0) * exp(-abs(uv.y) * 5.0) + exp(-abs(uv.y) * 18.0) * exp(-abs(uv.x) * 5.0);
    float intensity = clamp(core + flare * 0.35, 0.0, 1.0);
    gl_FragColor = vec4(vColor, intensity * vAlpha * 0.64);
  }
`;

export class EarthMoonScene {
  private container: HTMLElement;
  private calloutLayer: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private starMat: THREE.ShaderMaterial;

  private earthGroup: THREE.Group;
  private earthMesh: THREE.Mesh;
  private cloudsMesh: THREE.Mesh;
  private tidalFluidMat: THREE.ShaderMaterial;

  private moonMesh: THREE.Mesh;

  private arrowMats: THREE.ShaderMaterial[] = [];
  private earthToMoonArrow: THREE.Group;
  private moonToEarthArrow: THREE.Group;
  private readonly sunDir = new THREE.Vector3(...SUN_DIRECTION);
  private readonly sunlightOrigin = new THREE.Vector3();
  private readonly resizeObserver: ResizeObserver;
  private isOverview = true;
  private moonPos = new THREE.Vector3();
  private moonDir = new THREE.Vector3(1, 0, 0);

  private callouts: CalloutDef[] = [];
  // Look down from the opposite side of the orbital tilt. Both quadratures
  // project cleanly away from the terrestrial disk in this teaching view.
  private readonly overviewDirection = new THREE.Vector3(0, 0.59, -0.81).normalize();
  private readonly labelProjection = new THREE.Vector3();

  constructor(container: HTMLElement, calloutLayer: HTMLElement) {
    this.container = container;
    this.calloutLayer = calloutLayer;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      39,
      container.clientWidth / container.clientHeight,
      0.1,
      260
    );
    this.camera.position.copy(this.overviewDirection).multiplyScalar(18);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      0.20,
      0.30,
      0.91
    );
    this.composer.addPass(bloomPass);
    this.composer.addPass(new OutputPass());

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 6.0;
    this.controls.maxDistance = 64;
    this.controls.target.set(0, 0, 0);
    this.controls.addEventListener('start', () => { this.isOverview = false; });

    // One physical key direction for the Moon, Earth, atmosphere and solar tide.
    const ambient = new THREE.AmbientLight('#9ab2cc', 0.53);
    this.scene.add(ambient);

    const sunLight = new THREE.DirectionalLight('#fff5e6', 2.55);
    sunLight.position.copy(this.sunDir).multiplyScalar(32);
    this.scene.add(sunLight);

    // Low-luminance celestial background, separate from the scene lights.
    const nebulaMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERT,
      fragmentShader: NEBULA_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(120, 32, 20), nebulaMat));

    this.starMat = this.buildStarfield();

    // Reuse the project's bundled maps. Generate fallbacks only on error
    // instead of allocating procedural canvases on every successful load.
    let earthFallback: ReturnType<typeof createEarthTextures> | undefined;
    let moonFallback: ReturnType<typeof createMoonTextures> | undefined;
    const fallbackEarth = () => earthFallback ??= createEarthTextures();
    const fallbackMoon = () => moonFallback ??= createMoonTextures();
    const loader = new THREE.TextureLoader();
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const loadTex = (name: string, srgb: boolean, onError: () => void): THREE.Texture => {
      const t = loader.load(`${import.meta.env.BASE_URL}textures/${name}`, undefined, undefined, () => {
        onError();
        t.dispose();
      });
      t.anisotropy = maxAniso;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      return t;
    };

    this.earthGroup = new THREE.Group();
    this.earthGroup.rotation.z = THREE.MathUtils.degToRad(-23.4);
    this.scene.add(this.earthGroup);

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 96, 96);
    const earthMat = new THREE.MeshPhongMaterial({
      normalScale: new THREE.Vector2(0.62, 0.62),
      specular: new THREE.Color('#304665'),
      shininess: 54,
    });
    earthMat.map = loadTex('earth_atmos_2048.jpg', true, () => { earthMat.map = fallbackEarth().colorMap; });
    earthMat.normalMap = loadTex('earth_normal_2048.jpg', false, () => {
      earthMat.normalMap = null;
      earthMat.needsUpdate = true;
    });
    earthMat.specularMap = loadTex('earth_specular_2048.jpg', false, () => { earthMat.specularMap = fallbackEarth().specularMap; });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.earthGroup.add(this.earthMesh);

    const cloudsGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.012, 72, 72);
    const cloudsMat = new THREE.MeshLambertMaterial({
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    });
    cloudsMat.map = loadTex('earth_clouds_1024.png', true, () => { cloudsMat.map = fallbackEarth().cloudsMap; });
    this.cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    this.cloudsMesh.renderOrder = 2;
    this.earthGroup.add(this.cloudsMesh);

    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -EARTH_RADIUS * 1.32, 0),
      new THREE.Vector3(0, EARTH_RADIUS * 1.32, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: '#8ce6ff',
      transparent: true,
      opacity: 0.42,
    });
    this.earthGroup.add(new THREE.Line(axisGeo, axisMat));

    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.031, 64, 64);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERT,
      fragmentShader: ATMOSPHERE_FRAG,
      uniforms: { uKeyLightDir: { value: this.sunDir } },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const atmosphere = new THREE.Mesh(atmoGeo, atmoMat);
    atmosphere.renderOrder = 1;
    this.scene.add(atmosphere);

    // One transparent view of the equilibrium tide, despite exaggerated scale.
    const tidalGeo = new THREE.SphereGeometry(1, 96, 64);
    tidalGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), WATER_SURFACE_BOUND);
    this.tidalFluidMat = new THREE.ShaderMaterial({
      vertexShader: TIDAL_FLUID_VERT,
      fragmentShader: TIDAL_FLUID_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uMoonDir: { value: new THREE.Vector3(1, 0, 0) },
        uSunDir: { value: this.sunDir },
      },
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const tide = new THREE.Mesh(tidalGeo, this.tidalFluidMat);
    tide.renderOrder = 3;
    this.scene.add(tide);

    const tracers = this.buildTidalParticles(360);
    tracers.renderOrder = 4;
    this.scene.add(tracers);

    this.buildOrbitRing();

    const moonGeo = new THREE.SphereGeometry(MOON_RADIUS, 64, 64);
    const moonMat = new THREE.MeshStandardMaterial({
      bumpScale: 0.034,
      roughness: 0.88,
      metalness: 0.0,
    });
    moonMat.map = loadTex('moon_1024.jpg', true, () => { moonMat.map = fallbackMoon().colorMap; });
    moonMat.bumpMap = loadTex('moon_1024.jpg', false, () => { moonMat.bumpMap = fallbackMoon().bumpMap; });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.scene.add(this.moonMesh);

    this.earthToMoonArrow = this.createEnergyForceArrow('#df9df0', 0.63);
    this.moonToEarthArrow = this.createEnergyForceArrow('#df9df0', 0.63);
    this.scene.add(this.earthToMoonArrow, this.moonToEarthArrow);
    this.sunlightOrigin.copy(this.sunDir).multiplyScalar(4.8).setY(2.05);
    this.scene.add(new THREE.ArrowHelper(this.sunDir.clone().negate(), this.sunlightOrigin,
      1.32, '#ffbb70', 0.23, 0.16));

    this.initCallouts();
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);
    this.resetCamera();
  }

  private buildStarfield(): THREE.ShaderMaterial {
    const count = 2000;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bfe3ff'),
      new THREE.Color('#ffe0ad'),
      new THREE.Color('#8cd6ff'),
      new THREE.Color('#e4c8ff'),
    ];

    for (let i = 0; i < count; i++) {
      const r = 36 + Math.random() * 68;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      scales[i] = 0.7 + Math.pow(Math.random(), 2.2) * 3.0;
      phases[i] = Math.random() * Math.PI * 2;

      const c = palette[Math.floor(Math.random() * palette.length)];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERT,
      fragmentShader: STARFIELD_FRAG,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.scene.add(new THREE.Points(geo, mat));
    return mat;
  }

  private buildTidalParticles(count: number): THREE.Points {
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const drift = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const y = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const ring = Math.sqrt(1 - y * y);
      positions[i * 3] = ring * Math.cos(theta);
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = ring * Math.sin(theta);
      sizes[i] = 0.55 + Math.random() * 0.68;
      drift[i] = 0.05 + Math.random() * 0.09;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aDrift', new THREE.BufferAttribute(drift, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), WATER_SURFACE_BOUND + TRACER_OFFSET);
    const mat = new THREE.ShaderMaterial({
      vertexShader: TIDAL_PARTICLE_VERT,
      fragmentShader: TIDAL_PARTICLE_FRAG,
      uniforms: this.tidalFluidMat.uniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private buildOrbitRing(): void {
    const segments = 180;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      pts.push(new THREE.Vector3(...lunarOrbitPosition(i / segments)));
    }

    const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const orbitMat = new THREE.ShaderMaterial({
      vertexShader: ORBIT_VERT,
      fragmentShader: ORBIT_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.scene.add(new THREE.LineLoop(orbitGeo, orbitMat));
  }

  private createEnergyForceArrow(hexColor: string, length: number): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      vertexShader: ENERGY_ARROW_VERT,
      fragmentShader: ENERGY_ARROW_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(hexColor) },
      },
      transparent: true,
    });
    this.arrowMats.push(mat);

    const shaftLen = length * 0.72;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.027, shaftLen, 16),
      mat
    );
    shaft.rotation.z = -Math.PI / 2;
    shaft.position.x = shaftLen * 0.5;

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.087, length * 0.28, 16), mat);
    head.rotation.z = -Math.PI / 2;
    head.position.x = shaftLen + length * 0.14;

    group.add(shaft, head);
    return group;
  }

  private initCallouts(): void {
    for (const id of ['moon', 'sun', 'nearBulge', 'farBulge'] as const) {
      const el = document.createElement('div');
      el.className = `callout callout-${id}`;
      this.calloutLayer.appendChild(el);
      this.callouts.push({ id, el, worldPos: new THREE.Vector3() });
    }
  }

  public setLang(lang: Lang): void {
    for (const item of this.callouts) item.el.textContent = TRANSLATIONS[lang].callouts[item.id];
  }

  public resetCamera(): void {
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    const focal = h * 0.5 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    const usableHalfWidth = Math.max(1,w * 0.5 - 21);
    const distance = Math.max(15.6, focal * (ORBIT_RADIUS + MOON_RADIUS) / usableHalfWidth + 2.3);
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.update(); // Drain pending inertial orbit before applying overview.
    this.controls.target.set(0, 0, 0);
    this.camera.position.copy(this.overviewDirection).multiplyScalar(distance);
    this.controls.update();
    this.controls.enableDamping = damping;
    this.isOverview = true;
  }

  public update(state: SimulationState, waterElapsed: number): void {
    this.controls.update();

    this.moonPos.set(...lunarOrbitPosition(state.phase));
    this.moonDir.copy(this.moonPos).normalize();

    this.earthMesh.rotation.y = state.earthRotation;
    this.cloudsMesh.rotation.y = state.earthRotation * 1.16 + 0.35;

    this.moonMesh.position.copy(this.moonPos);
    this.moonMesh.lookAt(0, 0, 0);

    this.starMat.uniforms.uTime.value = state.elapsed;

    this.tidalFluidMat.uniforms.uTime.value = waterElapsed;
    this.tidalFluidMat.uniforms.uMoonDir.value.copy(this.moonDir);

    for (const m of this.arrowMats) m.uniforms.uTime.value = state.elapsed;

    const axis = new THREE.Vector3(1, 0, 0);
    const perp = new THREE.Vector3(-this.moonDir.z, 0, this.moonDir.x).normalize();
    // Gravitational action–reaction: same length and color, opposed directions.
    this.earthToMoonArrow.position.copy(this.moonDir).multiplyScalar(EARTH_RADIUS + 0.20).addScaledVector(perp, 0.24);
    this.earthToMoonArrow.quaternion.setFromUnitVectors(axis, this.moonDir);
    this.moonToEarthArrow.position.copy(this.moonPos).addScaledVector(this.moonDir, -MOON_RADIUS - 0.10).addScaledVector(perp, -0.24);
    this.moonToEarthArrow.quaternion.setFromUnitVectors(axis, this.moonDir.clone().negate());

    this.updateCallouts(state.showLabels);
    this.composer.render();
  }

  private updateCallouts(visible: boolean): void {
    this.calloutLayer.style.opacity = visible ? '1' : '0';
    if (!visible) return;

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    const placed: Array<{ x: number; y: number }> = [];
    for (const item of this.callouts) {
      const { id, el, worldPos } = item;
      if (id === 'moon') worldPos.copy(this.moonPos);
      else if (id === 'sun') worldPos.copy(this.sunlightOrigin).addScaledVector(this.sunDir, -0.50);
      else worldPos.copy(this.moonDir).multiplyScalar(id === 'nearBulge' ? 2.94 : -2.94);

      const proj = this.labelProjection.copy(worldPos).project(this.camera);
      if (proj.z > 1 || Math.abs(proj.x) > 1 || Math.abs(proj.y) > 1 || (w < 460 && id.endsWith('Bulge'))) {
        el.style.visibility = 'hidden';
        continue;
      }
      const x = THREE.MathUtils.clamp((proj.x * .5 + .5) * w, 66, w - 66);
      const baseY = (-proj.y * .5 + .5) * h;
      const moonLabelGap = MOON_RADIUS * h * 0.5 / (
        this.camera.position.distanceTo(this.moonPos) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))
      ) + 13;
      const offsets = id === 'moon' ? [-moonLabelGap, moonLabelGap]
        : id === 'sun' ? [-18, 18] : [23, -23, 44, -44];
      const y = offsets.map(offset => baseY + offset)
        .find(y => y >= 16 && y < h - 32 && placed.every(p => Math.abs(x - p.x) > 117 || Math.abs(y - p.y) > 25));
      if (y === undefined) {
        el.style.visibility = 'hidden';
        continue;
      }
      placed.push({ x, y });
      el.style.left = `${x.toFixed(1)}px`;
      el.style.top = `${y.toFixed(1)}px`;
      el.style.visibility = 'visible';
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    if (this.isOverview) this.resetCamera();
  };

  public dispose(): void {
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
