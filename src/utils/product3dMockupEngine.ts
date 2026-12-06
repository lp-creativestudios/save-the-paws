import * as THREE from 'three';
import {
  analyzePhotoPackagingShape,
  computeBorderEdgeRgb,
  computeDominantRgb,
  computeOpaqueContentBounds,
  computeOrbitAngle,
  hashStringToPhase,
  sculptStandUpBagVertex,
  type MockupShape,
  type MockupShapeInput,
  type RgbColor,
} from './product3d';

export interface DetectedMockupInfo {
  shape: MockupShape;
  detectedFromPhoto: boolean;
  aspect: number;
}

interface MockupTexturePack {
  frontMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  sideColor: THREE.Color;
  crimpColor: THREE.Color;
  accentColor: THREE.Color;
  capColor: THREE.Color | null;
  aspect: number;
  detectedShape: MockupShape;
  detectedFromPhoto: boolean;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  hasCustomBack: boolean;
}

export interface MockupRenderTarget {
  id: string;
  canvas: HTMLCanvasElement;
  imageSrc: string;
  backImageSrc?: string;
  shape: MockupShape;
  name?: string;
  subCategory?: string;
  brand: string;
  unit: string;
  paused: boolean;
  manualYawRad: number | null;
  manualPitchRad: number;
  orbitSpeed: number;
  phaseRad: number;
  onFrameRendered?: (angleDeg: number) => void;
  onShapeDetected?: (info: DetectedMockupInfo) => void;
}

interface PackModelRig {
  group: THREE.Group;
  frontMaterial: THREE.MeshStandardMaterial;
  backMaterial: THREE.MeshStandardMaterial;
  bodyMaterial: THREE.MeshStandardMaterial;
  crimpMaterial: THREE.MeshStandardMaterial;
  trimMaterial: THREE.MeshStandardMaterial;
  baseY: number;
}

interface PackagingMicroTextures {
  crimpNormalMap: THREE.DataTexture;
  laminateNormalMap: THREE.DataTexture;
  laminateRoughnessMap: THREE.DataTexture;
  foilNormalMap: THREE.DataTexture;
  foilRoughnessMap: THREE.DataTexture;
  ribbedCapNormalMap: THREE.DataTexture;
  paperboardNormalMap: THREE.DataTexture;
  paperboardRoughnessMap: THREE.DataTexture;
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function rgbToHexCss(c: RgbColor): string {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

/**
 * Deterministic 2D hash for crisp procedural micro-textures (zero external assets).
 */
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise2d(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2d(x: number, y: number, octaves = 3): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise2d(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

function buildNormalMapFromHeight(
  height: Float32Array,
  w: number,
  h: number,
  strength: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const ym = (y - 1 + h) % h;
    const yp = (y + 1) % h;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (height[y * w + xp] - height[y * w + xm]) * strength;
      const dy = (height[yp * w + x] - height[ym * w + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * w + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function buildRoughnessMapFromValues(
  values: Float32Array,
  w: number,
  h: number,
  repeatX = 1,
  repeatY = 1
): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

let cachedMicroTextures: PackagingMicroTextures | null = null;

/**
 * Generates realistic procedural PBR micro-textures once and caches them:
 * corrugated heat-seal teeth, organic laminate film ripples, metallic retort foil,
 * ribbed screw-cap flutes, and coated cardstock paperboard grain.
 */
function getPackagingMicroTextures(): PackagingMicroTextures {
  if (cachedMicroTextures) return cachedMicroTextures;

  // 1. Corrugated vertical heat-seal crimp teeth + horizontal press channel
  const cw = 256;
  const ch = 64;
  const crimpH = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) {
    const ny = y / (ch - 1);
    const channelEnv =
      ny < 0.14 || ny > 0.86 ? 0.25 : 1.0 - Math.pow(Math.abs(ny - 0.5) * 2, 4) * 0.22;
    const midGroove = Math.abs(ny - 0.5) < 0.08 ? -0.35 : 0;
    for (let x = 0; x < cw; x++) {
      const tooth = Math.sin((x / cw) * Math.PI * 2 * 44) * 0.5 + 0.5;
      const sharpTooth = Math.pow(tooth, 1.35);
      crimpH[y * cw + x] = sharpTooth * channelEnv + midGroove;
    }
  }
  const crimpNormalMap = buildNormalMapFromHeight(crimpH, cw, ch, 2.8, 1, 1);

  // 2. Stand-up laminate film: subtle tension ripples + fine satin micro-pebble
  const lw = 192;
  const lh = 192;
  const lamH = new Float32Array(lw * lh);
  const lamR = new Float32Array(lw * lh);
  for (let y = 0; y < lh; y++) {
    const ny = y / lh;
    for (let x = 0; x < lw; x++) {
      const nx = x / lw;
      // Organic diagonal & vertical tension folds near top/bottom seams
      const seamWeight = Math.min(1, Math.abs(ny - 0.5) * 1.9);
      const ripple =
        Math.sin(nx * Math.PI * 6 + fbm2d(nx * 5, ny * 5, 2) * 2.4) * 0.18 * seamWeight +
        fbm2d(nx * 10, ny * 6, 3) * 0.26;
      const pebble = hash2d(x, y) * 0.035;
      lamH[y * lw + x] = ripple + pebble;
      lamR[y * lw + x] = 0.28 + fbm2d(nx * 8 + 3, ny * 8 + 7, 2) * 0.16 + pebble * 0.4;
    }
  }
  const laminateNormalMap = buildNormalMapFromHeight(lamH, lw, lh, 1.55, 1, 1);
  const laminateRoughnessMap = buildRoughnessMapFromValues(lamR, lw, lh, 1, 1);

  // 3. Metallic retort foil pouch: sleek smooth crinkles + crisp reflective micro-sheen
  const foilH = new Float32Array(lw * lh);
  const foilR = new Float32Array(lw * lh);
  for (let y = 0; y < lh; y++) {
    const ny = y / lh;
    for (let x = 0; x < lw; x++) {
      const nx = x / lw;
      const crinkle =
        Math.sin((nx * 3.5 + ny * 2.2) * Math.PI * 2 + fbm2d(nx * 4, ny * 4, 2) * 3.2) * 0.14 +
        fbm2d(nx * 9 + 11, ny * 7 + 5, 3) * 0.24;
      foilH[y * lw + x] = crinkle;
      foilR[y * lw + x] = 0.14 + fbm2d(nx * 12, ny * 12, 2) * 0.12;
    }
  }
  const foilNormalMap = buildNormalMapFromHeight(foilH, lw, lh, 1.65, 1, 1);
  const foilRoughnessMap = buildRoughnessMapFromValues(foilR, lw, lh, 1, 1);

  // 4. Ribbed molded bottle-cap vertical grip flutes
  const rw = 256;
  const rh = 32;
  const ribH = new Float32Array(rw * rh);
  for (let y = 0; y < rh; y++) {
    const ny = y / (rh - 1);
    const capEdge = ny < 0.14 || ny > 0.88 ? 0.1 : 1.0;
    for (let x = 0; x < rw; x++) {
      const flute = Math.sin((x / rw) * Math.PI * 2 * 48) * 0.5 + 0.5;
      ribH[y * rw + x] = Math.pow(flute, 1.5) * capEdge;
    }
  }
  const ribbedCapNormalMap = buildNormalMapFromHeight(ribH, rw, rh, 2.4, 2, 1);

  // 5. Coated retail paperboard micro-grain
  const pw = 128;
  const ph = 128;
  const paperH = new Float32Array(pw * ph);
  const paperR = new Float32Array(pw * ph);
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const fiber = fbm2d((x / pw) * 28, (y / ph) * 28, 2);
      const speck = hash2d(x * 1.7, y * 1.3);
      paperH[y * pw + x] = fiber * 0.22 + speck * 0.08;
      paperR[y * pw + x] = 0.34 + fiber * 0.14 + speck * 0.04;
    }
  }
  const paperboardNormalMap = buildNormalMapFromHeight(paperH, pw, ph, 0.9, 2, 2);
  const paperboardRoughnessMap = buildRoughnessMapFromValues(paperR, pw, ph, 2, 2);

  cachedMicroTextures = {
    crimpNormalMap,
    laminateNormalMap,
    laminateRoughnessMap,
    foilNormalMap,
    foilRoughnessMap,
    ribbedCapNormalMap,
    paperboardNormalMap,
    paperboardRoughnessMap,
  };
  return cachedMicroTextures;
}

/**
 * Builds a commercial studio softbox light-tent environment map (PMREM).
 * Produces sharp sweeping vertical softbox reflections and dark negative-fill
 * contrast bands across curved bags, metallic pouches, glossy bottles, and beveled boxes.
 */
function createStudioSoftboxEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x161519);

  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];

  const addPanel = (
    w: number,
    h: number,
    colorHex: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number]
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
    disposables.push(geo, mat);
  };

