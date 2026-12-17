import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Convert geographic (lon in [-180,180], lat in [-90,90]) to equirectangular canvas (x,y) */
function geoToXY(lon: number, lat: number, w: number, h: number): [number, number] {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return [x, y];
}

function drawContinent(
  ctx: CanvasRenderingContext2D,
  coords: [number, number][],
  w: number,
  h: number,
  fill: string | CanvasGradient,
  stroke?: string
): void {
  if (coords.length < 3) return;
  ctx.beginPath();
  const [sx, sy] = geoToXY(coords[0][0], coords[0][1], w, h);
  ctx.moveTo(sx, sy);
  for (let i = 1; i < coords.length; i++) {
    const [x, y] = geoToXY(coords[i][0], coords[i][1], w, h);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

export interface EarthTextureBundle {
  colorMap: THREE.CanvasTexture;
  specularMap: THREE.CanvasTexture;
  cloudsMap: THREE.CanvasTexture;
}

/**
 * Generates high-resolution procedural Earth textures (diffuse, specular, clouds)
 * with recognizable continental silhouettes, deserts, polar ice, and ocean depth.
 */
export function createEarthTextures(): EarthTextureBundle {
  const w = 1024;
  const h = 512;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const specCanvas = document.createElement('canvas');
  specCanvas.width = w;
  specCanvas.height = h;
  const sctx = specCanvas.getContext('2d')!;

  // Deep ocean gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0.0, '#1a4270');
  oceanGrad.addColorStop(0.2, '#0d3b6e');
  oceanGrad.addColorStop(0.5, '#0b4b8a');
  oceanGrad.addColorStop(0.8, '#0d3b6e');
  oceanGrad.addColorStop(1.0, '#163861');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle bathymetry ocean variation
  const rand = mulberry32(42);
  for (let i = 0; i < 240; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 18 + rand() * 75;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, rand() > 0.5 ? 'rgba(38, 128, 196, 0.14)' : 'rgba(5, 22, 52, 0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ocean is specular, land is matte
  sctx.fillStyle = '#c8c8c8';
  sctx.fillRect(0, 0, w, h);

  // Simplified accurate continent polygons [lon, lat]
  const northAmerica: [number, number][] = [
    [-166, 66], [-152, 70], [-132, 69], [-115, 68], [-95, 69], [-80, 62],
    [-64, 60], [-55, 50], [-66, 44], [-75, 35], [-81, 25], [-89, 21],
    [-84, 10], [-78, 8], [-86, 12], [-96, 16], [-105, 20], [-113, 30],
    [-124, 40], [-128, 52], [-142, 60], [-160, 58],
  ];

  const greenland: [number, number][] = [
    [-52, 60], [-42, 62], [-22, 72], [-20, 81], [-45, 83], [-62, 77], [-55, 68],
  ];

  const southAmerica: [number, number][] = [
    [-78, 9], [-68, 11], [-52, 4], [-35, -6], [-38, -16], [-45, -24],
    [-54, -34], [-65, -43], [-68, -55], [-74, -52], [-73, -38], [-71, -20],
    [-81, -5], [-79, 2],
  ];

  const europe: [number, number][] = [
    [-9, 37], [-9, 43], [-2, 48], [2, 51], [8, 55], [5, 61], [15, 69],
    [30, 70], [45, 67], [55, 58], [48, 47], [38, 45], [28, 41], [22, 37],
    [14, 41], [8, 44], [2, 42], [-5, 36],
  ];

  const africa: [number, number][] = [
    [-17, 15], [-10, 32], [10, 37], [25, 32], [33, 31], [43, 12],
    [51, 11], [41, -3], [39, -15], [32, -26], [20, -35], [15, -28],
    [12, -12], [9, 4], [-8, 5], [-16, 11],
  ];

  const asia: [number, number][] = [
    [34, 37], [44, 42], [55, 58], [66, 68], [95, 74], [135, 71], [168, 66],
    [160, 56], [142, 52], [135, 38], [122, 31], [118, 22], [108, 15],
    [102, 2], [97, 16], [88, 22], [77, 8], [68, 23], [58, 25], [48, 29],
    [43, 13], [36, 28],
  ];

  const australia: [number, number][] = [
    [114, -22], [128, -14], [142, -11], [153, -25], [150, -37], [137, -35],
    [122, -34], [114, -30],
  ];

  const japan: [number, number][] = [
    [131, 32], [136, 34], [141, 38], [145, 44], [141, 44], [136, 37], [130, 33],
  ];

  const uk: [number, number][] = [
    [-5, 50], [1, 51], [0, 55], [-4, 58], [-6, 55],
  ];

  const madagascar: [number, number][] = [
    [44, -25], [47, -25], [50, -14], [48, -13], [44, -19],
  ];

  const landGrad = ctx.createLinearGradient(0, 0, 0, h);
  landGrad.addColorStop(0.0, '#dce8f0');
  landGrad.addColorStop(0.18, '#4e7d4b');
  landGrad.addColorStop(0.36, '#6e9453');
  landGrad.addColorStop(0.5, '#3b7a42');
  landGrad.addColorStop(0.66, '#7a9250');
  landGrad.addColorStop(0.85, '#597a4b');
  landGrad.addColorStop(1.0, '#e5eff7');

  const allLand = [
    northAmerica, southAmerica, europe, africa, asia, australia, japan, uk, madagascar,
  ];

  for (const poly of allLand) {
    drawContinent(ctx, poly, w, h, landGrad, 'rgba(92, 182, 212, 0.35)');
    drawContinent(sctx, poly, w, h, '#181818');
  }

  // Greenland ice sheet
  drawContinent(ctx, greenland, w, h, '#e4eef7', 'rgba(140, 200, 235, 0.45)');
  drawContinent(sctx, greenland, w, h, '#303030');

  // Sahara, Arabia, Outback desert shading
  const deserts: [number, number, number, number, string][] = [
    [12, 23, 72, 26, 'rgba(214, 173, 110, 0.72)'],
    [45, 22, 28, 18, 'rgba(218, 176, 114, 0.68)'],
    [133, -24, 34, 18, 'rgba(196, 134, 82, 0.62)'],
    [-110, 35, 26, 16, 'rgba(190, 154, 102, 0.45)'],
    [88, 42, 42, 14, 'rgba(198, 166, 118, 0.52)'],
  ];
  for (const [lon, lat, rx, ry, col] of deserts) {
    const [cx, cy] = geoToXY(lon, lat, w, h);
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(214,173,110,0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Polar ice caps (Arctic + Antarctica)
  const arcticGrad = ctx.createLinearGradient(0, 0, 0, h * 0.14);
  arcticGrad.addColorStop(0, '#f0f7ff');
  arcticGrad.addColorStop(0.65, 'rgba(232, 244, 255, 0.85)');
  arcticGrad.addColorStop(1, 'rgba(232, 244, 255, 0)');
  ctx.fillStyle = arcticGrad;
  ctx.fillRect(0, 0, w, h * 0.14);

  const antarcticGrad = ctx.createLinearGradient(0, h * 0.86, 0, h);
  antarcticGrad.addColorStop(0, 'rgba(236, 245, 255, 0)');
  antarcticGrad.addColorStop(0.45, 'rgba(236, 245, 255, 0.9)');
  antarcticGrad.addColorStop(1, '#f4f9ff');
  ctx.fillStyle = antarcticGrad;
  ctx.fillRect(0, h * 0.86, w, h * 0.14);

  // Subtle terrain mottling
  for (let i = 0; i < 600; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 4 + rand() * 14;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cloud layer canvas
  const cloudCanvas = document.createElement('canvas');
  cloudCanvas.width = w;
  cloudCanvas.height = h;
  const cctx = cloudCanvas.getContext('2d')!;
  cctx.clearRect(0, 0, w, h);

  const cRand = mulberry32(1337);
  for (let i = 0; i < 210; i++) {
    const x = cRand() * w;
    const y = (0.08 + cRand() * 0.84) * h;
    const rx = 18 + cRand() * 72;
    const ry = 6 + cRand() * 20;
    const rot = (cRand() - 0.5) * 0.45;
    const alpha = 0.08 + cRand() * 0.22;
    cctx.save();
    cctx.translate(x, y);
    cctx.rotate(rot);
    const g = cctx.createRadialGradient(0, 0, 2, 0, 0, rx);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.6, `rgba(235, 246, 255, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    cctx.scale(1, ry / rx);
    cctx.fillStyle = g;
    cctx.beginPath();
    cctx.arc(0, 0, rx, 0, Math.PI * 2);
    cctx.fill();
    cctx.restore();
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;

  const specularMap = new THREE.CanvasTexture(specCanvas);
  specularMap.wrapS = THREE.RepeatWrapping;

  const cloudsMap = new THREE.CanvasTexture(cloudCanvas);
  cloudsMap.colorSpace = THREE.SRGBColorSpace;
  cloudsMap.wrapS = THREE.RepeatWrapping;

  return { colorMap, specularMap, cloudsMap };
}

export interface MoonTextureBundle {
  colorMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

/**
 * Generates procedural cratered lunar albedo + bump maps with dark maria basins.
 */
export function createMoonTextures(): MoonTextureBundle {
  const w = 512;
  const h = 256;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#aeb3bc';
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);

  const rand = mulberry32(2026);

  // Dark basaltic maria
  for (let i = 0; i < 18; i++) {
    const x = rand() * w;
    const y = (0.15 + rand() * 0.7) * h;
    const r = 18 + rand() * 52;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(72, 77, 86, 0.55)');
    g.addColorStop(0.65, 'rgba(84, 90, 100, 0.32)');
    g.addColorStop(1, 'rgba(110, 115, 124, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Impact craters
  for (let i = 0; i < 240; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1.8 + Math.pow(rand(), 2.4) * 18;

    ctx.fillStyle = `rgba(68, 72, 80, ${0.18 + rand() * 0.25})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(220, 226, 236, ${0.18 + rand() * 0.25})`;
    ctx.lineWidth = Math.max(0.8, r * 0.14);
    ctx.beginPath();
    ctx.arc(x, y, r * 1.05, 0, Math.PI * 2);
    ctx.stroke();

    bctx.fillStyle = 'rgba(40, 40, 40, 0.45)';
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();

    bctx.strokeStyle = 'rgba(215, 215, 215, 0.5)';
    bctx.lineWidth = Math.max(1, r * 0.16);
    bctx.beginPath();
    bctx.arc(x, y, r * 1.06, 0, Math.PI * 2);
    bctx.stroke();
  }

  const colorMap = new THREE.CanvasTexture(canvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;

  return { colorMap, bumpMap };
}
