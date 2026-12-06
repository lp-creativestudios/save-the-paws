import type { SubCategory } from '../data/storeData';

export type MockupShape = 'bag' | 'pouch' | 'bottle' | 'dropper' | 'jar' | 'box';

export const MOCKUP_SHAPE_LABELS: Record<MockupShape, string> = {
  bag: 'Stand-Up Bag',
  pouch: 'Retort Pouch',
  bottle: 'Bottle',
  dropper: 'Dropper Bottle',
  jar: 'Jar / Tub',
  box: 'Retail Box',
};

export interface MockupShapeInput {
  name?: string;
  unit?: string;
  subCategory?: SubCategory | string;
}

const DROPPER_PATTERN =
  /\b(dropper|drops|ear\s*drops|eye\s*drops|pipette|serum|tincture|elixir|spot[\s-]*on|oil\s*drops|vitamin\s*drops|oral\s*drops)\b/i;
const BOTTLE_PATTERN =
  /\b(shampoo|conditioner|bottle|ml|pump|foam|syrup|liquid|tonic|spray|wash|cleanser|lotion|mist|solution)\b/i;
const JAR_PATTERN =
  /\b(jar|tub|tin|can|canister|bucket|balm|butter|cream|ointment|powder|paste)\b/i;
const POUCH_PATTERN = /\b(pouch|pouches|gravy|jelly|wet|creamy|tubes|sachet|loaf)\b/i;
const BOX_PATTERN =
  /\b(bones|soap|bar|dentastix|wand|toy|teaser|biscuit|cookies|box|carton|chew|sticks|tablet|chews)\b/i;

export function inferMockupShape(input: MockupShapeInput): MockupShape {
  const combined = `${input.name ?? ''} ${input.unit ?? ''}`;
  const sub = input.subCategory ?? '';

  if (DROPPER_PATTERN.test(combined)) {
    return 'dropper';
  }
  if (BOTTLE_PATTERN.test(combined)) {
    return 'bottle';
  }
  if (JAR_PATTERN.test(combined)) {
    return 'jar';
  }
  if (sub === 'Wet Food' || POUCH_PATTERN.test(combined)) {
    return 'pouch';
  }
  if (sub === 'Dry Food') {
    return 'bag';
  }
  if (sub === 'Grooming & Hygiene') {
    return /\b(soap|bar)\b/i.test(combined) ? 'box' : 'bottle';
  }
  if (sub === 'Health & Supplements') {
    return /\b(ml|syrup|tonic|liquid)\b/i.test(combined) ? 'bottle' : 'jar';
  }
  if (sub === 'Treats & Chews' || sub === 'Toys & Accessories' || BOX_PATTERN.test(combined)) {
    return 'box';
  }
  return 'bag';
}

export interface ContentBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Finds the tight bounding box of non-background pixels inside an RGBA pixel buffer
 * so uploaded product photos with white/ivory studio margins map cleanly onto 3D packaging.
 */
export function computeOpaqueContentBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  whiteThreshold = 242,
  alphaThreshold = 24
): ContentBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const a = rgba[idx + 3];

      const isBackground =
        a < alphaThreshold ||
        (r >= whiteThreshold && g >= whiteThreshold && b >= whiteThreshold);

      if (!isBackground) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width, height };
  }

  const padX = Math.max(2, Math.round((maxX - minX + 1) * 0.02));
  const padY = Math.max(2, Math.round((maxY - minY + 1) * 0.02));
  const cx = Math.max(0, minX - padX);
  const cy = Math.max(0, minY - padY);
  const cw = Math.min(width - cx, maxX - minX + 1 + padX * 2);
  const ch = Math.min(height - cy, maxY - minY + 1 + padY * 2);

  return { x: cx, y: cy, width: Math.max(1, cw), height: Math.max(1, ch) };
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface PhotoSilhouetteAnalysis {
  shape: MockupShape;
  detectedFromPhoto: boolean;
  /** Cropped width / height aspect ratio of the foreground object */
  aspect: number;
  /** Fraction [0..1] of top-left and top-right corners occupied by foreground */
  topCornerFill: number;
  /** Ratio of narrowest upper neck width to main body width */
  neckToBodyRatio: number;
  /** Ratio of top tip width (0..12% height) to main body width */
  topToBodyRatio: number;
  /** Normalized vertical start [0..0.55] of the cylindrical body/label zone */
  bodyStartFrac: number;
  /** Normalized vertical end [0.75..1] of the body/label zone */
  bodyEndFrac: number;
  /** Adaptive 3D rig scale multipliers matching the real proportions in the photo */
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  /** Sampled top cap/pipette color if detected */
  capRgb: RgbColor | null;
}