  // Hero left tall studio strip softbox (warm daylight key streak)
  addPanel(2.6, 8.2, 0xfff7ea, 3.8, [-5.4, 1.2, 3.6], [0, 0, 0]);
  // Secondary narrow specular kicker strip (creates crisp double highlight on bottles/foil)
  addPanel(0.95, 7.2, 0xffffff, 4.4, [-2.2, 1.4, 5.8], [0, 0, 0]);
  // Right cool rim softbox (clean rim separation along gussets & bevels)
  addPanel(2.4, 7.6, 0xe8f1ff, 3.1, [5.6, 1.0, 2.4], [0, 0, 0]);
  // Overhead boom diffuser softbox (illuminates top crimps, bottle shoulders & caps)
  addPanel(6.2, 4.2, 0xffffff, 2.6, [0, 6.2, 1.0], [0, 0, 0]);
  // Rear warm champagne accent softbox (back-edge rim glow during 360 orbit)
  addPanel(4.2, 5.4, 0xf6e2b8, 2.2, [0.4, 1.8, -5.8], [0, 0, 0]);
  // Ivory studio table floor bounce
  addPanel(12, 12, 0xf2e7d3, 1.05, [0, -4.6, 0.5], [0, 0, 0]);
  // Dark negative-fill flags to sharpen specular contrast edges
  addPanel(3.2, 8.0, 0x060608, 1.0, [-6.2, 0.4, -1.6], [0, 0, 0]);
  addPanel(3.2, 8.0, 0x060608, 1.0, [6.2, 0.4, -1.8], [0, 0, 0]);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromScene(envScene, 0.025);
  pmrem.dispose();

  for (const item of disposables) {
    item.dispose();
  }

  return envRT.texture;
}

/**
 * Generates a photorealistic commercial back packaging label (640x800)
 * matching the true edge tone of the uploaded artwork.
 */
