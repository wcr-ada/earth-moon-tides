import * as THREE from 'three';
import { createMoonTextures } from '../textures';

const MOLTEN_CORE_VERT = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MOLTEN_CORE_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vViewDir;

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
    vec3 p = vPos * 7.5;
    float n1 = noise(p + vec3(uTime * 0.65, -uTime * 0.45, uTime * 0.5));
    float n2 = noise(p * 2.1 - vec3(uTime * 0.4, uTime * 0.7, -uTime * 0.35));
    float magma = smoothstep(0.25, 0.85, n1 * 0.6 + n2 * 0.45);
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.0);

    vec3 deepMagma = vec3(0.95, 0.28, 0.04);
    vec3 brightLava = vec3(1.0, 0.74, 0.18);
    vec3 whiteHot = vec3(1.0, 0.98, 0.82);

    vec3 col = mix(deepMagma, brightLava, magma);
    col = mix(col, whiteHot, smoothstep(0.65, 0.98, magma) * 0.75 + fresnel * 0.35);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class LunarInteriorScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private root: THREE.Group;
  private coreMat: THREE.ShaderMaterial;

  constructor(container: HTMLElement) {
    this.container = container;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || 150, container.clientHeight || 120);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 150) / (container.clientHeight || 120),
      0.1,
      50
    );
    this.camera.position.set(0.38, 0.44, 3.45);
    this.camera.lookAt(0, 0, 0);

    const amb = new THREE.AmbientLight('#8ca8d0', 0.88);
    const key = new THREE.DirectionalLight('#ffffff', 2.0);
    key.position.set(4, 3, 5);
    const coreLight = new THREE.PointLight('#ff9838', 3.0, 4.5);
    this.scene.add(amb, key, coreLight);

    this.root = new THREE.Group();
    this.root.rotation.y = -0.35;
    this.root.rotation.x = 0.22;
    this.scene.add(this.root);

    const fallbackMoon = createMoonTextures();
    const loader = new THREE.TextureLoader();
    const moonMap = loader.load('./textures/moon_1024.jpg');
    moonMap.colorSpace = THREE.SRGBColorSpace;
    const moonBump = loader.load('./textures/moon_1024.jpg');

    // Outer Crust with real LRO Moon texture
    const crustGeo = new THREE.SphereGeometry(
      1.0,
      48,
      36,
      Math.PI * 0.5,
      Math.PI * 1.5,
      0,
      Math.PI
    );
    const crustMat = new THREE.MeshStandardMaterial({
      map: moonMap || fallbackMoon.colorMap,
      bumpMap: moonBump || fallbackMoon.bumpMap,
      bumpScale: 0.05,
      roughness: 0.86,
      side: THREE.DoubleSide,
    });
    this.root.add(new THREE.Mesh(crustGeo, crustMat));

    // Silicate Mantle
    const mantleGeo = new THREE.SphereGeometry(
      0.88,
      36,
      28,
      Math.PI * 0.5,
      Math.PI * 1.5,
      0,
      Math.PI
    );
    const mantleMat = new THREE.MeshStandardMaterial({
      color: '#c44520',
      emissive: '#5a1604',
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    this.root.add(new THREE.Mesh(mantleGeo, mantleMat));

    // Cutaway layered faces
    const cutFaceMat = new THREE.MeshBasicMaterial({
      map: this.createCutawayTexture(),
      side: THREE.DoubleSide,
    });
    const semiCircleGeo = new THREE.CircleGeometry(1.0, 48, -Math.PI * 0.5, Math.PI);

    const faceA = new THREE.Mesh(semiCircleGeo, cutFaceMat);
    faceA.rotation.y = Math.PI * 0.5;
    this.root.add(faceA);

    const faceB = new THREE.Mesh(semiCircleGeo, cutFaceMat);
    faceB.rotation.y = 0;
    this.root.add(faceB);

    // Convective Molten Core
    this.coreMat = new THREE.ShaderMaterial({
      vertexShader: MOLTEN_CORE_VERT,
      fragmentShader: MOLTEN_CORE_FRAG,
      uniforms: { uTime: { value: 0 } },
    });
    this.root.add(new THREE.Mesh(new THREE.SphereGeometry(0.38, 36, 36), this.coreMat));

    // Soft additive magma glow halo
    const glowSprite = this.createCoreHalo();
    this.root.add(glowSprite);

    window.addEventListener('resize', this.handleResize);
  }

  private createCoreHalo(): THREE.Sprite {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 240, 180, 0.85)');
    g.addColorStop(0.4, 'rgba(255, 130, 30, 0.42)');
    g.addColorStop(1, 'rgba(255, 60, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(c);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sprite.scale.set(1.25, 1.25, 1);
    return sprite;
  }

  private createCutawayTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0.0, '#fff9cc');
    grad.addColorStop(0.28, '#ffae24');
    grad.addColorStop(0.56, '#df4f1c');
    grad.addColorStop(0.86, '#8c2810');
    grad.addColorStop(0.92, '#7d8594');
    grad.addColorStop(1.0, '#bec5d0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public update(elapsed: number): void {
    this.coreMat.uniforms.uTime.value = elapsed;
    this.root.rotation.y = -0.52 + Math.sin(elapsed * 0.55) * 0.32;
    this.renderer.render(this.scene, this.camera);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }
}