const REFERENCE_ASPECT_BY_SHAPE: Record<MockupShape, number> = {
  bag: 0.74,
  pouch: 0.72,
  bottle: 0.54,
  dropper: 0.42,
  jar: 0.84,
  box: 0.78,
};

/**
 * Computes realistic clamped 3D scale factors from the measured aspect ratio of an uploaded photo
 * so slender bottles, squat jars, tall bags, and wide cartons reflect their actual proportions.
 */
export function computeAdaptiveRigScale(
  shape: MockupShape,
  measuredAspect: number
): { scaleX: number; scaleY: number; scaleZ: number } {
  const safeAspect = Number.isFinite(measuredAspect)
    ? Math.max(0.28, Math.min(1.45, measuredAspect))
    : REFERENCE_ASPECT_BY_SHAPE[shape];
  const ref = REFERENCE_ASPECT_BY_SHAPE[shape];
  const ratio = safeAspect / ref;

  // Cylindrical vessels scale X and Z symmetrically so circles stay circular
  if (shape === 'bottle' || shape === 'dropper' || shape === 'jar') {
    const radial = Math.max(0.76, Math.min(1.22, Math.pow(ratio, 0.58)));
    const height = Math.max(0.86, Math.min(1.12, Math.pow(1 / ratio, 0.24)));
    return { scaleX: radial, scaleY: height, scaleZ: radial };
  }

  // Flexible bags, pouches, and boxes scale width & subtly harmonize height and depth
  const scaleX = Math.max(0.78, Math.min(1.24, Math.pow(ratio, 0.62)));
  const scaleY = Math.max(0.88, Math.min(1.08, Math.pow(1 / ratio, 0.22)));
  const scaleZ = Math.max(0.84, Math.min(1.16, 0.92 + (scaleX - 1) * 0.35 + 0.08));
  return { scaleX, scaleY, scaleZ };
}

/**
 * Automatically detects the physical packaging shape (dropper, bottle, jar, pouch, stand-up bag,
 * or retail box) and proportional dimensions directly from an uploaded product photo's silhouette,
 * combining contour geometry with product metadata fallbacks when a photo has no studio cutout.
 */
