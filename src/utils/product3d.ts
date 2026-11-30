import type { SubCategory } from '../data/storeData';

export type MockupShape = 'bag' | 'pouch' | 'bottle' | 'box';

export interface MockupShapeInput {
  name?: string;
  unit?: string;
  subCategory?: SubCategory | string;
}

const BOTTLE_PATTERN = /\b(shampoo|bottle|ml|pump|foam|syrup|liquid|tonic|spray|drops|wash|cleanser)\b/i;
const POUCH_PATTERN = /\b(pouch|pouches|gravy|jelly|wet|creamy|tubes|sachet)\b/i;
const BOX_PATTERN = /\b(jar|bones|soap|bar|dentastix|wand|toy|teaser|biscuit|cookies|box|carton|chew)\b/i;

export function inferMockupShape(input: MockupShapeInput): MockupShape {
  const combined = `${input.name ?? ''} ${input.unit ?? ''}`;
  const sub = input.subCategory ?? '';

  if (BOTTLE_PATTERN.test(combined)) {
    return 'bottle';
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