function createBackPanelTexture(
  edgeRgb: RgbColor,
  accentRgb: RgbColor,
  brand: string,
  unit: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const darkR = Math.max(10, Math.round(edgeRgb.r * 0.58));
    const darkG = Math.max(10, Math.round(edgeRgb.g * 0.58));
    const darkB = Math.max(10, Math.round(edgeRgb.b * 0.58));

    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, `rgb(${edgeRgb.r}, ${edgeRgb.g}, ${edgeRgb.b})`);
    grad.addColorStop(0.55, `rgb(${Math.round((edgeRgb.r + darkR) * 0.5)}, ${Math.round((edgeRgb.g + darkG) * 0.5)}, ${Math.round((edgeRgb.b + darkB) * 0.5)})`);
    grad.addColorStop(1, `rgb(${darkR}, ${darkG}, ${darkB})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle top zip-band & vertical center back fin-seal seam
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, 0, canvas.width, 52);
    const finGrad = ctx.createLinearGradient(canvas.width * 0.46, 0, canvas.width * 0.54, 0);
    finGrad.addColorStop(0, 'rgba(0,0,0,0)');
    finGrad.addColorStop(0.45, 'rgba(0,0,0,0.22)');
    finGrad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    finGrad.addColorStop(0.56, 'rgba(0,0,0,0.16)');
    finGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = finGrad;
    ctx.fillRect(canvas.width * 0.44, 0, canvas.width * 0.12, canvas.height);

    // Brand header lockup
    const luminance = (edgeRgb.r * 0.299 + edgeRgb.g * 0.587 + edgeRgb.b * 0.114) / 255;
    const headerInk = luminance > 0.65 ? '#151518' : '#FAF6EE';
    ctx.fillStyle = headerInk;
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((brand || 'SAVE THE PAWS').toUpperCase(), canvas.width / 2, 102);

    ctx.fillStyle = luminance > 0.65 ? 'rgba(21,21,24,0.68)' : 'rgba(250,246,238,0.74)';
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('CLINICAL GRADE NUTRITION & DAILY WELLNESS', canvas.width / 2, 130);

    // Commercial back nutrition card
    const cardX = 56;
    const cardY = 158;
    const cardW = canvas.width - 112;
    const cardH = 516;
    ctx.fillStyle = 'rgba(251, 248, 241, 0.96)';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 20);
    ctx.fill();

    // Accent top bar inside card
    ctx.fillStyle = rgbToHexCss(accentRgb);
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, 12, [20, 20, 0, 0]);
    ctx.fill();

    // Header row inside nutrition card
    ctx.fillStyle = '#141418';
    ctx.textAlign = 'left';
    ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('GUARANTEED ANALYSIS', cardX + 28, cardY + 52);

    ctx.fillStyle = '#52525B';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      unit ? `NET WT. ${unit.toUpperCase()} · BATCH #STP-2026` : 'VET-CURATED FORMULA · BATCH #STP-2026',
      cardX + 28,
      cardY + 78
    );

    // Gold Vet-Verified Seal emblem on top right of card
    const sealX = cardX + cardW - 56;
    const sealY = cardY + 56;
    ctx.beginPath();
    ctx.arc(sealX, sealY, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#C99B2E';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sealX, sealY, 23, 0, Math.PI * 2);
    ctx.strokeStyle = '#FAF5E8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 10px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VET', sealX, sealY - 2);
    ctx.fillText('OK', sealX, sealY + 11);

    ctx.strokeStyle = 'rgba(20, 20, 24, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cardX + 28, cardY + 98);
    ctx.lineTo(cardX + cardW - 28, cardY + 98);
    ctx.stroke();

    const rows: [string, string][] = [
      ['Crude Protein (Min)', '28.0%'],
      ['Crude Fat (Min)', '14.0%'],
      ['Crude Fiber (Max)', '3.5%'],
      ['Moisture (Max)', '10.0%'],
      ['Omega 3 & 6 Fatty Acids', '2.4%'],
      ['Calcium / Phosphorus', '1.2% / 0.9%'],
    ];
    ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
    rows.forEach(([label, val], idx) => {
      const y = cardY + 132 + idx * 34;
      ctx.fillStyle = '#27272A';
      ctx.textAlign = 'left';
      ctx.fillText(label, cardX + 28, y);
      ctx.fillStyle = '#09090B';
      ctx.textAlign = 'right';
      ctx.fillText(val, cardX + cardW - 28, y);
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cardX + 28, y + 11);
      ctx.lineTo(cardX + cardW - 28, y + 11);
      ctx.stroke();
    });

    // Daily Feeding Guide mini box
    const guideY = cardY + 344;
    ctx.fillStyle = 'rgba(24, 24, 27, 0.05)';
    ctx.beginPath();
    ctx.roundRect(cardX + 24, guideY, cardW - 48, 66, 10);
    ctx.fill();

    ctx.fillStyle = '#18181B';
    ctx.textAlign = 'left';
    ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('DAILY FEEDING GUIDE', cardX + 38, guideY + 22);
    ctx.fillStyle = '#52525B';
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('2–5 kg: 60–110g   ·   5–15 kg: 110–240g   ·   15+ kg: 240g+', cardX + 38, guideY + 46);

    // High-contrast EAN-13 barcode + digits
    const barY = cardY + 428;
    const barX = cardX + 112;
    ctx.fillStyle = '#111113';
    for (let i = 0; i < 54; i++) {
      const bw = i % 7 === 0 ? 4.2 : i % 3 === 0 ? 2.4 : 1.5;
      const bh = i === 0 || i === 1 || i === 26 || i === 27 || i === 52 || i === 53 ? 58 : 48;
      ctx.fillRect(barX + i * 5.6, barY, bw, bh);
    }
    ctx.fillStyle = '#27272A';
    ctx.font = '600 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('8  904256  710294', canvas.width / 2, barY + 68);

    // Bottom Seal & Studio AO vignette
    ctx.fillStyle = luminance > 0.65 ? 'rgba(21,21,24,0.72)' : 'rgba(255,255,255,0.76)';
    ctx.textAlign = 'center';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('AUTHENTIC VET-VERIFIED PACK · SAVE THE PAWS KOLKATA', canvas.width / 2, 728);

    // Subtle physical seam shading around perimeter
    const edgeGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
    edgeGrad.addColorStop(0, 'rgba(0,0,0,0.22)');
    edgeGrad.addColorStop(0.06, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(0.94, 'rgba(0,0,0,0)');
    edgeGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const vertGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    vertGrad.addColorStop(0, 'rgba(0,0,0,0.18)');
    vertGrad.addColorStop(0.06, 'rgba(0,0,0,0)');
    vertGrad.addColorStop(0.92, 'rgba(0,0,0,0)');
    vertGrad.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = vertGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createUploadedFaceCanvas(
  img: HTMLImageElement,
  bounds: { x: number; y: number; width: number; height: number },
  probeSize: number,
  edgeRgb: RgbColor,
  cropTopFrac = 0,
  cropBottomFrac = 1,
  addPackagingShading = true
): HTMLCanvasElement {
  const natW = img.naturalWidth || img.width || 640;
  const natH = img.naturalHeight || img.height || 640;
  const rawSx = (bounds.x / probeSize) * natW;
  const rawSy = (bounds.y / probeSize) * natH;
  const rawSw = Math.max(1, (bounds.width / probeSize) * natW);
  const rawSh = Math.max(1, (bounds.height / probeSize) * natH);

  const safeTop = Math.max(0, Math.min(0.48, cropTopFrac));
  const safeBottom = Math.max(safeTop + 0.35, Math.min(1, cropBottomFrac));

  const insetX = rawSw * 0.024;
  const syStart = rawSy + rawSh * safeTop;
  const syEnd = rawSy + rawSh * safeBottom;
  const sliceH = Math.max(1, syEnd - syStart);
  const insetY = sliceH * 0.02;

  const sx = rawSx + insetX;
  const sy = syStart + insetY;
  const sw = Math.max(1, rawSw - insetX * 2);
  const sh = Math.max(1, sliceH - insetY * 2);

  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 640;
  faceCanvas.height = 800;
  const fCtx = faceCanvas.getContext('2d');

  if (fCtx) {
    fCtx.fillStyle = rgbToHexCss(edgeRgb);
    fCtx.fillRect(0, 0, faceCanvas.width, faceCanvas.height);

    fCtx.imageSmoothingEnabled = true;
    fCtx.imageSmoothingQuality = 'high';
    fCtx.drawImage(img, sx, sy, sw, sh, 0, 0, faceCanvas.width, faceCanvas.height);

    if (addPackagingShading) {
      const edgeGrad = fCtx.createLinearGradient(0, 0, faceCanvas.width, 0);
      edgeGrad.addColorStop(0, 'rgba(0,0,0,0.12)');
      edgeGrad.addColorStop(0.045, 'rgba(0,0,0,0.015)');
      edgeGrad.addColorStop(0.24, 'rgba(255,255,255,0.035)');
      edgeGrad.addColorStop(0.76, 'rgba(0,0,0,0)');
      edgeGrad.addColorStop(0.955, 'rgba(0,0,0,0.02)');
      edgeGrad.addColorStop(1, 'rgba(0,0,0,0.12)');
      fCtx.fillStyle = edgeGrad;
      fCtx.fillRect(0, 0, faceCanvas.width, faceCanvas.height);

      const vertGrad = fCtx.createLinearGradient(0, 0, 0, faceCanvas.height);
      vertGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
      vertGrad.addColorStop(0.065, 'rgba(0,0,0,0.05)');
      vertGrad.addColorStop(0.088, 'rgba(255,255,255,0.07)');
      vertGrad.addColorStop(0.115, 'rgba(0,0,0,0)');
      vertGrad.addColorStop(0.94, 'rgba(0,0,0,0)');
      vertGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
      fCtx.fillStyle = vertGrad;
      fCtx.fillRect(0, 0, faceCanvas.width, faceCanvas.height);
    }
  }

  return faceCanvas;
}

function createUploadedBackTexture(
  img: HTMLImageElement,
  fallbackEdgeRgb: RgbColor,
  shape: MockupShape,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const probeSize = 180;
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = probeSize;
  probeCanvas.height = probeSize;
  const pCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

  let bounds = { x: 0, y: 0, width: probeSize, height: probeSize };
  let edgeRgb = fallbackEdgeRgb;
  let bodyStartFrac = 0;
  let bodyEndFrac = 1;

  if (pCtx) {
    pCtx.fillStyle = '#FFFFFF';
    pCtx.fillRect(0, 0, probeSize, probeSize);
    pCtx.drawImage(img, 0, 0, probeSize, probeSize);
    try {
      const imgData = pCtx.getImageData(0, 0, probeSize, probeSize);
      bounds = computeOpaqueContentBounds(imgData.data, probeSize, probeSize);
      edgeRgb = computeBorderEdgeRgb(imgData.data, probeSize, probeSize, bounds);
      if (shape === 'bottle' || shape === 'dropper' || shape === 'jar') {
        const backAnalysis = analyzePhotoPackagingShape(
          imgData.data,
          probeSize,
          probeSize,
          bounds
        );
        if (backAnalysis.detectedFromPhoto) {
          bodyStartFrac = backAnalysis.bodyStartFrac;
          bodyEndFrac = backAnalysis.bodyEndFrac;
        }
      }
    } catch {
      // Cross-origin tainted canvas fallback
    }
  }

  const isCylinder = shape === 'bottle' || shape === 'dropper' || shape === 'jar';
  const backCanvas = createUploadedFaceCanvas(
    img,
    bounds,
    probeSize,
    edgeRgb,
    isCylinder ? bodyStartFrac : 0,
    isCylinder ? bodyEndFrac : 1,
    !isCylinder
  );

  const tex = new THREE.CanvasTexture(backCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createFrontArtworkTexture(
  img: HTMLImageElement,
  fallbackInput: MockupShapeInput,
  maxAnisotropy: number
): {
  frontMap: THREE.CanvasTexture;
  edgeRgb: RgbColor;
  accentRgb: RgbColor;
  capRgb: RgbColor | null;
  aspect: number;
  detectedShape: MockupShape;
  detectedFromPhoto: boolean;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
} {
  // Step 1: Analyze image pixels on a probe canvas to crop studio margins AND detect 3D packaging shape + size
  const probeSize = 180;
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = probeSize;
  probeCanvas.height = probeSize;
  const pCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

  let bounds = { x: 0, y: 0, width: probeSize, height: probeSize };
  let edgeRgb: RgbColor = { r: 34, g: 32, b: 30 };
  let accentRgb: RgbColor = { r: 196, g: 152, b: 58 };
  let capRgb: RgbColor | null = null;
  let detectedShape: MockupShape = 'bag';
  let detectedFromPhoto = false;
  let scaleX = 1;
  let scaleY = 1;
  let scaleZ = 1;
  let bodyStartFrac = 0;
  let bodyEndFrac = 1;

  if (pCtx) {
    pCtx.fillStyle = '#FFFFFF';
    pCtx.fillRect(0, 0, probeSize, probeSize);
    pCtx.drawImage(img, 0, 0, probeSize, probeSize);
    try {
      const imgData = pCtx.getImageData(0, 0, probeSize, probeSize);
      bounds = computeOpaqueContentBounds(imgData.data, probeSize, probeSize);
      edgeRgb = computeBorderEdgeRgb(imgData.data, probeSize, probeSize, bounds);
      accentRgb = computeDominantRgb(imgData.data, probeSize, probeSize);
      const analysis = analyzePhotoPackagingShape(
        imgData.data,
        probeSize,
        probeSize,
        bounds,
        fallbackInput
      );
      detectedShape = analysis.shape;
      detectedFromPhoto = analysis.detectedFromPhoto;
      scaleX = analysis.scaleX;
      scaleY = analysis.scaleY;
      scaleZ = analysis.scaleZ;
      bodyStartFrac = analysis.bodyStartFrac;
      bodyEndFrac = analysis.bodyEndFrac;
      capRgb = analysis.capRgb;
    } catch {
      // Cross-origin tainted canvas fallback
    }
  }

  const natW = img.naturalWidth || img.width || 640;
  const natH = img.naturalHeight || img.height || 640;
  const rawSw = Math.max(1, (bounds.width / probeSize) * natW);
  const rawSh = Math.max(1, (bounds.height / probeSize) * natH);
  const croppedAspect = Math.min(1.4, Math.max(0.32, rawSw / rawSh));

  const isCylinder =
    detectedShape === 'bottle' || detectedShape === 'dropper' || detectedShape === 'jar';

  const frontCanvas = createUploadedFaceCanvas(
    img,
    bounds,
    probeSize,
    edgeRgb,
    isCylinder && detectedFromPhoto ? bodyStartFrac : 0,
    isCylinder && detectedFromPhoto ? bodyEndFrac : 1,
    !isCylinder
  );

  const frontMap = new THREE.CanvasTexture(frontCanvas);
  frontMap.colorSpace = THREE.SRGBColorSpace;
  frontMap.anisotropy = maxAnisotropy;
  frontMap.needsUpdate = true;

  return {
    frontMap,
    edgeRgb,
    accentRgb,
    capRgb,
    aspect: croppedAspect,
    detectedShape,
    detectedFromPhoto,
    scaleX,
    scaleY,
    scaleZ,
  };
}

/**
 * Dual-layer commercial studio contact shadow (tight dark umbra + soft wide penumbra).
 */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Wide soft ambient penumbra
    const outer = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
    outer.addColorStop(0, 'rgba(18, 14, 10, 0.28)');
    outer.addColorStop(0.55, 'rgba(18, 14, 10, 0.12)');
    outer.addColorStop(1, 'rgba(18, 14, 10, 0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, 256, 256);

    // Tight dark contact umbra directly beneath package footprint
    ctx.save();
    ctx.translate(128, 128);
    ctx.scale(1.15, 0.62);
    const core = ctx.createRadialGradient(0, 0, 4, 0, 0, 62);
    core.addColorStop(0, 'rgba(10, 8, 6, 0.56)');
    core.addColorStop(0.58, 'rgba(12, 10, 8, 0.26)');
    core.addColorStop(1, 'rgba(12, 10, 8, 0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 64, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedWhiteTexture: THREE.DataTexture | null = null;

function getPlaceholderWhiteTexture(): THREE.DataTexture {
  if (!cachedWhiteTexture) {
    const pixel = new Uint8Array([255, 255, 255, 255]);
    cachedWhiteTexture = new THREE.DataTexture(pixel, 1, 1, THREE.RGBAFormat);
    cachedWhiteTexture.colorSpace = THREE.SRGBColorSpace;
    cachedWhiteTexture.needsUpdate = true;
  }
  return cachedWhiteTexture;
}

/**
 * Builds hyper-realistic sculpted multi-part 3D packaging rigs with physical cues:
 * - bag: inward V-fold accordion gussets, stuffed belly pillowing, corrugated heat-seal crimp, tear notches & zip-lock track
 * - pouch: contoured metallic retort foil doypack, corrugated foil perimeter welds & tear notches
 * - bottle: glossy blow-molded HDPE body, satin wraparound vinyl label contrast, threaded collar, ribbed flip-top cap & dispenser lip
 * - box: smoothly chamfered 3D retail carton with paperboard grain, spot-UV front & top tuck-flap seam + thumb-notch
 */
function buildCompositePackagingRig(
  shape: MockupShape,
  micro: PackagingMicroTextures,
  isSoftwareGl: boolean
): PackModelRig {
  const group = new THREE.Group();
  const placeholderMap = getPlaceholderWhiteTexture();

  const makeMat = (
    params: THREE.MeshPhysicalMaterialParameters
  ): THREE.MeshStandardMaterial => {
    if (isSoftwareGl) {
      const { clearcoat: _c, clearcoatRoughness: _cr, ...stdParams } = params;
      return new THREE.MeshStandardMaterial(stdParams);
    }
    return new THREE.MeshPhysicalMaterial(params);
  };

  const frontMaterial = makeMat({
    color: 0xffffff,
    map: placeholderMap,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.36,
    clearcoatRoughness: 0.30,
    envMapIntensity: 1.25,
  });

  const backMaterial = makeMat({
    color: 0xffffff,
    map: placeholderMap,
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.28,
    clearcoatRoughness: 0.36,
    envMapIntensity: 1.15,
  });

  const bodyMaterial = makeMat({
    color: 0x262528,
    roughness: 0.48,
    metalness: 0.06,
    clearcoat: 0.22,
    clearcoatRoughness: 0.42,
    envMapIntensity: 1.2,
  });

  // Corrugated heat-seal crimp material
  const crimpMaterial = makeMat({
    color: 0x2d2c30,
    roughness: 0.32,
    metalness: 0.28,
    clearcoat: 0.45,
    clearcoatRoughness: 0.26,
    normalMap: micro.crimpNormalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    envMapIntensity: 1.35,
  });

  // Metallic satin cap / collar / accent hardware
  const trimMaterial = makeMat({
    color: 0xd4c39a,
    roughness: 0.22,
    metalness: 0.62,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
    envMapIntensity: 1.45,
  });

  if (shape === 'bag') {
    // Glossy-satin flexible printed laminate sheen (realistic soft vertical studio speculars)
    frontMaterial.roughness = 0.28;
    frontMaterial.metalness = 0.04;
    if (frontMaterial instanceof THREE.MeshPhysicalMaterial) {
      frontMaterial.clearcoat = 0.46;
      frontMaterial.clearcoatRoughness = 0.22;
    }
    frontMaterial.envMapIntensity = 1.32;

    backMaterial.roughness = 0.32;
    backMaterial.metalness = 0.04;
    if (backMaterial instanceof THREE.MeshPhysicalMaterial) {
      backMaterial.clearcoat = 0.36;
      backMaterial.clearcoatRoughness = 0.28;
    }

    bodyMaterial.roughness = 0.34;
    bodyMaterial.metalness = 0.05;
    if (bodyMaterial instanceof THREE.MeshPhysicalMaterial) {
      bodyMaterial.clearcoat = 0.38;
      bodyMaterial.clearcoatRoughness = 0.26;
    }
    bodyMaterial.envMapIntensity = 1.28;

    // Laminate film micro-ripples on front, back & gussets (full maps on GPU, lean on SwiftShader)
    if (!isSoftwareGl) {
      frontMaterial.normalMap = micro.laminateNormalMap;
      frontMaterial.normalScale = new THREE.Vector2(0.22, 0.22);
      frontMaterial.roughnessMap = micro.laminateRoughnessMap;

      backMaterial.normalMap = micro.laminateNormalMap;
      backMaterial.normalScale = new THREE.Vector2(0.22, 0.22);
      backMaterial.roughnessMap = micro.laminateRoughnessMap;

      bodyMaterial.normalMap = micro.laminateNormalMap;
      bodyMaterial.normalScale = new THREE.Vector2(0.26, 0.26);
      bodyMaterial.roughnessMap = micro.laminateRoughnessMap;
    }

    // 1. Unified organic sculpted stand-up pet food pouch (exact 0.738 proportion, pinched top seal,
    // subtle horizontal zipper ridge, softly bowed filled lower hips, rounded pillowed front/back,
    // watertight inward V-fold side gussets, and softly rounded standing base)
    const bodyW = 1.24;
    const bodyH = 1.68;
    const bodyD = 0.56;
    const bodyGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyD, 22, 30, 10);
    const pos = bodyGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i) / (bodyW * 0.5);
      const ny = pos.getY(i) / (bodyH * 0.5);
      const nz = pos.getZ(i) / (bodyD * 0.5);
      const sculpted = sculptStandUpBagVertex(nx, ny, nz, bodyW, bodyH, bodyD);
      pos.setXYZ(i, sculpted.x, sculpted.y, sculpted.z);
    }
    bodyGeo.computeVertexNormals();

    // Seamless continuous printed laminate across top edge & side gussets (no artificial metal bar)
    const bodyMesh = new THREE.Mesh(bodyGeo, [
      bodyMaterial,
      bodyMaterial,
      bodyMaterial,
      bodyMaterial,
      frontMaterial,
      backMaterial,
    ]);
    bodyMesh.position.y = bodyH * 0.5;
    group.add(bodyMesh);

    // 2. Micro-recessed left & right easy-open tear notches tucked flush inside the wafer-thin top seal edge
    const notchMat = new THREE.MeshStandardMaterial({
      color: 0x09090b,
      roughness: 0.9,
      metalness: 0.0,
    });
    const notchGeo = new THREE.BoxGeometry(0.018, 0.008, 0.032);
    const notchY = bodyH * 0.935;
    const notchX = bodyW * 0.449;
    const leftNotch = new THREE.Mesh(notchGeo, notchMat);
    leftNotch.position.set(-notchX, notchY, 0);
    leftNotch.rotation.z = 0.28;
    const rightNotch = new THREE.Mesh(notchGeo, notchMat);
    rightNotch.position.set(notchX, notchY, 0);
    rightNotch.rotation.z = -0.28;
    group.add(leftNotch, rightNotch);

    // 3. Delicate pressed top heat-seal micro-seam lip along the very top crest
    const topCrestGeo = new THREE.BoxGeometry(bodyW * 0.916, 0.012, 0.028);
    const topCrest = new THREE.Mesh(topCrestGeo, bodyMaterial);
    topCrest.position.y = bodyH - 0.004;
    group.add(topCrest);
  } else if (shape === 'pouch') {
    // High-sheen metallic retort foil wet-food pouch
    frontMaterial.roughness = 0.19;
    frontMaterial.metalness = 0.22;
    if (frontMaterial instanceof THREE.MeshPhysicalMaterial) {
      frontMaterial.clearcoat = 0.92;
      frontMaterial.clearcoatRoughness = 0.12;
    }
    if (!isSoftwareGl) {
      frontMaterial.normalMap = micro.foilNormalMap;
      frontMaterial.normalScale = new THREE.Vector2(0.24, 0.24);
      frontMaterial.roughnessMap = micro.foilRoughnessMap;
    }
    frontMaterial.envMapIntensity = 1.45;

    backMaterial.roughness = 0.22;
    backMaterial.metalness = 0.24;
    if (backMaterial instanceof THREE.MeshPhysicalMaterial) {
      backMaterial.clearcoat = 0.86;
      backMaterial.clearcoatRoughness = 0.15;
    }
    if (!isSoftwareGl) {
      backMaterial.normalMap = micro.foilNormalMap;
      backMaterial.normalScale = new THREE.Vector2(0.24, 0.24);
      backMaterial.roughnessMap = micro.foilRoughnessMap;
    }

    crimpMaterial.metalness = 0.68;
    crimpMaterial.roughness = 0.24;
    if (crimpMaterial instanceof THREE.MeshPhysicalMaterial) {
      crimpMaterial.clearcoat = 0.78;
    }

    // 1. Contoured Doypack retort belly
    const bodyW = 1.14;
    const bodyH = 1.58;
    const bodyD = 0.32;
    const pouchGeo = new THREE.BoxGeometry(
      bodyW,
      bodyH,
      bodyD,
      isSoftwareGl ? 10 : 18,
      isSoftwareGl ? 12 : 22,
      isSoftwareGl ? 4 : 8
    );
    const pos = pouchGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const nx = x / (bodyW * 0.5);
      const ny = y / (bodyH * 0.5);
      const topPinch = 1 - Math.pow(Math.max(0, (ny + 0.25) / 1.25), 1.25) * 0.86;
      const lowerBelly = Math.exp(-Math.pow((ny + 0.34) / 0.62, 2));
      const pillow = 1 + (1 - nx * nx) * lowerBelly * 0.34;
      const edgePinch = 1 - Math.pow(Math.abs(nx), 4) * 0.42;
      pos.setZ(i, z * topPinch * pillow * edgePinch);
    }
    pouchGeo.computeVertexNormals();

    const pouchMesh = new THREE.Mesh(pouchGeo, [
      crimpMaterial,
      crimpMaterial,
      crimpMaterial,
      bodyMaterial,
      frontMaterial,
      backMaterial,
    ]);
    pouchMesh.position.y = bodyH * 0.5 + 0.02;
    group.add(pouchMesh);

    // 2. Metallic corrugated top foil seal header
    const topSealGeo = new THREE.BoxGeometry(bodyW * 1.035, 0.125, 0.024, 12, 2, 1);
    const topSeal = new THREE.Mesh(topSealGeo, crimpMaterial);
    topSeal.position.y = bodyH + 0.075;
    group.add(topSeal);

    // 3. Thin corrugated left & right foil heat-seal side flanges
    const sideFlangeGeo = new THREE.BoxGeometry(0.054, bodyH * 1.04, 0.022);
    const leftFlange = new THREE.Mesh(sideFlangeGeo, crimpMaterial);
    leftFlange.position.set(-bodyW * 0.512, bodyH * 0.5 + 0.04, 0);
    const rightFlange = new THREE.Mesh(sideFlangeGeo, crimpMaterial);
    rightFlange.position.set(bodyW * 0.512, bodyH * 0.5 + 0.04, 0);
    group.add(leftFlange, rightFlange);

    // 4. Stamped tear-notches on side flanges
    const notchMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 });
    const notchGeo = new THREE.BoxGeometry(0.032, 0.016, 0.03);
    const lNotch = new THREE.Mesh(notchGeo, notchMat);
    lNotch.position.set(-bodyW * 0.525, bodyH - 0.02, 0);
    const rNotch = new THREE.Mesh(notchGeo, notchMat);
    rNotch.position.set(bodyW * 0.525, bodyH - 0.02, 0);
    group.add(lNotch, rNotch);

    // 5. Rounded standing bottom gusset foot
    const footGeo = new THREE.BoxGeometry(bodyW * 0.95, 0.035, bodyD * 0.88);
    const footMesh = new THREE.Mesh(footGeo, bodyMaterial);
    footMesh.position.y = 0.02;
    group.add(footMesh);
  } else if (shape === 'bottle') {
    // Blow-molded glossy HDPE bottle + satin matte-vinyl wraparound label contrast
    bodyMaterial.roughness = 0.14;
    bodyMaterial.metalness = 0.04;
    if (bodyMaterial instanceof THREE.MeshPhysicalMaterial) {
      bodyMaterial.clearcoat = 1.0;
      bodyMaterial.clearcoatRoughness = 0.05;
    }
    bodyMaterial.envMapIntensity = 1.55;

    frontMaterial.roughness = 0.42;
    frontMaterial.metalness = 0.02;
    if (frontMaterial instanceof THREE.MeshPhysicalMaterial) {
      frontMaterial.clearcoat = 0.14;
      frontMaterial.clearcoatRoughness = 0.48;
    }

    backMaterial.roughness = 0.44;
    backMaterial.metalness = 0.02;
    if (backMaterial instanceof THREE.MeshPhysicalMaterial) {
      backMaterial.clearcoat = 0.12;
      backMaterial.clearcoatRoughness = 0.52;
    }

    crimpMaterial.normalMap = micro.ribbedCapNormalMap;
    crimpMaterial.normalScale = new THREE.Vector2(1.3, 1.3);
    crimpMaterial.roughness = 0.22;
    crimpMaterial.metalness = 0.12;
    if (crimpMaterial instanceof THREE.MeshPhysicalMaterial) {
      crimpMaterial.clearcoat = 0.78;
      crimpMaterial.clearcoatRoughness = 0.16;
    }

    const latheSegs = isSoftwareGl ? 24 : 40;
    const labelSegs = isSoftwareGl ? 22 : 36;

    // 1. Ergonomic LatheGeometry profile with base heel bevel & curved shoulder
    const points = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.36, 0.02),
      new THREE.Vector2(0.45, 0.0),
      new THREE.Vector2(0.495, 0.04),
      new THREE.Vector2(0.515, 0.12),
      new THREE.Vector2(0.515, 1.15),
      new THREE.Vector2(0.50, 1.24),
      new THREE.Vector2(0.45, 1.33),
      new THREE.Vector2(0.34, 1.41),
      new THREE.Vector2(0.24, 1.46),
      new THREE.Vector2(0.225, 1.52),
      new THREE.Vector2(0.238, 1.54),
      new THREE.Vector2(0.215, 1.57),
    ];
    const bottleGeo = new THREE.LatheGeometry(points, latheSegs);
    const bottleBody = new THREE.Mesh(bottleGeo, bodyMaterial);
    bottleBody.position.y = 0.01;
    group.add(bottleBody);

    // 2. Curved satin wraparound vinyl front & back labels
    const frontLabelGeo = new THREE.CylinderGeometry(
      0.521,
      0.521,
      0.98,
      labelSegs,
      1,
      true,
      -Math.PI * 0.44,
      Math.PI * 0.88
    );
    const frontLabel = new THREE.Mesh(frontLabelGeo, frontMaterial);
    frontLabel.position.y = 0.65;
    group.add(frontLabel);

    const backLabelGeo = new THREE.CylinderGeometry(
      0.519,
      0.519,
      0.98,
      labelSegs,
      1,
      true,
      Math.PI * 0.56,
      Math.PI * 0.88
    );
    const backLabel = new THREE.Mesh(backLabelGeo, backMaterial);
    backLabel.position.y = 0.65;
    group.add(backLabel);

    // 3. Satin metallic neck collar ring
    const collarGeo = new THREE.CylinderGeometry(0.242, 0.252, 0.075, labelSegs);
    const collar = new THREE.Mesh(collarGeo, trimMaterial);
    collar.position.y = 1.555;
    group.add(collar);

    // 4. Ribbed molded flip-top cap cylinder
    const capGeo = new THREE.CylinderGeometry(0.218, 0.232, 0.22, labelSegs, 1, false);
    const cap = new THREE.Mesh(capGeo, crimpMaterial);
    cap.position.y = 1.70;
    group.add(cap);

    // 5. Smooth beveled flip-top cap crown + dispenser spout lip
    const crownGeo = new THREE.CylinderGeometry(0.198, 0.218, 0.042, labelSegs);
    const crown = new THREE.Mesh(crownGeo, trimMaterial);
    crown.position.y = 1.828;
    group.add(crown);

    const spoutGeo = new THREE.BoxGeometry(0.085, 0.055, 0.14);
    const spout = new THREE.Mesh(spoutGeo, trimMaterial);
    spout.position.set(0, 1.835, 0.12);
    spout.rotation.x = 0.18;
    group.add(spout);
  } else if (shape === 'dropper') {
    // Apothecary glass/PET dropper bottle with wraparound front & back labels,
    // metallic ribbed screw collar, and soft-touch matte rubber squeeze pipette bulb
    bodyMaterial.roughness = 0.10;
    bodyMaterial.metalness = 0.06;
    if (bodyMaterial instanceof THREE.MeshPhysicalMaterial) {
      bodyMaterial.clearcoat = 1.0;
      bodyMaterial.clearcoatRoughness = 0.04;
    }
    bodyMaterial.envMapIntensity = 1.7;

    frontMaterial.roughness = 0.40;
    frontMaterial.metalness = 0.02;
    if (frontMaterial instanceof THREE.MeshPhysicalMaterial) {
      frontMaterial.clearcoat = 0.16;
      frontMaterial.clearcoatRoughness = 0.45;
    }

    backMaterial.roughness = 0.42;
    backMaterial.metalness = 0.02;
    if (backMaterial instanceof THREE.MeshPhysicalMaterial) {
      backMaterial.clearcoat = 0.14;
      backMaterial.clearcoatRoughness = 0.48;
    }

    // Soft-touch matte elastomer rubber squeeze bulb (contrasts sharply against glossy glass & collar)
    crimpMaterial.normalMap = null;
    crimpMaterial.roughness = 0.68;
    crimpMaterial.metalness = 0.02;
    if (crimpMaterial instanceof THREE.MeshPhysicalMaterial) {
      crimpMaterial.clearcoat = 0.08;
      crimpMaterial.clearcoatRoughness = 0.72;
    }

    // Ribbed metallic/satin dropper collar
    trimMaterial.normalMap = micro.ribbedCapNormalMap;
    trimMaterial.normalScale = new THREE.Vector2(1.4, 1.4);
    trimMaterial.roughness = 0.24;
    trimMaterial.metalness = 0.48;

    const latheSegs = isSoftwareGl ? 24 : 40;
    const labelSegs = isSoftwareGl ? 22 : 36;

    // 1. Sleek Boston-round apothecary bottle body
    const bodyPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.30, 0.02),
      new THREE.Vector2(0.38, 0.0),
      new THREE.Vector2(0.42, 0.045),
      new THREE.Vector2(0.432, 0.12),
      new THREE.Vector2(0.432, 1.04),
      new THREE.Vector2(0.415, 1.14),
      new THREE.Vector2(0.355, 1.24),
      new THREE.Vector2(0.245, 1.32),
      new THREE.Vector2(0.185, 1.36),
      new THREE.Vector2(0.185, 1.44),
    ];
    const dropperGeo = new THREE.LatheGeometry(bodyPts, latheSegs);
    const dropperBody = new THREE.Mesh(dropperGeo, bodyMaterial);
    dropperBody.position.y = 0.01;
    group.add(dropperBody);

    // 2. Wraparound satin front & back labels
    const frontLabelGeo = new THREE.CylinderGeometry(
      0.438,
      0.438,
      0.86,
      labelSegs,
      1,
      true,
      -Math.PI * 0.44,
      Math.PI * 0.88
    );
    const frontLabel = new THREE.Mesh(frontLabelGeo, frontMaterial);
    frontLabel.position.y = 0.58;
    group.add(frontLabel);

    const backLabelGeo = new THREE.CylinderGeometry(
      0.436,
      0.436,
      0.86,
      labelSegs,
      1,
      true,
      Math.PI * 0.56,
      Math.PI * 0.88
    );
    const backLabel = new THREE.Mesh(backLabelGeo, backMaterial);
    backLabel.position.y = 0.58;
    group.add(backLabel);

    // 3. Ribbed screw-on dropper collar
    const collarGeo = new THREE.CylinderGeometry(0.212, 0.218, 0.175, labelSegs);
    const collar = new THREE.Mesh(collarGeo, trimMaterial);
    collar.position.y = 1.495;
    group.add(collar);

    // 4. Stepped upper collar retaining ring
    const ringGeo = new THREE.CylinderGeometry(0.165, 0.208, 0.042, labelSegs);
    const ring = new THREE.Mesh(ringGeo, trimMaterial);
    ring.position.y = 1.602;
    group.add(ring);

    // 5. Tapered rubber squeeze pipette bulb (LatheGeometry with smooth rounded dome)
    const bulbPts = [
      new THREE.Vector2(0.138, 0.0),
      new THREE.Vector2(0.128, 0.07),
      new THREE.Vector2(0.118, 0.18),
      new THREE.Vector2(0.106, 0.28),
      new THREE.Vector2(0.088, 0.345),
      new THREE.Vector2(0.056, 0.382),
      new THREE.Vector2(0.0, 0.396),
    ];
    const bulbGeo = new THREE.LatheGeometry(bulbPts, latheSegs);
    const bulbMesh = new THREE.Mesh(bulbGeo, crimpMaterial);
    bulbMesh.position.y = 1.615;
    group.add(bulbMesh);
  } else if (shape === 'jar') {
    // Wide-mouth cylindrical supplement tub / treat jar / balm tin with ribbed screw lid
    bodyMaterial.roughness = 0.20;
    bodyMaterial.metalness = 0.04;
    if (bodyMaterial instanceof THREE.MeshPhysicalMaterial) {
      bodyMaterial.clearcoat = 0.85;
      bodyMaterial.clearcoatRoughness = 0.10;
    }
    bodyMaterial.envMapIntensity = 1.45;

    frontMaterial.roughness = 0.42;
    frontMaterial.metalness = 0.02;
    if (frontMaterial instanceof THREE.MeshPhysicalMaterial) {
      frontMaterial.clearcoat = 0.16;
      frontMaterial.clearcoatRoughness = 0.46;
    }

    backMaterial.roughness = 0.44;
    backMaterial.metalness = 0.02;
    if (backMaterial instanceof THREE.MeshPhysicalMaterial) {
      backMaterial.clearcoat = 0.14;
      backMaterial.clearcoatRoughness = 0.50;
    }

    crimpMaterial.normalMap = micro.ribbedCapNormalMap;
    crimpMaterial.normalScale = new THREE.Vector2(1.25, 1.25);
    crimpMaterial.roughness = 0.26;
    crimpMaterial.metalness = 0.10;
    if (crimpMaterial instanceof THREE.MeshPhysicalMaterial) {
      crimpMaterial.clearcoat = 0.68;
      crimpMaterial.clearcoatRoughness = 0.20;
    }

    const latheSegs = isSoftwareGl ? 24 : 40;
    const labelSegs = isSoftwareGl ? 24 : 36;

    // 1. Sturdy cylindrical jar body with rounded bottom heel & shoulder recess
    const jarPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.56, 0.02),
      new THREE.Vector2(0.64, 0.0),
      new THREE.Vector2(0.675, 0.05),
      new THREE.Vector2(0.682, 0.14),
      new THREE.Vector2(0.682, 1.12),
      new THREE.Vector2(0.665, 1.19),
      new THREE.Vector2(0.615, 1.24),
      new THREE.Vector2(0.615, 1.29),
    ];
    const jarGeo = new THREE.LatheGeometry(jarPts, latheSegs);
    const jarBody = new THREE.Mesh(jarGeo, bodyMaterial);
    jarBody.position.y = 0.01;
    group.add(jarBody);

    // 2. Wraparound satin front & back labels
    const frontLabelGeo = new THREE.CylinderGeometry(
      0.688,
      0.688,
      0.92,
      labelSegs,
      1,
      true,
      -Math.PI * 0.45,
      Math.PI * 0.90
    );
    const frontLabel = new THREE.Mesh(frontLabelGeo, frontMaterial);
    frontLabel.position.y = 0.64;
    group.add(frontLabel);

    const backLabelGeo = new THREE.CylinderGeometry(
      0.686,
      0.686,
      0.92,
      labelSegs,
      1,
      true,
      Math.PI * 0.55,
      Math.PI * 0.90
    );
    const backLabel = new THREE.Mesh(backLabelGeo, backMaterial);
    backLabel.position.y = 0.64;
    group.add(backLabel);

    // 3. Metallic tamper-evident neck band
    const bandGeo = new THREE.CylinderGeometry(0.655, 0.662, 0.055, labelSegs);
    const band = new THREE.Mesh(bandGeo, trimMaterial);
    band.position.y = 1.26;
    group.add(band);

    // 4. Wide ribbed screw-on lid
    const lidGeo = new THREE.CylinderGeometry(0.692, 0.70, 0.22, labelSegs, 1, false);
    const lid = new THREE.Mesh(lidGeo, crimpMaterial);
    lid.position.y = 1.39;
    group.add(lid);

    // 5. Beveled top lid rim crown
    const lidCrownGeo = new THREE.CylinderGeometry(0.645, 0.692, 0.038, labelSegs);
    const lidCrown = new THREE.Mesh(lidCrownGeo, trimMaterial);
    lidCrown.position.y = 1.515;
    group.add(lidCrown);
  } else {
    // 'box': Smoothly chamfered commercial retail carton with coated paperboard grain
    if (!isSoftwareGl) {
      frontMaterial.normalMap = micro.paperboardNormalMap;
      frontMaterial.normalScale = new THREE.Vector2(0.14, 0.14);
      frontMaterial.roughnessMap = micro.paperboardRoughnessMap;
      if (frontMaterial instanceof THREE.MeshPhysicalMaterial) {
        frontMaterial.clearcoat = 0.28;
        frontMaterial.clearcoatRoughness = 0.34;
      }

      backMaterial.normalMap = micro.paperboardNormalMap;
      backMaterial.normalScale = new THREE.Vector2(0.14, 0.14);
      backMaterial.roughnessMap = micro.paperboardRoughnessMap;
      if (backMaterial instanceof THREE.MeshPhysicalMaterial) {
        backMaterial.clearcoat = 0.22;
      }

      bodyMaterial.normalMap = micro.paperboardNormalMap;
      bodyMaterial.normalScale = new THREE.Vector2(0.16, 0.16);
      bodyMaterial.roughnessMap = micro.paperboardRoughnessMap;
      if (bodyMaterial instanceof THREE.MeshPhysicalMaterial) {
        bodyMaterial.clearcoat = 0.24;
      }
    }

    // 1. Subdivided carton with gently chamfered edges so every corner catches studio rim highlights
    const bodyW = 1.20;
    const bodyH = 1.54;
    const bodyD = 0.50;
    const boxGeo = new THREE.BoxGeometry(
      bodyW,
      bodyH,
      bodyD,
      isSoftwareGl ? 8 : 14,
      isSoftwareGl ? 10 : 16,
      isSoftwareGl ? 5 : 8
    );
    const pos = boxGeo.attributes.position;
    const bevel = 0.026;
    const hx = bodyW * 0.5;
    const hy = bodyH * 0.5;
    const hz = bodyD * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const cx = Math.max(-hx + bevel, Math.min(hx - bevel, x));
      const cy = Math.max(-hy + bevel, Math.min(hy - bevel, y));
      const cz = Math.max(-hz + bevel, Math.min(hz - bevel, z));
      const dx = x - cx;
      const dy = y - cy;
      const dz = z - cz;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > bevel) {
        const s = bevel / dist;
        pos.setXYZ(i, cx + dx * s, cy + dy * s, cz + dz * s);
      }
    }
    boxGeo.computeVertexNormals();

    const boxMesh = new THREE.Mesh(boxGeo, [
      bodyMaterial,
      bodyMaterial,
      bodyMaterial,
      bodyMaterial,
      frontMaterial,
      backMaterial,
    ]);
    boxMesh.position.y = bodyH * 0.5 + 0.02;
    group.add(boxMesh);

    // 2. Recessed top tuck-flap lid crease line
    const creaseMat = new THREE.MeshStandardMaterial({
      color: 0x0c0c10,
      roughness: 0.85,
      metalness: 0.05,
    });
    const creaseGeo = new THREE.BoxGeometry(bodyW * 0.96, 0.012, bodyD * 0.985);
    const creaseMesh = new THREE.Mesh(creaseGeo, creaseMat);
    creaseMesh.position.y = bodyH - 0.045;
    group.add(creaseMesh);

    // 3. Subtle semi-circular thumb-notch cutout on top front flap edge
    const thumbGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.014, 20, 1, false, 0, Math.PI);
    const thumbMesh = new THREE.Mesh(thumbGeo, creaseMat);
    thumbMesh.rotation.x = Math.PI / 2;
    thumbMesh.position.set(0, bodyH - 0.045, bodyD * 0.494);
    group.add(thumbMesh);

    // 4. Crisp top flap bevel cap & grounded bottom tuck seam
    const lidCapGeo = new THREE.BoxGeometry(bodyW * 0.965, 0.024, bodyD * 0.95);
    const lidCap = new THREE.Mesh(lidCapGeo, bodyMaterial);
    lidCap.position.y = bodyH + 0.022;
    group.add(lidCap);

    const footSeamGeo = new THREE.BoxGeometry(bodyW * 0.96, 0.018, bodyD * 0.94);
    const footSeam = new THREE.Mesh(footSeamGeo, bodyMaterial);
    footSeam.position.y = 0.014;
    group.add(footSeam);
  }

  // Center vertically inside studio camera view with generous headroom above crimps/caps
  const baseY = shape === 'dropper' ? -0.96 : shape === 'jar' ? -0.76 : -0.88;
  group.position.y = baseY;

  return { group, frontMaterial, backMaterial, bodyMaterial, crimpMaterial, trimMaterial, baseY };
}