export function analyzePhotoPackagingShape(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bounds: ContentBounds,
  fallbackInput?: MockupShapeInput,
  whiteThreshold = 240,
  alphaThreshold = 28
): PhotoSilhouetteAnalysis {
  const fallbackShape = inferMockupShape(fallbackInput ?? {});
  const aspect = bounds.width / Math.max(1, bounds.height);

  const isForegroundPixel = (x: number, y: number): boolean => {
    const idx = (y * width + x) * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const a = rgba[idx + 3];
    if (a < alphaThreshold) return false;
    return !(r >= whiteThreshold && g >= whiteThreshold && b >= whiteThreshold);
  };

  // Sample 32 horizontal contour bands across the tight object bounds
  const BANDS = 32;
  const bandWidths = new Float32Array(BANDS);
  const bandFills = new Float32Array(BANDS);

  for (let b = 0; b < BANDS; b++) {
    const y0 = bounds.y + Math.floor((b / BANDS) * bounds.height);
    const y1 = Math.min(
      bounds.y + bounds.height - 1,
      bounds.y + Math.floor(((b + 1) / BANDS) * bounds.height)
    );
    let minX = bounds.x + bounds.width;
    let maxX = bounds.x - 1;
    let fgCount = 0;
    let totalCount = 0;

    for (let y = y0; y <= y1; y++) {
      for (let x = bounds.x; x < bounds.x + bounds.width; x++) {
        totalCount += 1;
        if (isForegroundPixel(x, y)) {
          fgCount += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }

    bandWidths[b] = maxX >= minX ? (maxX - minX + 1) / Math.max(1, bounds.width) : 0;
    bandFills[b] = totalCount > 0 ? fgCount / totalCount : 0;
  }

  // Measure foreground density in the top-left and top-right corners (bottles & droppers are empty here)
  const cornerH = Math.max(2, Math.round(bounds.height * 0.16));
  const cornerW = Math.max(2, Math.round(bounds.width * 0.24));
  let cornerFg = 0;
  let cornerTotal = 0;
  for (let y = bounds.y; y < Math.min(height, bounds.y + cornerH); y++) {
    for (let dx = 0; dx < cornerW; dx++) {
      const lx = bounds.x + dx;
      const rx = bounds.x + bounds.width - 1 - dx;
      if (lx < width) {
        cornerTotal += 1;
        if (isForegroundPixel(lx, y)) cornerFg += 1;
      }
      if (rx >= 0 && rx < width) {
        cornerTotal += 1;
        if (isForegroundPixel(rx, y)) cornerFg += 1;
      }
    }
  }
  const topCornerFill = cornerTotal > 0 ? cornerFg / cornerTotal : 1;

  const avgRange = (start: number, end: number): number => {
    let sum = 0;
    let count = 0;
    for (let i = start; i <= end; i++) {
      if (i >= 0 && i < BANDS) {
        sum += bandWidths[i];
        count += 1;
      }
    }
    return count > 0 ? sum / count : 1;
  };

  const topTipWidth = avgRange(0, 3); // top 0–12%
  const collarZoneWidth = avgRange(5, 8); // 15–28%
  const shoulderZoneWidth = avgRange(8, 12); // 25–40%
  const bodyWidth = Math.max(0.08, avgRange(14, 26)); // 44–84%
  const baseWidth = avgRange(28, 30); // 88–96%

  // Find the narrowest upper-zone neck width (bands 1..10, i.e., 3%–34% height)
  let neckWidth = 1;
  let neckBand = 2;
  for (let b = 1; b <= 10; b++) {
    if (bandWidths[b] > 0.04 && bandWidths[b] < neckWidth) {
      neckWidth = bandWidths[b];
      neckBand = b;
    }
  }

  const topToBodyRatio = topTipWidth / bodyWidth;
  const neckToBodyRatio = neckWidth / bodyWidth;

  // Edge straightness across the middle 20%–84% of the object (boxes have near-zero variance)
  let meanMid = 0;
  for (let b = 6; b <= 26; b++) meanMid += bandWidths[b];
  meanMid /= 21;
  let varianceMid = 0;
  for (let b = 6; b <= 26; b++) {
    const diff = bandWidths[b] - meanMid;
    varianceMid += diff * diff;
  }
  const edgeStraightness = Math.sqrt(varianceMid / 21);

  // Lower-body wall straightness (bands 12..28, i.e., 38%–90% height):
  // Cylindrical jars/bottles have uniform straight lower walls, whereas curved bags swell and tuck.
  let meanLower = 0;
  for (let b = 12; b <= 28; b++) meanLower += bandWidths[b];
  meanLower /= 17;
  let varianceLower = 0;
  for (let b = 12; b <= 28; b++) {
    const diff = bandWidths[b] - meanLower;
    varianceLower += diff * diff;
  }
  const lowerStraightness = Math.sqrt(varianceLower / 17);

  // Measure sharpest lid-to-shoulder width jump in upper zone (bands 2..13)
  let maxShoulderStep = 0;
  for (let b = 2; b <= 11; b++) {
    const stepJump = bandWidths[b + 2] - bandWidths[b];
    if (stepJump > maxShoulderStep) maxShoulderStep = stepJump;
  }

  // Detect whether the image has a clean studio cutout vs a full-bleed lifestyle photo
  const fillsFrame =
    bounds.width >= width * 0.94 && bounds.height >= height * 0.94 && topCornerFill > 0.93;
  const hasCleanCutout = !fillsFrame;

  // Detect where the main cylindrical body begins (first band after neck reaching >= 82% of bodyWidth)
  let bodyStartBand = 0;
  for (let b = Math.max(2, neckBand); b < 20; b++) {
    if (bandWidths[b] >= bodyWidth * 0.84) {
      bodyStartBand = b;
      break;
    }
  }
  const bodyStartFrac = Math.min(0.48, Math.max(0, bodyStartBand / BANDS));
  const bodyEndFrac = 0.96;

  // Sample average cap / pipette bulb RGB from top 18% of foreground
  let capR = 0;
  let capG = 0;
  let capB = 0;
  let capCount = 0;
  const capEndY = Math.min(height, bounds.y + Math.max(3, Math.round(bounds.height * 0.18)));
  for (let y = bounds.y; y < capEndY; y += 2) {
    for (let x = bounds.x; x < bounds.x + bounds.width; x += 2) {
      if (!isForegroundPixel(x, y)) continue;
      const idx = (y * width + x) * 4;
      capR += rgba[idx];
      capG += rgba[idx + 1];
      capB += rgba[idx + 2];
      capCount += 1;
    }
  }
  const capRgb: RgbColor | null =
    capCount >= 6
      ? {
          r: Math.round(capR / capCount),
          g: Math.round(capG / capCount),
          b: Math.round(capB / capCount),
        }
      : null;

  let shape: MockupShape = fallbackShape;
  let detectedFromPhoto = false;

  if (hasCleanCutout) {
    const hasNarrowPipetteTip =
      topCornerFill < 0.28 &&
      topToBodyRatio < 0.36 &&
      neckToBodyRatio < 0.54 &&
      aspect < 0.62;

    const hasBulbOverCollar =
      topCornerFill < 0.32 &&
      topToBodyRatio < 0.44 &&
      collarZoneWidth > topTipWidth * 1.16 &&
      bodyWidth > collarZoneWidth * 1.28 &&
      aspect < 0.60;

    const hasBottleNeck =
      topCornerFill < 0.42 &&
      neckToBodyRatio < 0.66 &&
      bodyWidth > neckWidth * 1.32 &&
      aspect < 0.78;

    const hasSteppedJarSilhouette =
      aspect >= 0.72 &&
      topCornerFill < 0.62 &&
      lowerStraightness < 0.038 &&
      baseWidth / bodyWidth >= 0.90 &&
      (maxShoulderStep >= 0.09 ||
        (neckToBodyRatio >= 0.58 &&
          neckToBodyRatio <= 0.90 &&
          topToBodyRatio <= 0.90 &&
          shoulderZoneWidth > topTipWidth * 1.10));

    const hasRigidBoxSilhouette =
      topCornerFill >= 0.78 &&
      edgeStraightness < 0.048 &&
      topToBodyRatio >= 0.93 &&
      baseWidth / bodyWidth >= 0.92;

    if (hasNarrowPipetteTip || hasBulbOverCollar) {
      shape = 'dropper';
      detectedFromPhoto = true;
    } else if (hasBottleNeck) {
      shape = fallbackShape === 'dropper' ? 'dropper' : 'bottle';
      detectedFromPhoto = true;
    } else if (hasSteppedJarSilhouette) {
      shape = 'jar';
      detectedFromPhoto = true;
    } else if (hasRigidBoxSilhouette) {
      // Keep bags/pouches as bags/pouches when product metadata says Dry/Wet food; otherwise box
      if (fallbackShape === 'bag' || fallbackShape === 'pouch') {
        shape = fallbackShape;
      } else {
        shape = 'box';
        detectedFromPhoto = true;
      }
    } else if (topCornerFill >= 0.42) {
      // Full-top flexible packaging (stand-up bag or retort pouch)
      if (fallbackShape === 'pouch' || fallbackShape === 'bag' || fallbackShape === 'box') {
        shape = fallbackShape;
      } else if (aspect <= 0.66) {
        shape = 'pouch';
      } else {
        shape = 'bag';
      }
      detectedFromPhoto = true;
    }
  }

  const { scaleX, scaleY, scaleZ } = computeAdaptiveRigScale(shape, aspect);

  return {
    shape,
    detectedFromPhoto,
    aspect,
    topCornerFill,
    neckToBodyRatio,
    topToBodyRatio,
    bodyStartFrac,
    bodyEndFrac,
    scaleX,
    scaleY,
    scaleZ,
    capRgb,
  };
}

/**
 * Extracts normalized [front, back] product image pair (at most 2 images).
 */
export function resolveProductFrontBackImages(
  primaryImage: string,
  images?: string[]
): { frontImage: string; backImage: string | undefined } {
  const cleanPrimary = typeof primaryImage === 'string' ? primaryImage.trim() : '';
  const list = Array.isArray(images)
    ? images.filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
    : [];
  const frontImage = cleanPrimary || list[0] || '';
  const candidateBack =
    list.length > 1
      ? list[1].trim()
      : list.length === 1 && list[0].trim() !== frontImage
        ? list[0].trim()
        : '';
  const backImage = candidateBack && candidateBack !== frontImage ? candidateBack : undefined;
  return { frontImage, backImage };
}

/**
 * Returns whether a product should render as an interactive 3D mockup (defaults to true
 * for backward compatibility unless explicitly disabled by an admin).
 */
export function isProduct3dMockupEnabled(
  product?: { use3dMockup?: boolean } | null
): boolean {
  return product?.use3dMockup !== false;
}

/**
 * Samples the dominant brand color from non-background artwork pixels,
 * preferring richer chroma pixels so packaging gussets/caps harmonize with the uploaded photo.
 */
export function computeDominantRgb(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): RgbColor {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let totalWeight = 0;

  const step = Math.max(1, Math.floor((width * height) / 4096));
  const totalPixels = width * height;

  for (let p = 0; p < totalPixels; p += step) {
    const idx = p * 4;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const a = rgba[idx + 3];

    if (a < 180) continue;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    // Ignore near-white studio backdrops
    if (minC > 235) continue;

    const saturation = maxC === 0 ? 0 : (maxC - minC) / maxC;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    // Stay faithful to the actual dominant packaging area (so black bags stay sleek charcoal, colorful bags stay rich)
    const weight = 0.85 + saturation * 0.65 + (luminance < 0.78 ? 0.2 : 0);

    sumR += r * weight;
    sumG += g * weight;
    sumB += b * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0) {
    return { r: 42, g: 38, b: 34 };
  }

  // Deepen slightly so side gussets & back panels frame the front artwork with rich contrast
  return {
    r: Math.max(22, Math.min(220, Math.round((sumR / totalWeight) * 0.84))),
    g: Math.max(22, Math.min(220, Math.round((sumG / totalWeight) * 0.84))),
    b: Math.max(22, Math.min(220, Math.round((sumB / totalWeight) * 0.84))),
  };
}

/**
 * Samples the actual outer edge band of the cropped packaging artwork (ignoring white/transparent
 * studio borders) so side gussets, folds, and back panels match the real physical wrapper color
 * seamlessly (e.g., matte black bags stay obsidian/charcoal, purple pouches stay royal purple).
 */
export function computeBorderEdgeRgb(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bounds: ContentBounds
): RgbColor {
  const bandX = Math.max(2, Math.round(bounds.width * 0.14));
  const bandY = Math.max(2, Math.round(bounds.height * 0.12));
  const xStart = Math.max(0, bounds.x);
  const yStart = Math.max(0, bounds.y);
  const xEnd = Math.min(width - 1, bounds.x + bounds.width - 1);
  const yEnd = Math.min(height - 1, bounds.y + bounds.height - 1);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let y = yStart; y <= yEnd; y += 2) {
    const isTopOrBottom = y < yStart + bandY || y > yEnd - bandY;
    for (let x = xStart; x <= xEnd; x += 2) {
      const isLeftOrRight = x < xStart + bandX || x > xEnd - bandX;
      if (!isTopOrBottom && !isLeftOrRight) continue;

      const idx = (y * width + x) * 4;
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const a = rgba[idx + 3];

      if (a < 200) continue;
      if (r > 236 && g > 236 && b > 236) continue;

      sumR += r;
      sumG += g;
      sumB += b;
      count += 1;
    }
  }

  if (count < 8) {
    return computeDominantRgb(rgba, width, height);
  }

  return {
    r: Math.max(16, Math.min(225, Math.round(sumR / count))),
    g: Math.max(16, Math.min(225, Math.round(sumG / count))),
    b: Math.max(16, Math.min(225, Math.round(sumB / count))),
  };
}

export function computeOrbitAngle(
  elapsedSeconds: number,
  phaseOffsetRad = 0,
  speedRadPerSec = 0.72
): number {
  const twoPi = Math.PI * 2;
  const raw = phaseOffsetRad + elapsedSeconds * speedRadPerSec;
  return ((raw % twoPi) + twoPi) % twoPi;
}

export function hashStringToPhase(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 360) * (Math.PI / 180);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const denom = edge1 - edge0;
  if (Math.abs(denom) < 1e-6) return x < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - edge0) / denom));
  return t * t * (3 - 2 * t);
}

