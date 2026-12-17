import * as THREE from 'three';
import { createMoonTextures } from '../textures';

const MOLTEN_CORE_VERT = /* glsl */ `
  varying vec3 vPos;
  varying vec3 vNormal;
  void main() {
    vPos = position;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const MOLTEN_CORE_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec3 vPos;
  varying vec3 vNormal;

  void main() {
    float wave = sin(vPos.x * 9.0 + uTime * 2.2) * cos(vPos.y * 9.0 - uTime * 1.7) * 0.5 + 0.5;
    float radial = length(vPos);
    vec3 innerHot = vec3(1.0, 0.96, 0.72);
    vec3 outerLava = vec3(1.0, 0.42, 0.08);
    vec3 col = mix(outerLava, innerHot, smoothstep(0.65, 0.25, radial) + wave * 0.2);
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
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 150) / (container.clientHeight || 120),
      0.1,
      50
    );
    this.camera.position.set(0.35, 0.45, 3.6);
    this.camera.lookAt(0, 0, 0);

    const amb = new THREE.AmbientLight('#8aa4c8', 0.85);
    const key = new THREE.DirectionalLight('#ffffff', 1.85);
    key.position.set(4, 3, 5);
    const coreLight = new THREE.PointLight('#ff9436', 2.4, 4);
    this.scene.add(amb, key, coreLight);

    this.root = new THREE.Group();
    this.root.rotation.y = -0.35;
    this.root.rotation.x = 0.2;
    this.scene.add(this.root);

    const moonTex = createMoonTextures();

    const crustGeo = new THREE.SphereGeometry(
      1.0,
      40,
      32,
      Math.PI * 0.5,
      Math.PI * 1.5,
      0,
      Math.PI
    );
    const crustMat = new THREE.MeshStandardMaterial({
      map: moonTex.colorMap,
      bumpMap: moonTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    this.root.add(new THREE.Mesh(crustGeo, crustMat));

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
      emissive: '#541404',
      roughness: 0.65,
      side: THREE.DoubleSide,
    });
    this.root.add(new THREE.Mesh(mantleGeo, mantleMat));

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

    this.coreMat = new THREE.ShaderMaterial({
      vertexShader: MOLTEN_CORE_VERT,
      fragmentShader: MOLTEN_CORE_FRAG,
      uniforms: { uTime: { value: 0 } },
    });
    const coreMesh = new THREE.Mesh(new THREE.SphereGeometry(0.36, 32, 32), this.coreMat);
    this.root.add(coreMesh);

    window.addEventListener('resize', this.handleResize);
  }

  private createCutawayTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const cx = 128;
    const cy = 128;
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 128);
    grad.addColorStop(0.0, '#fff7c2');
    grad.addColorStop(0.28, '#ffae2b');
    grad.addColorStop(0.55, '#d94d1e');
    grad.addColorStop(0.86, '#8c2b12');
    grad.addColorStop(0.92, '#7d8594');
    grad.addColorStop(1.0, '#b5bcc7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public update(elapsed: number): void {
    this.coreMat.uniforms.uTime.value = elapsed;
    this.root.rotation.y = -0.55 + Math.sin(elapsed * 0.55) * 0.35;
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