class Product3DMockupEngine {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private shadowMesh: THREE.Mesh | null = null;
  private rigs: Partial<Record<MockupShape, PackModelRig>> = {};
  private textureCache = new Map<string, MockupTexturePack>();
  private loadingUrls = new Set<string>();
  private targets = new Map<string, MockupRenderTarget>();
  private isSoftwareGl = false;
  private webglFailed = false;
  private frameId = 0;
  private startTimeMs = 0;
  private running = false;
  private maxAnisotropy = 4;
  private softwareBatchCursor = 0;

  public isAvailable(): boolean {
    return !this.webglFailed;
  }

  private ensureInitialized(): boolean {
    if (this.webglFailed) return false;
    if (this.renderer && this.scene && this.camera) return true;

    try {
      this.isSoftwareGl = detectSoftwareWebGL();
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(400, 400, false);
      renderer.setClearColor(0x000000, 0);

      this.maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

      const scene = new THREE.Scene();

      // Commercial photography softbox light-tent PMREM reflections
      scene.environment = createStudioSoftboxEnvironment(renderer);

      // Three-point commercial product studio lighting (warm key + cool fill + crisp rim)
      const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.35);
      keyLight.position.set(2.9, 3.8, 3.6);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xdbe8ff, 0.85);
      fillLight.position.set(-3.4, 1.6, 2.6);
      scene.add(fillLight);