export interface SculptedVertex {
  x: number;
  y: number;
  z: number;
}

/**
 * Pure organic vertex deformation for a realistic flexible stand-up pet food bag
 * (like commercial TopTail / Royal Canin / Drools gusseted stand-up pouches):
 * - Flat wafer-thin pinched top heat-seal band (ny ∈ [0.85, 1.0])
 * - Subtle raised horizontal press-to-close zipper ridge (ny ≈ 0.815)
 * - Gently tapered upper shoulders flaring smoothly into plump, softly rounded lower hips
 * - Teardrop / pear-shaped kibble-filled depth profile with pillowed front & back faces
 * - Smooth continuous inward V-fold accordion side gussets (watertight, zero detached sticks)
 * - Soft rounded bottom standing corners resting on a flat stable base
 * - Subtle diagonal laminate shoulder tension waves for natural studio specular highlights
 */
export function sculptStandUpBagVertex(
  nx: number,
  ny: number,
  nz: number,
  bodyW: number,
  bodyH: number,
  bodyD: number
): SculptedVertex {
  const ax = Math.abs(nx);
  const az = Math.abs(nz);

  // 1. Silhouette width profile: crisp narrower top header -> gentle shoulders -> plump lower hips -> rounded bottom tuck
  const upperBlend = smoothstep(0.86, 0.22, ny);
  const bellyBulge = Math.exp(-Math.pow((ny + 0.30) / 0.56, 2));
  const bottomTuck = smoothstep(-0.74, -1.0, ny);
  const widthScale = 0.915 + upperBlend * 0.068 + bellyBulge * 0.058 - bottomTuck * 0.072;

  // 2. Side-view teardrop thickness profile: wafer-thin pinched top -> delicate zipper bead -> full lower kibble belly
  const zipBead = 0.036 * Math.exp(-Math.pow((ny - 0.815) / 0.022, 2));
  const fillRamp = smoothstep(0.84, -0.22, ny);
  const lowerWeight = 0.72 + 0.34 * Math.exp(-Math.pow((ny + 0.42) / 0.54, 2));
  const baseRound = 1 - smoothstep(-0.86, -1.0, ny) * 0.16;
  const depthScale = 0.052 + zipBead + fillRamp * lowerWeight * baseRound * 0.94;

  // 3. Soft pillowed horizontal cross-section (eliminates rigid 90-degree box corners)
  const fillAmount = smoothstep(0.84, 0.08, ny);
  const bottomFlatFactor = 1 - smoothstep(-0.78, -1.0, ny) * 0.25;
  const edgeRoundZ = 1 - Math.pow(ax, 2.6) * (0.44 * fillAmount * bottomFlatFactor);
  const centerPillowZ =
    1 + (1 - ax * ax) * Math.exp(-Math.pow((ny + 0.24) / 0.62, 2)) * 0.18 * fillAmount;
  const cornerBevelX = 1 - Math.pow(ax * az, 4) * 0.032 * fillAmount;

  // 4. Watertight continuous inward side-gusset fold (deepest on lower sides, flat at top seal)
  const sideMask = Math.pow(ax, 6);
  const gussetCrease = Math.pow(Math.max(0, 1 - az), 1.45);
  const gussetDepth =
    bodyW * 0.095 * fillAmount * (0.50 + 0.50 * smoothstep(0.32, -0.78, ny));
  const xGussetOffset = Math.sign(nx) * sideMask * gussetCrease * gussetDepth;

  // 5. Delicate organic plastic laminate tension ripples on upper shoulders & lower hips
  const shoulderZone =
    Math.exp(-Math.pow((ny - 0.56) / 0.23, 2)) *
    Math.pow(ax, 1.35) *
    (1 - Math.pow(ax, 6));
  const shoulderWave = Math.sin((ax * 3.6 - ny * 2.1) * Math.PI) * 0.011 * shoulderZone;

  const lowerZone =
    Math.exp(-Math.pow((ny + 0.72) / 0.18, 2)) *
    Math.pow(ax, 1.7) *
    (1 - Math.pow(ax, 6));
  const lowerWave = Math.cos((ax * 4.0 + ny * 2.8) * Math.PI) * 0.007 * lowerZone;
  const zRipple = (shoulderWave + lowerWave) * Math.sign(nz) * (az * az);

  // 6. Gentle continuous bottom corner curve (no sharp corner step)
  const bottomCornerLift =
    bodyH * 0.004 * Math.pow(ax, 3) * smoothstep(-0.84, -1.0, ny);

  const halfW = bodyW * 0.5;
  const halfH = bodyH * 0.5;
  const halfD = bodyD * 0.5;

  const x = nx * halfW * widthScale * cornerBevelX - xGussetOffset;
  const y = ny * halfH + bottomCornerLift;
  const z = nz * halfD * depthScale * edgeRoundZ * centerPillowZ + zRipple;

  return { x, y, z };
}
