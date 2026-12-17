import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createEarthTextures, createMoonTextures } from '../textures';
import { Lang, TRANSLATIONS } from '../i18n';
import { MEAN_DISTANCE_KM, ORBIT_ECCENTRICITY, SimulationState } from '../types';

const EARTH_RADIUS = 2.08;
const MOON_RADIUS = 0.58;
const ORBIT_SEMI_MAJOR = 5.45;
const ORBIT_SEMI_MINOR = ORBIT_SEMI_MAJOR * Math.sqrt(1 - ORBIT_ECCENTRICITY * ORBIT_ECCENTRICITY);

interface CalloutDef {
  id: string;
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

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec3(0.19, -0.27, 0.23);
      a *= 0.5;
    }
    return v;
  }

  float evalTidalRadius(vec3 dir) {
    vec3 mDir = normalize(uMoonDir);
    vec3 sDir = normalize(uSunDir);
    float cosM = dot(dir, mDir);
    float cosS = dot(dir, sDir);

    float lunarP2 = 0.5 * (3.0 * cosM * cosM - 1.0);
    float solarP2 = 0.5 * (3.0 * cosS * cosS - 1.0);
    float pot = lunarP2 * 0.255 + solarP2 * 0.11;

    vec3 warp = vec3(
      fbm(dir * 2.6 + vec3(uTime * 0.32, 0.0, -uTime * 0.24)),
      fbm(dir * 2.6 + vec3(-uTime * 0.22, uTime * 0.3, 0.0)),
      fbm(dir * 2.6 + vec3(0.0, -uTime * 0.26, uTime * 0.34))
    );
    float flowWave = (fbm(dir * 3.8 + warp * 1.15 - mDir * uTime * 0.45) - 0.5) * 0.085;
    float harmonicRipple = sin(cosM * 18.0 - uTime * 2.9) * 0.015;

    return 1.0 + max(-0.075, pot) + flowWave + harmonicRipple;
  }

  void main() {
    vec3 dir = normalize(position);
    vec3 mDir = normalize(uMoonDir);
    vec3 sDir = normalize(uSunDir);
    float cosM = dot(dir, mDir);
    float cosS = dot(dir, sDir);
    float pot = 0.5 * (3.0 * cosM * cosM - 1.0) * 0.255
              + 0.5 * (3.0 * cosS * cosS - 1.0) * 0.11;

    float r = evalTidalRadius(dir);
    // The large, illustrative bulges use the original displacement. Their
    // analytic normal is stable; fine ripples are shading, not another shell.
    vec3 grad = step(-0.075, pot) * (0.765 * cosM * mDir + 0.33 * cosS * sDir);
    grad -= dir * dot(dir, grad);
    vec3 waveNormal = normalize(dir - grad / r);
    vLocalDir = dir;
    vBulge = clamp((pot + 0.12) / 0.45, 0.0, 1.0);

    vec4 worldPos = modelMatrix * vec4(dir * (${(EARTH_RADIUS * 1.115).toFixed(3)} * r), 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * waveNormal);
    vViewDir = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const TIDAL_FLUID_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uMoonDir;
  uniform vec3 uKeyLightDir;
  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalDir;
  varying float vBulge;

  void main() {
    vec3 n = normalize(vNormalWorld);
    vec3 v = normalize(vViewDir);
    vec3 d = normalize(vLocalDir);
    float mu = max(0.0, dot(n, v));
    float rim = pow(1.0 - mu, 3.25);
    float contour = pow(1.0 - mu, 11.0);
    float lit = smoothstep(-0.35, 0.82, dot(n, normalize(uKeyLightDir)));
    float flowPhase = abs(dot(d, uMoonDir)) * 33.0 - uTime * 2.0 + sin(d.y * 13.0) * 0.9;
    float strand = smoothstep(0.84, 0.995, sin(flowPhase)) * vBulge * rim;
    vec3 water = mix(vec3(0.03, 0.22, 0.35), vec3(0.09, 0.62, 0.78), rim * 0.66 + 0.21 * lit);
    water += vec3(0.14, 0.40, 0.47) * strand * 0.32;
    // At normal incidence this annotation is nearly invisible, leaving the
    // Earth's surface readable. Grazing angles outline the two tidal lobes.
    float opacity = (0.012 + rim * 0.36 + contour * 0.46 + strand * 0.12)
                  * mix(0.52, 1.0, vBulge);
    gl_FragColor = vec4(water, opacity);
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
  attribute float aSize;
  attribute float aEnergy;
  varying float vEnergy;
  void main() {
    vEnergy = aEnergy;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (53.0 / -mvPos.z), 1.0, 4.3);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const TIDAL_PARTICLE_FRAG = /* glsl */ `
  varying float vEnergy;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float halo = 1.0 - smoothstep(0.05, 0.5, d);
    float core = 1.0 - smoothstep(0.02, 0.24, d);
    vec3 col = mix(vec3(0.18, 0.82, 1.0), vec3(0.85, 0.98, 1.0), core * 0.7 + vEnergy * 0.3);
    gl_FragColor = vec4(col * 0.52, halo * (0.15 + 0.60 * vEnergy));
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

const FLUX_RIBBON_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLUX_RIBBON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  varying vec2 vUv;
  void main() {
    float flow = sin(vUv.x * 24.0 - uTime * 4.2) * 0.5 + 0.5;
    float edgeFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
    vec3 col = mix(uColorA, uColorB, vUv.x);
    float alpha = edgeFade * (0.05 + 0.24 * pow(flow, 2.2));
    gl_FragColor = vec4(col * 1.25, alpha);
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
  private tidalParticles: THREE.Points;
  private tidalParticleBaseDirs: Float32Array;
  private tidalParticleSpeeds: Float32Array;

  private moonMesh: THREE.Mesh;

  private arrowMats: THREE.ShaderMaterial[] = [];
  private earthToMoonArrow: THREE.Group;
  private moonToEarthArrow: THREE.Group;
  private antipodalArrow: THREE.Group;

  private fluxGroup: THREE.Group;
  private fluxMat: THREE.ShaderMaterial;

  private solarTideDir = new THREE.Vector3(-1, 0, 0);
  private keyLightDir = new THREE.Vector3(-0.76, 0.32, 0.62).normalize();
  private moonPos = new THREE.Vector3();
  private moonDir = new THREE.Vector3(1, 0, 0);

  private callouts: CalloutDef[] = [];
  private readonly defaultCamPos = new THREE.Vector3(0, 10.0, 16.8);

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
    this.camera.position.copy(this.defaultCamPos);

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
    this.controls.maxDistance = 24;
    this.controls.target.set(0, 0, 0);

    // Balanced studio + orbital lighting so continents are vivid and 3D relief pops
    const ambient = new THREE.AmbientLight('#9ab2cc', 0.43);
    this.scene.add(ambient);

    const sunLight = new THREE.DirectionalLight('#fff5e6', 2.55);
    sunLight.position.copy(this.keyLightDir).multiplyScalar(32);
    this.scene.add(sunLight);

    const rimFill = new THREE.DirectionalLight('#6c97db', 0.48);
    rimFill.position.set(14, 6, -8);
    this.scene.add(rimFill);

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
      uniforms: { uKeyLightDir: { value: this.keyLightDir } },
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
    this.tidalFluidMat = new THREE.ShaderMaterial({
      vertexShader: TIDAL_FLUID_VERT,
      fragmentShader: TIDAL_FLUID_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uMoonDir: { value: new THREE.Vector3(1, 0, 0) },
        uSunDir: { value: this.solarTideDir.clone() },
        uKeyLightDir: { value: this.keyLightDir.clone() },
      },
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    const tide = new THREE.Mesh(tidalGeo, this.tidalFluidMat);
    tide.renderOrder = 3;
    this.scene.add(tide);

    const { points, baseDirs, speeds } = this.buildTidalParticles(650);
    this.tidalParticles = points;
    this.tidalParticleBaseDirs = baseDirs;
    this.tidalParticleSpeeds = speeds;
    this.tidalParticles.renderOrder = 4;
    this.scene.add(this.tidalParticles);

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

    this.earthToMoonArrow = this.createEnergyForceArrow('#f062ff', 1.25);
    this.moonToEarthArrow = this.createEnergyForceArrow('#34ebff', 1.25);
    this.antipodalArrow = this.createEnergyForceArrow('#f062ff', 0.95);
    this.scene.add(this.earthToMoonArrow, this.moonToEarthArrow, this.antipodalArrow);

    this.fluxMat = new THREE.ShaderMaterial({
      vertexShader: FLUX_RIBBON_VERT,
      fragmentShader: FLUX_RIBBON_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color('#38e8ff') },
        uColorB: { value: new THREE.Color('#e85dff') },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.fluxGroup = new THREE.Group();
    this.scene.add(this.fluxGroup);
    this.buildFluxRibbons();

    this.initCallouts();
    window.addEventListener('resize', this.handleResize);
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

  private buildTidalParticles(count: number): {
    points: THREE.Points;
    baseDirs: Float32Array;
    speeds: Float32Array;
  } {
    const positions = new Float32Array(count * 3);
    const baseDirs = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const sizes = new Float32Array(count);
    const energies = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const dx = s * Math.cos(theta);
      const dy = u;
      const dz = s * Math.sin(theta);

      baseDirs[i * 3] = dx;
      baseDirs[i * 3 + 1] = dy;
      baseDirs[i * 3 + 2] = dz;
      speeds[i] = 0.22 + Math.random() * 0.58;
      sizes[i] = 0.55 + Math.random() * 1.15;
      energies[i] = Math.random();

      const r = EARTH_RADIUS * 1.14;
      positions[i * 3] = dx * r;
      positions[i * 3 + 1] = dy * r;
      positions[i * 3 + 2] = dz * r;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aEnergy', new THREE.BufferAttribute(energies, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: TIDAL_PARTICLE_VERT,
      fragmentShader: TIDAL_PARTICLE_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    return { points: new THREE.Points(geo, mat), baseDirs, speeds };
  }

  private buildOrbitRing(): void {
    const segments = 180;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(this.getOrbitPoint(a));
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

  private buildFluxRibbons(): void {
    const offsets = [
      new THREE.Vector3(0, 0.45, 0),
      new THREE.Vector3(0, -0.45, 0),
      new THREE.Vector3(0, 0.16, 0.35),
      new THREE.Vector3(0, -0.16, -0.35),
    ];

    for (const off of offsets) {
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(EARTH_RADIUS * 1.1, 0, 0),
        new THREE.Vector3((EARTH_RADIUS + ORBIT_SEMI_MAJOR) * 0.5, off.y, off.z),
        new THREE.Vector3(ORBIT_SEMI_MAJOR - MOON_RADIUS * 1.15, 0, 0)
      );
      const geo = new THREE.TubeGeometry(curve, 40, 0.009, 5, false);
      this.fluxGroup.add(new THREE.Mesh(geo, this.fluxMat));
    }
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

  private getOrbitPoint(angle: number): THREE.Vector3 {
    const x = Math.cos(angle) * ORBIT_SEMI_MAJOR;
    const z = Math.sin(angle) * ORBIT_SEMI_MINOR;
    const tilt = THREE.MathUtils.degToRad(26);
    const y = Math.sin(angle) * ORBIT_SEMI_MINOR * Math.sin(tilt) * 0.65;
    return new THREE.Vector3(x, y, z * Math.cos(tilt));
  }

  private initCallouts(): void {
    const defs: Array<{ id: string; html: string; cls: string }> = [
      { id: 'orbit', html: "MOON'S ORBIT (27.3 DAYS)", cls: 'callout subtle' },
      { id: 'axial', html: "EARTH'S AXIAL ROTATION<br/>(24 HR)", cls: 'callout' },
      { id: 'lunar-bulge', html: 'LUNAR TIDAL<br/>BULGE', cls: 'callout cyan' },
      { id: 'solar-bulge', html: 'SOLAR TIDAL BULGE<br/>(INDIRECT)', cls: 'callout cyan' },
      { id: 'pull-em', html: 'GRAVITATIONAL PULL<br/>FROM EARTH ON MOON', cls: 'callout magenta' },
      { id: 'pull-me', html: 'GRAVITATIONAL PULL<br/>FROM MOON ON EARTH', cls: 'callout cyan' },
      { id: 'distance', html: `AVERAGE DISTANCE: ${MEAN_DISTANCE_KM.toLocaleString()} KM`, cls: 'callout subtle' },
      { id: 'formula', html: 'F = G M m / r²', cls: 'callout callout-formula' },
    ];

    for (const d of defs) {
      const el = document.createElement('div');
      el.className = d.cls;
      el.innerHTML = d.html;
      this.calloutLayer.appendChild(el);
      this.callouts.push({ id: d.id, el, worldPos: new THREE.Vector3() });
    }
  }


  public setLang(lang: Lang): void {
    const c = TRANSLATIONS[lang].callouts;
    const map: Record<string, string> = {
      orbit: c.orbit,
      axial: c.axial,
      'lunar-bulge': c.lunarBulge,
      'solar-bulge': c.solarBulge,
      'pull-em': c.pullEM,
      'pull-me': c.pullME,
      distance: c.distance,
    };
    for (const item of this.callouts) {
      if (map[item.id]) {
        item.el.innerHTML = map[item.id];
      }
    }
  }

  public resetCamera(): void {
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  public update(state: SimulationState): void {
    this.controls.update();

    const orbitAngle = (state.phase - 0.5) * Math.PI * 2;
    this.moonPos.copy(this.getOrbitPoint(orbitAngle));
    this.moonDir.copy(this.moonPos).normalize();

    this.earthMesh.rotation.y = state.earthRotation;
    this.cloudsMesh.rotation.y = state.earthRotation * 1.16 + 0.35;

    this.moonMesh.position.copy(this.moonPos);
    this.moonMesh.lookAt(0, 0, 0);

    this.starMat.uniforms.uTime.value = state.elapsed;

    this.tidalFluidMat.uniforms.uTime.value = state.elapsed;
    this.tidalFluidMat.uniforms.uMoonDir.value.copy(this.moonDir);

    this.fluxMat.uniforms.uTime.value = state.elapsed;
    for (const m of this.arrowMats) {
      m.uniforms.uTime.value = state.elapsed;
    }

    const fluxQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      this.moonDir
    );
    this.fluxGroup.quaternion.copy(fluxQuat);
    const distScale = this.moonPos.length() / ORBIT_SEMI_MAJOR;
    this.fluxGroup.scale.set(distScale, 1, 1);

    const posAttr = this.tidalParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const energyAttr = this.tidalParticles.geometry.getAttribute('aEnergy') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const enArr = energyAttr.array as Float32Array;
    const t = state.elapsed;

    for (let i = 0; i < this.tidalParticleSpeeds.length; i++) {
      const ix = i * 3;
      const bx = this.tidalParticleBaseDirs[ix];
      const by = this.tidalParticleBaseDirs[ix + 1];
      const bz = this.tidalParticleBaseDirs[ix + 2];

      const ang = t * this.tidalParticleSpeeds[i] * 0.42;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dx = bx * ca - bz * sa;
      const dy = by;
      const dz = bx * sa + bz * ca;

      const cosM = dx * this.moonDir.x + dy * this.moonDir.y + dz * this.moonDir.z;
      const cosS = dx * this.solarTideDir.x + dy * this.solarTideDir.y + dz * this.solarTideDir.z;
      const p2 = 0.5 * (3 * cosM * cosM - 1) * 0.255 + 0.5 * (3 * cosS * cosS - 1) * 0.11;
      const r = EARTH_RADIUS * 1.135 * (1 + Math.max(-0.07, p2));

      arr[ix] = dx * r;
      arr[ix + 1] = dy * r;
      arr[ix + 2] = dz * r;
      enArr[i] = Math.min(1, Math.max(0, (p2 + 0.12) / 0.45));
    }
    posAttr.needsUpdate = true;
    energyAttr.needsUpdate = true;

    const pulse = 1 + Math.sin(state.elapsed * 3.2) * 0.07;
    const quatTowardMoon = fluxQuat;
    const quatTowardEarth = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      this.moonDir.clone().negate()
    );
    const perp = new THREE.Vector3(-this.moonDir.z, 0.35, this.moonDir.x).normalize();

    this.earthToMoonArrow.position
      .copy(this.moonDir)
      .multiplyScalar(EARTH_RADIUS + 1.92)
      .addScaledVector(perp, 0.46);
    this.earthToMoonArrow.quaternion.copy(quatTowardEarth);
    this.earthToMoonArrow.scale.setScalar(pulse);

    this.moonToEarthArrow.position
      .copy(this.moonDir)
      .multiplyScalar(EARTH_RADIUS + 0.78)
      .addScaledVector(perp, -0.2);
    this.moonToEarthArrow.quaternion.copy(quatTowardMoon);
    this.moonToEarthArrow.scale.setScalar(pulse);

    this.antipodalArrow.position
      .copy(this.moonDir)
      .multiplyScalar(-(EARTH_RADIUS + 0.78));
    this.antipodalArrow.quaternion.copy(quatTowardEarth);
    this.antipodalArrow.scale.setScalar(pulse);

    this.updateCallouts(state.showLabels);
    this.composer.render();
  }

  private updateCallouts(visible: boolean): void {
    this.calloutLayer.style.opacity = visible ? '1' : '0';
    if (!visible) return;

    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    const midEM = this.moonPos.clone().multiplyScalar(0.56);
    const positions: Record<string, THREE.Vector3> = {
      orbit: new THREE.Vector3(-0.3, 4.05, 0),
      axial: new THREE.Vector3(-0.2, EARTH_RADIUS + 0.98, 0),
      'lunar-bulge': this.moonDir.clone().multiplyScalar(EARTH_RADIUS + 1.08).add(new THREE.Vector3(0, -0.97, 0)),
      'solar-bulge': this.moonDir.clone().multiplyScalar(-(EARTH_RADIUS + 1.28)).add(new THREE.Vector3(0, -0.88, 0)),
      'pull-em': midEM.clone().add(new THREE.Vector3(0, 1.18, 0)),
      'pull-me': midEM.clone().add(new THREE.Vector3(0, -1.56, 0)),
      distance: new THREE.Vector3(1.15, -3.55, 0),
      formula: new THREE.Vector3(3.15, -3.85, 0),
    };

    const proj = new THREE.Vector3();
    for (const c of this.callouts) {
      const target = positions[c.id];
      if (!target) continue;
      proj.copy(target).project(this.camera);
      if (proj.z > 1) {
        c.el.style.opacity = '0';
        continue;
      }
      const x = (proj.x * 0.5 + 0.5) * w;
      const y = (-proj.y * 0.5 + 0.5) * h;
      c.el.style.left = `${x.toFixed(1)}px`;
      c.el.style.top = `${y.toFixed(1)}px`;
      c.el.style.opacity = '1';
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
  };

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
