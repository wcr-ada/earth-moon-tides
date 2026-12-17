import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createEarthTextures, createMoonTextures } from '../textures';
import { MEAN_DISTANCE_KM, ORBIT_ECCENTRICITY, SimulationState } from '../types';

const EARTH_RADIUS = 2.05;
const MOON_RADIUS = 0.56;
const ORBIT_SEMI_MAJOR = 5.45;
const ORBIT_SEMI_MINOR = ORBIT_SEMI_MAJOR * Math.sqrt(1 - ORBIT_ECCENTRICITY * ORBIT_ECCENTRICITY);

interface CalloutDef {
  id: string;
  el: HTMLDivElement;
  worldPos: THREE.Vector3;
}

const TIDAL_FLUID_VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uMoonDir;
  uniform vec3 uSunDir;
  uniform float uSyzygy;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  varying float vBulgeIntensity;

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
      p = p * 2.04 + vec3(0.17, -0.23, 0.31);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(position);

    float cosMoon = dot(dir, normalize(uMoonDir));
    float cosSun = dot(dir, normalize(uSunDir));

    float lunarP2 = 0.5 * (3.0 * cosMoon * cosMoon - 1.0);
    float solarP2 = 0.5 * (3.0 * cosSun * cosSun - 1.0);

    float tidalPotential = lunarP2 * 0.24 + solarP2 * 0.105;

    vec3 flowSample = dir * 3.4 + vec3(uTime * 0.42, -uTime * 0.28, uTime * 0.35);
    float wave = (fbm(flowSample) - 0.5) * 0.075;
    float ripple = sin(cosMoon * 16.0 - uTime * 2.8) * 0.014;

    float radius = 1.0 + max(-0.08, tidalPotential) + wave + ripple;
    vec3 displaced = dir * (${(EARTH_RADIUS * 1.13).toFixed(3)} * radius);

    vLocalPos = dir;
    vBulgeIntensity = clamp((tidalPotential + 0.12) / 0.44, 0.0, 1.0);

    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * dir);
    vViewDir = normalize(cameraPosition - worldPos.xyz);

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const TIDAL_FLUID_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uMoonDir;

  varying vec3 vNormalWorld;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;
  varying float vBulgeIntensity;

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

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(vViewDir);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

    vec3 p = vLocalPos * 4.5;
    float n1 = noise(p + vec3(uTime * 0.55, uTime * 0.25, -uTime * 0.4));
    float n2 = noise(p * 2.1 - vec3(uTime * 0.38, -uTime * 0.45, uTime * 0.3));
    float caustics = smoothstep(0.45, 0.88, n1 * 0.6 + n2 * 0.55);

    float cosMoon = abs(dot(normalize(vLocalPos), normalize(uMoonDir)));
    float rings = smoothstep(0.86, 0.98, sin(cosMoon * 22.0 - uTime * 2.4) * 0.5 + 0.5);

    vec3 deepCyan = vec3(0.06, 0.56, 0.96);
    vec3 brightAqua = vec3(0.28, 0.92, 1.0);
    vec3 hotCrest = vec3(0.75, 0.98, 1.0);

    vec3 color = mix(deepCyan, brightAqua, fresnel * 0.8 + vBulgeIntensity * 0.5);
    color += brightAqua * caustics * 0.42;
    color += hotCrest * rings * vBulgeIntensity * 0.28;

    float alpha = (0.14 + fresnel * 0.62 + vBulgeIntensity * 0.22 + caustics * 0.12);
    alpha = clamp(alpha, 0.08, 0.82);

    gl_FragColor = vec4(color, alpha);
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
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float rim = pow(clamp(0.72 - dot(vNormal, vViewDir), 0.0, 1.0), 3.0);
    vec3 col = mix(vec3(0.12, 0.52, 1.0), vec3(0.45, 0.92, 1.0), rim);
    gl_FragColor = vec4(col, rim * 0.65);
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
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + aPhase);
    vAlpha = twinkle;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aScale * (210.0 / -mvPos.z);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARFIELD_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(vColor, core * vAlpha);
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

  private earthGroup: THREE.Group;
  private earthMesh: THREE.Mesh;
  private cloudsMesh: THREE.Mesh;
  private tidalFluidMat: THREE.ShaderMaterial;
  private tidalParticles: THREE.Points;
  private tidalParticleBaseDirs: Float32Array;
  private tidalParticleSpeeds: Float32Array;

  private moonMesh: THREE.Mesh;
  private moonGlowSprite: THREE.Sprite;
  private starMat: THREE.ShaderMaterial;

  private earthToMoonArrow: THREE.Group;
  private moonToEarthArrow: THREE.Group;
  private antipodalArrow: THREE.Group;
  private gravFieldLine: THREE.Line;

  private sunDir = new THREE.Vector3(-1, 0.14, 0.32).normalize();
  private moonPos = new THREE.Vector3();
  private moonDir = new THREE.Vector3(1, 0, 0);

  private callouts: CalloutDef[] = [];
  private defaultCamPos = new THREE.Vector3(0, 3.2, 13.4);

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
    this.renderer.toneMappingExposure = 1.12;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#030816');

    this.camera = new THREE.PerspectiveCamera(
      40,
      container.clientWidth / container.clientHeight,
      0.1,
      200
    );
    this.camera.position.copy(this.defaultCamPos);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      0.46,
      0.65,
      0.58
    );
    this.composer.addPass(bloomPass);
    this.composer.addPass(new OutputPass());

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 24;
    this.controls.target.set(0, 0, 0);

    const ambient = new THREE.AmbientLight('#4a6fa5', 0.65);
    this.scene.add(ambient);

    const sunLight = new THREE.DirectionalLight('#fff6e5', 2.4);
    sunLight.position.copy(this.sunDir).multiplyScalar(30);
    this.scene.add(sunLight);

    const rimFill = new THREE.DirectionalLight('#38b6ff', 0.85);
    rimFill.position.set(12, 8, 10);
    this.scene.add(rimFill);

    this.starMat = this.buildStarfield();

    const earthTex = createEarthTextures();
    this.earthGroup = new THREE.Group();
    this.earthGroup.rotation.z = THREE.MathUtils.degToRad(-23.4);
    this.scene.add(this.earthGroup);

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 72, 72);
    const earthMat = new THREE.MeshPhongMaterial({
      map: earthTex.colorMap,
      specularMap: earthTex.specularMap,
      specular: new THREE.Color('#4db8ff'),
      shininess: 22,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.earthGroup.add(this.earthMesh);

    const cloudsGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.018, 64, 64);
    const cloudsMat = new THREE.MeshLambertMaterial({
      map: earthTex.cloudsMap,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
    this.earthGroup.add(this.cloudsMesh);

    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -EARTH_RADIUS * 1.32, 0),
      new THREE.Vector3(0, EARTH_RADIUS * 1.32, 0),
    ]);
    const axisMat = new THREE.LineBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.35,
    });
    this.earthGroup.add(new THREE.Line(axisGeo, axisMat));

    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.09, 64, 64);
    const atmoMat = new THREE.ShaderMaterial({
      vertexShader: ATMOSPHERE_VERT,
      fragmentShader: ATMOSPHERE_FRAG,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(atmoGeo, atmoMat));

    const tidalGeo = new THREE.SphereGeometry(1, 96, 96);
    this.tidalFluidMat = new THREE.ShaderMaterial({
      vertexShader: TIDAL_FLUID_VERT,
      fragmentShader: TIDAL_FLUID_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uMoonDir: { value: new THREE.Vector3(1, 0, 0) },
        uSunDir: { value: this.sunDir.clone() },
        uSyzygy: { value: 1 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const tidalMesh = new THREE.Mesh(tidalGeo, this.tidalFluidMat);
    this.scene.add(tidalMesh);

    const { points, baseDirs, speeds } = this.buildTidalParticles(700);
    this.tidalParticles = points;
    this.tidalParticleBaseDirs = baseDirs;
    this.tidalParticleSpeeds = speeds;
    this.scene.add(this.tidalParticles);

    this.buildOrbitRing();

    const moonTex = createMoonTextures();
    const moonGeo = new THREE.SphereGeometry(MOON_RADIUS, 48, 48);
    const moonMat = new THREE.MeshStandardMaterial({
      map: moonTex.colorMap,
      bumpMap: moonTex.bumpMap,
      bumpScale: 0.045,
      roughness: 0.92,
      metalness: 0.02,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
    this.scene.add(this.moonMesh);

    this.moonGlowSprite = this.createGlowSprite('#b8d8ff', 1.85);
    this.scene.add(this.moonGlowSprite);

    this.earthToMoonArrow = this.createForceArrow('#e85dff', 1.15);
    this.moonToEarthArrow = this.createForceArrow('#38e2ff', 1.15);
    this.antipodalArrow = this.createForceArrow('#e85dff', 0.9);
    this.scene.add(this.earthToMoonArrow);
    this.scene.add(this.moonToEarthArrow);
    this.scene.add(this.antipodalArrow);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(ORBIT_SEMI_MAJOR, 0, 0),
    ]);
    const lineMat = new THREE.LineDashedMaterial({
      color: '#5ec8ff',
      dashSize: 0.18,
      gapSize: 0.14,
      transparent: true,
      opacity: 0.45,
    });
    this.gravFieldLine = new THREE.Line(lineGeo, lineMat);
    this.scene.add(this.gravFieldLine);

    this.initCallouts();

    window.addEventListener('resize', this.handleResize);
  }

  private buildStarfield(): THREE.ShaderMaterial {
    const count = 1600;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    const colors = new Float32Array(count * 3);

    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#cce8ff'),
      new THREE.Color('#ffdca8'),
      new THREE.Color('#9ad1ff'),
    ];

    for (let i = 0; i < count; i++) {
      const r = 34 + Math.random() * 55;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      scales[i] = 0.6 + Math.random() * 2.1;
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
      speeds[i] = 0.25 + Math.random() * 0.55;

      const r = EARTH_RADIUS * 1.15;
      positions[i * 3] = dx * r;
      positions[i * 3 + 1] = dy * r;
      positions[i * 3 + 2] = dz * r;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: '#6eeeff',
      size: 0.065,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    return { points: new THREE.Points(geo, mat), baseDirs, speeds };
  }

  private buildOrbitRing(): void {
    const segments = 160;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(this.getOrbitPoint(a));
    }

    const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const orbitMat = new THREE.LineBasicMaterial({
      color: '#cfe8ff',
      transparent: true,
      opacity: 0.58,
    });
    this.scene.add(new THREE.LineLoop(orbitGeo, orbitMat));

    const curve = new THREE.CatmullRomCurve3(pts.slice(0, -1), true);
    const tubeGeo = new THREE.TubeGeometry(curve, 160, 0.018, 6, true);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: '#67d4ff',
      transparent: true,
      opacity: 0.38,
    });
    this.scene.add(new THREE.Mesh(tubeGeo, tubeMat));

    const nodeGeo = new THREE.SphereGeometry(0.085, 16, 16);
    const nodeMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
    const n1 = new THREE.Mesh(nodeGeo, nodeMat);
    n1.position.copy(this.getOrbitPoint(Math.PI * 0.42));
    const n2 = new THREE.Mesh(nodeGeo, nodeMat);
    n2.position.copy(this.getOrbitPoint(Math.PI * 1.18));
    this.scene.add(n1, n2);
  }

  private createForceArrow(hexColor: string, length: number): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.92,
    });

    const shaftLen = length * 0.72;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, shaftLen, 12),
      mat
    );
    shaft.rotation.z = -Math.PI / 2;
    shaft.position.x = shaftLen * 0.5;

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.12, length * 0.28, 14), mat);
    head.rotation.z = -Math.PI / 2;
    head.position.x = shaftLen + length * 0.14;

    group.add(shaft, head);
    return group;
  }

  private createGlowSprite(hexColor: string, scale: number): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, hexColor);
    g.addColorStop(0.35, 'rgba(130, 195, 255, 0.35)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(scale, scale, 1);
    return sprite;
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
    this.cloudsMesh.rotation.y = state.earthRotation * 1.18 + 0.4;

    this.moonMesh.position.copy(this.moonPos);
    this.moonMesh.lookAt(0, 0, 0);
    this.moonGlowSprite.position.copy(this.moonPos);

    this.tidalFluidMat.uniforms.uTime.value = state.elapsed;
    this.tidalFluidMat.uniforms.uMoonDir.value.copy(this.moonDir);
    this.tidalFluidMat.uniforms.uSyzygy.value = state.syzygyFactor;

    this.starMat.uniforms.uTime.value = state.elapsed;

    const posAttr = this.tidalParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const t = state.elapsed;
    for (let i = 0; i < this.tidalParticleSpeeds.length; i++) {
      const ix = i * 3;
      const bx = this.tidalParticleBaseDirs[ix];
      const by = this.tidalParticleBaseDirs[ix + 1];
      const bz = this.tidalParticleBaseDirs[ix + 2];

      const ang = t * this.tidalParticleSpeeds[i] * 0.45;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const dx = bx * ca - bz * sa;
      const dy = by;
      const dz = bx * sa + bz * ca;

      const cosM = dx * this.moonDir.x + dy * this.moonDir.y + dz * this.moonDir.z;
      const cosS = dx * this.sunDir.x + dy * this.sunDir.y + dz * this.sunDir.z;
      const p2 = 0.5 * (3 * cosM * cosM - 1) * 0.24 + 0.5 * (3 * cosS * cosS - 1) * 0.1;
      const r = EARTH_RADIUS * 1.14 * (1 + Math.max(-0.07, p2));

      arr[ix] = dx * r;
      arr[ix + 1] = dy * r;
      arr[ix + 2] = dz * r;
    }
    posAttr.needsUpdate = true;

    const pulse = 1 + Math.sin(state.elapsed * 3.2) * 0.08;
    const quatTowardMoon = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      this.moonDir
    );
    const quatTowardEarth = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      this.moonDir.clone().negate()
    );

    const perp = new THREE.Vector3(-this.moonDir.z, 0.35, this.moonDir.x).normalize();

    this.earthToMoonArrow.position
      .copy(this.moonDir)
      .multiplyScalar(EARTH_RADIUS + 1.85)
      .addScaledVector(perp, 0.42);
    this.earthToMoonArrow.quaternion.copy(quatTowardEarth);
    this.earthToMoonArrow.scale.setScalar(pulse);

    this.moonToEarthArrow.position
      .copy(this.moonDir)
      .multiplyScalar(EARTH_RADIUS + 0.72)
      .addScaledVector(perp, -0.18);
    this.moonToEarthArrow.quaternion.copy(quatTowardMoon);
    this.moonToEarthArrow.scale.setScalar(pulse);

    this.antipodalArrow.position
      .copy(this.moonDir)
      .multiplyScalar(-(EARTH_RADIUS + 0.72));
    this.antipodalArrow.quaternion.copy(quatTowardEarth);
    this.antipodalArrow.scale.setScalar(pulse);

    const linePos = this.gravFieldLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    linePos.setXYZ(0, 0, 0, 0);
    linePos.setXYZ(1, this.moonPos.x, this.moonPos.y, this.moonPos.z);
    linePos.needsUpdate = true;
    this.gravFieldLine.computeLineDistances();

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
      orbit: new THREE.Vector3(-0.3, 3.65, 0),
      axial: new THREE.Vector3(-0.2, EARTH_RADIUS + 0.95, 0),
      'lunar-bulge': this.moonDir.clone().multiplyScalar(EARTH_RADIUS + 0.92).add(new THREE.Vector3(0, -0.55, 0)),
      'solar-bulge': this.moonDir.clone().multiplyScalar(-(EARTH_RADIUS + 1.25)).add(new THREE.Vector3(0, -0.85, 0)),
      'pull-em': midEM.clone().add(new THREE.Vector3(0, 1.15, 0)),
      'pull-me': midEM.clone().add(new THREE.Vector3(0, -0.95, 0)),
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