      const hemiLight = new THREE.HemisphereLight(0xeef3ff, 0x5c4c38, 0.92);
      scene.add(hemiLight);

      const rimLight = new THREE.DirectionalLight(0xf6dda0, 1.35);
      rimLight.position.set(-2.4, 2.5, -3.4);
      scene.add(rimLight);

      // Dual-layer studio contact shadow grounded beneath package
      const shadowGeo = new THREE.CircleGeometry(1.02, 36);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      });
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = -0.895;
      scene.add(shadowMesh);
      this.shadowMesh = shadowMesh;

      const camera = new THREE.PerspectiveCamera(29, 1, 0.1, 30);
      camera.position.set(0, 0.18, 4.46);
      camera.lookAt(0, 0.04, 0);

      // Shared procedural micro-detail maps & 6 sculpted packaging rigs
      const microTextures = getPackagingMicroTextures();
      const shapes: MockupShape[] = ['bag', 'pouch', 'bottle', 'dropper', 'jar', 'box'];
      for (const s of shapes) {
        const rig = buildCompositePackagingRig(s, microTextures, this.isSoftwareGl);
        rig.group.visible = false;
        scene.add(rig.group);
        this.rigs[s] = rig;
      }

      if (!this.isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      this.renderer = renderer;
      this.scene = scene;
      this.camera = camera;
      this.startTimeMs = performance.now();
      return true;
    } catch {
      this.webglFailed = true;
      return false;
    }
  }

  private getTargetCacheKey(target: Pick<MockupRenderTarget, 'imageSrc' | 'backImageSrc' | 'brand' | 'unit' | 'shape' | 'subCategory'>): string {
    return `${target.imageSrc}::${target.backImageSrc || ''}::${target.brand}::${target.unit}::${target.shape}::${target.subCategory || ''}`;
  }

  private ensureTextureLoaded(target: MockupRenderTarget) {
    const { imageSrc, backImageSrc, brand, unit, name, subCategory } = target;
    if (!imageSrc) return;
    const cacheKey = this.getTargetCacheKey(target);
    if (this.textureCache.has(cacheKey) || this.loadingUrls.has(cacheKey)) return;

    this.loadingUrls.add(cacheKey);
    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      this.loadingUrls.delete(cacheKey);
      try {
        const {
          frontMap,
          edgeRgb,
          accentRgb,
          capRgb,
          aspect,
          detectedShape,
          detectedFromPhoto,
          scaleX,
          scaleY,
          scaleZ,
        } = createFrontArtworkTexture(
          img,
          { name, unit, subCategory },
          this.maxAnisotropy
        );
        const generatedBackMap = createBackPanelTexture(
          edgeRgb,
          accentRgb,
          brand,
          unit,
          this.maxAnisotropy
        );

        // True wrapper outer edge tone for gussets & carton sides (dark bags stay rich obsidian!)
        const sideColor = new THREE.Color(
          (edgeRgb.r / 255) * 0.88,
          (edgeRgb.g / 255) * 0.88,
          (edgeRgb.b / 255) * 0.88
        );
        // Slightly lifted metallic satin crimp color harmonized to the outer edge
        const crimpColor = sideColor.clone().offsetHSL(0, -0.04, 0.08);
        // Refined accent metallic tone for collars/caps/trim
        const accentColor = new THREE.Color(
          accentRgb.r / 255,
          accentRgb.g / 255,
          accentRgb.b / 255
        ).lerp(new THREE.Color(0xdcc796), 0.42);
        const capColor = capRgb
          ? new THREE.Color(capRgb.r / 255, capRgb.g / 255, capRgb.b / 255)
          : null;

        const pack: MockupTexturePack = {
          frontMap,
          backMap: generatedBackMap,
          sideColor,
          crimpColor,
          accentColor,
          capColor,
          aspect,
          detectedShape,
          detectedFromPhoto,
          scaleX,
          scaleY,
          scaleZ,
          hasCustomBack: false,
        };
        this.textureCache.set(cacheKey, pack);

        // If admin uploaded a dedicated back image, load and wrap it cleanly onto the 3D back face
        if (backImageSrc && backImageSrc !== imageSrc) {
          const backImg = new Image();
          if (!backImageSrc.startsWith('data:') && !backImageSrc.startsWith('blob:')) {
            backImg.crossOrigin = 'anonymous';
          }
          backImg.referrerPolicy = 'no-referrer';
          backImg.onload = () => {
            try {
              const uploadedBackMap = createUploadedBackTexture(
                backImg,
                edgeRgb,
                detectedShape,
                this.maxAnisotropy
              );
              const existingPack = this.textureCache.get(cacheKey);
              if (existingPack) {
                const oldBack = existingPack.backMap;
                existingPack.backMap = uploadedBackMap;
                existingPack.hasCustomBack = true;
                if (oldBack && oldBack !== uploadedBackMap) {
                  oldBack.dispose();
                }
              } else {
                uploadedBackMap.dispose();
              }
            } catch {
              // Keep generated fallback back texture
            }
          };
          backImg.src = backImageSrc;
        }
      } catch {
        // Ignore decode issues gracefully
      }
    };
    img.onerror = () => {
      this.loadingUrls.delete(cacheKey);
    };
    img.src = imageSrc;
  }

  public register(target: MockupRenderTarget) {
    if (!this.ensureInitialized()) return;
    this.targets.set(target.id, target);
    if (!this.running) {
      this.startLoop();
    }
  }

  public update(id: string, patch: Partial<MockupRenderTarget>) {
    const existing = this.targets.get(id);
    if (!existing) return;
    Object.assign(existing, patch);
    if (
      patch.imageSrc !== undefined ||
      patch.backImageSrc !== undefined ||
      patch.brand !== undefined ||
      patch.unit !== undefined ||
      patch.shape !== undefined ||
      patch.subCategory !== undefined
    ) {
      this.ensureTextureLoaded(existing);
    }
  }

  public unregister(id: string) {
    this.targets.delete(id);
    if (this.targets.size === 0 && this.running) {
      this.stopLoop();
    }
  }

  private startLoop() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      const renderedCount = this.renderAllVisible();
      if (this.isSoftwareGl) {
        if (renderedCount > 0) {
          this.afterDraw(tick);
        } else {
          this.frameId = window.setTimeout(tick, 60);
        }
      } else {
        this.frameId = window.requestAnimationFrame(tick);
      }
    };
    this.frameId = window.requestAnimationFrame(tick);
  }

  private stopLoop() {
    this.running = false;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.frameId = 0;
  }

  private afterDraw(cb: () => void) {
    const renderer = this.renderer;
    if (!renderer) {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      let polls = 0;
      const poll = () => {
        if (!this.running) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && polls < 24) {
          polls += 1;
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 125);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = window.setTimeout(cb, 135);
    }
  }

  private renderAllVisible(): number {
    const renderer = this.renderer;
    const scene = this.scene;
    const camera = this.camera;
    if (!renderer || !scene || !camera || this.targets.size === 0) return 0;

    const elapsedSec = (performance.now() - this.startTimeMs) / 1000;
    const glCanvas = renderer.domElement;

    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;

    // Collect currently visible on-screen targets first
    const visibleTargets: Array<{ target: MockupRenderTarget; rect: DOMRect }> = [];
    for (const target of this.targets.values()) {
      const destCanvas = target.canvas;
      if (!destCanvas || !destCanvas.isConnected) continue;

      const rect = destCanvas.getBoundingClientRect();
      if (rect.width < 16 || rect.height < 16) continue;

      if (
        rect.bottom < -140 ||
        rect.top > vh + 140 ||
        rect.right < -140 ||
        rect.left > vw + 140
      ) {
        continue;
      }

      const cacheKey = this.getTargetCacheKey(target);
      if (!this.textureCache.has(cacheKey)) {
        this.ensureTextureLoaded(target);
        continue;
      }

      visibleTargets.push({ target, rect });
    }

    if (visibleTargets.length === 0) return 0;

    // On software WebGL (CPU SwiftShader), prioritize any never-rendered cards first,
    // then update up to 6 visible cards round-robin per tick so dense 5-column grids stay responsive.
    let renderList = visibleTargets;
    if (this.isSoftwareGl && visibleTargets.length > 6) {
      const unrendered = visibleTargets.filter(
        ({ target }) => !target.canvas.dataset.renderedOnce
      );
      if (unrendered.length > 0) {
        renderList = unrendered.slice(0, 6);
      } else {
        const batch: typeof visibleTargets = [];
        const start = this.softwareBatchCursor % visibleTargets.length;
        for (let i = 0; i < 6; i++) {
          batch.push(visibleTargets[(start + i) % visibleTargets.length]);
        }
        this.softwareBatchCursor = (start + 6) % visibleTargets.length;
        renderList = batch;
      }
    }

    let renderedCount = 0;

    for (const { target, rect } of renderList) {
      const destCanvas = target.canvas;
      const cacheKey = this.getTargetCacheKey(target);
      const texPack = this.textureCache.get(cacheKey);
      if (!texPack) continue;

      // Crisp buffer resolution: full high-res on hardware GPU, lean on CPU software WebGL
      const isLargeStage = rect.width > 360 || rect.height > 360;
      const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.85);
      const maxDim = this.isSoftwareGl
        ? isLargeStage
          ? 420
          : 200
        : isLargeStage
          ? 840
          : 480;
      const targetW = Math.min(maxDim, Math.max(96, Math.round(rect.width * dpr)));
      const targetH = Math.min(maxDim, Math.max(96, Math.round(rect.height * dpr)));

      if (destCanvas.width !== targetW || destCanvas.height !== targetH) {
        destCanvas.width = targetW;
        destCanvas.height = targetH;
      }

      if (glCanvas.width !== targetW || glCanvas.height !== targetH) {
        renderer.setPixelRatio(1);
        renderer.setSize(targetW, targetH, false);
        camera.aspect = targetW / targetH;
        camera.updateProjectionMatrix();
      }

      const resolvedShape = texPack.detectedShape || target.shape;

      // Show only the matching auto-detected 3D packaging rig
      for (const [shapeKey, rig] of Object.entries(this.rigs)) {
        if (rig) rig.group.visible = shapeKey === resolvedShape;
      }

      const activeRig = this.rigs[resolvedShape];
      if (!activeRig) continue;

      activeRig.frontMaterial.map = texPack.frontMap;
      activeRig.frontMaterial.needsUpdate = false;
      activeRig.backMaterial.map = texPack.backMap;
      activeRig.backMaterial.needsUpdate = false;
      activeRig.bodyMaterial.color.copy(texPack.sideColor);
      if (
        (resolvedShape === 'bottle' || resolvedShape === 'dropper' || resolvedShape === 'jar') &&
        texPack.capColor
      ) {
        activeRig.crimpMaterial.color.copy(texPack.capColor);
      } else {
        activeRig.crimpMaterial.color.copy(texPack.crimpColor);
      }
      activeRig.trimMaterial.color.copy(texPack.accentColor);

      // Apply photo-detected proportional size scaling
      activeRig.group.scale.set(texPack.scaleX, texPack.scaleY, texPack.scaleZ);

      // Compute smooth auto-orbit angle (or gentle front-facing pause on hover)
      let yaw: number;
      let pitch: number;
      if (target.manualYawRad !== null) {
        yaw = target.manualYawRad;
        pitch = target.manualPitchRad;
      } else if (target.paused) {
        // When hovered to inspect closely, gently present the front artwork at a sleek 3/4 angle
        yaw = Math.sin(elapsedSec * 0.6) * 0.16;
        pitch = 0.04;
      } else {
        yaw = computeOrbitAngle(elapsedSec, target.phaseRad, target.orbitSpeed);
        pitch = Math.sin(elapsedSec * 1.1 + target.phaseRad) * 0.045;
      }

      // Subtle floating levitation synced to orbit
      const bobY = Math.sin(elapsedSec * 1.8 + target.phaseRad) * 0.022;
      activeRig.group.rotation.set(pitch, yaw, 0);
      activeRig.group.position.y = activeRig.baseY * texPack.scaleY + bobY;

      if (this.shadowMesh) {
        const shadowScale = (1 - bobY * 1.3) * Math.min(1.18, Math.max(0.75, texPack.scaleX));
        this.shadowMesh.scale.set(shadowScale, shadowScale, 1);
      }

      renderer.render(scene, camera);
      renderedCount += 1;

      const ctx2d = destCanvas.getContext('2d');
      if (ctx2d) {
        ctx2d.clearRect(0, 0, targetW, targetH);
        ctx2d.drawImage(glCanvas, 0, 0, targetW, targetH);
      }

      const deg = Math.round((((yaw * 180) / Math.PI) % 360 + 360) % 360);
      destCanvas.dataset.orbitDeg = String(deg);
      destCanvas.dataset.shape = resolvedShape;
      destCanvas.dataset.hasCustomBack = texPack.hasCustomBack ? '1' : '0';
      destCanvas.dataset.renderedOnce = '1';
      target.onFrameRendered?.(deg);
      if (destCanvas.dataset.notifiedShape !== `${resolvedShape}:${texPack.detectedFromPhoto}`) {
        destCanvas.dataset.notifiedShape = `${resolvedShape}:${texPack.detectedFromPhoto}`;
        target.onShapeDetected?.({
          shape: resolvedShape,
          detectedFromPhoto: texPack.detectedFromPhoto,
          aspect: texPack.aspect,
        });
      }
    }

    return renderedCount;
  }
}

let singletonEngine: Product3DMockupEngine | null = null;

export function getProduct3DMockupEngine(): Product3DMockupEngine {
  if (!singletonEngine) {
    singletonEngine = new Product3DMockupEngine();
  }
  return singletonEngine;
}

export { hashStringToPhase };
