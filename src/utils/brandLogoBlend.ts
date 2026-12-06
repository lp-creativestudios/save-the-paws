export type BrandKeyMode = 'flood' | 'global' | 'keep-alpha';

export interface BrandBlendOptions {
  mode: BrandKeyMode;
  /** Distance threshold below which pixels matching the border background become fully transparent */
  tolerance?: number;
  /** Smooth anti-aliased feather range above tolerance */
  feather?: number;
  /** Recolor all opaque pixels to a luminous warm ivory/champagne tone (for solid dark marks like Sheba / Kitty Yums) */
  recolorToLight?: [number, number, number];
  /** Lift low-saturation dark pixels (like black taglines or charcoal lettering) to luminous light while preserving saturated brand colors */
  liftDarkNeutralToLight?: [number, number, number];
  /** Optional saturation/brightness boost for rich marks on dark obsidian backgrounds */
  brightnessBoost?: number;
  /** Remove near-black outer bar behind white wordmark (Purina) so text floats seamlessly on obsidian */
  removeDarkBar?: boolean;
  /** For Whiskas: dissolve the soft magenta-pink/white outer glow outside the gold cat rim */
  dissolveWhiskasGlow?: boolean;
  /** Tightly crop transparent margins so optical sizing is consistent across all logos */
  autoCrop?: boolean;
}

export interface ProcessedLogoBitmap {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function sampleCornerBackground(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): [number, number, number, number] {
  const padX = Math.min(2, Math.max(0, width - 1));
  const padY = Math.min(2, Math.max(0, height - 1));
  const coords: Array<[number, number]> = [
    [padX, padY],
    [width - 1 - padX, padY],
    [padX, height - 1 - padY],
    [width - 1 - padX, height - 1 - padY],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (const [x, y] of coords) {
    const idx = (y * width + x) * 4;
    r += rgba[idx];
    g += rgba[idx + 1];
    b += rgba[idx + 2];
    a += rgba[idx + 3];
  }
  return [
    Math.round(r / coords.length),
    Math.round(g / coords.length),
    Math.round(b / coords.length),
    Math.round(a / coords.length),
  ];
}

function isWarmGoldBorderPixel(r: number, g: number, b: number): boolean {
  // Whiskas cat silhouette rim is warm cream/gold: high R, high G, noticeably lower B
  return r > 185 && g > 155 && r - b > 38 && g - b > 24;
}

function isNearWhiteLetterPixel(r: number, g: number, b: number): boolean {
  return r > 235 && g > 235 && b > 235 && Math.abs(r - g) < 7 && Math.abs(r - b) < 7;
}

/**
 * Pure pixel processor that strips a brand logo's solid rectangle background,
 * harmonizes dark ink for dark obsidian surfaces, and tightly crops transparent margins.
 */
export function processBrandLogoPixels(
  sourceRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: BrandBlendOptions
): ProcessedLogoBitmap {
  const out = new Uint8ClampedArray(sourceRgba);
  const total = width * height;
  const [bgR, bgG, bgB, bgA] = sampleCornerBackground(out, width, height);
  const tolerance = options.tolerance ?? 42;
  const feather = options.feather ?? 28;
  let outerBgMask: Uint8Array | null = null;

  if (options.mode === 'flood' && bgA > 20) {
    const visited = new Uint8Array(total);
    const bgMask = new Uint8Array(total);
    outerBgMask = bgMask;
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const enqueueIfBg = (x: number, y: number) => {
      const p = y * width + x;
      if (visited[p]) return;
      const idx = p * 4;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const a = out[idx + 3];
      if (a < 20) {
        visited[p] = 1;
        bgMask[p] = 1;
        queue[tail++] = p;
        return;
      }

      const d = colorDist(r, g, b, bgR, bgG, bgB);
      let isMatch = d <= tolerance;

      if (!isMatch && options.dissolveWhiskasGlow) {
        // Whiskas has a soft white-magenta outer halo under the gold cat chin.
        // Traverse magenta-tinted glow pixels while stopping dead at the gold border & pure white letters.
        const isGoldRim = isWarmGoldBorderPixel(r, g, b);
        const isWhiteText = isNearWhiteLetterPixel(r, g, b);
        const isMagentaGlow =
          !isGoldRim &&
          !isWhiteText &&
          r >= g + 5 &&
          b >= g + 2 &&
          d <= 235;
        if (isMagentaGlow) {
          isMatch = true;
        }
      }

      if (isMatch) {
        visited[p] = 1;
        bgMask[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < width; x++) {
      enqueueIfBg(x, 0);
      enqueueIfBg(x, height - 1);
    }
    for (let y = 0; y < height; y++) {
      enqueueIfBg(0, y);
      enqueueIfBg(width - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      const y = (p - x) / width;
      if (x > 0) enqueueIfBg(x - 1, y);
      if (x + 1 < width) enqueueIfBg(x + 1, y);
      if (y > 0) enqueueIfBg(x, y - 1);
      if (y + 1 < height) enqueueIfBg(x, y + 1);
    }

    // Clear flood-filled background + smooth 1px edge feathering
    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      if (bgMask[p]) {
        out[idx + 3] = 0;
        continue;
      }
      // Check if adjacent to cleared background for crisp anti-aliased de-fringing
      const x = p % width;
      const y = (p - x) / width;
      const touchesBg =
        (x > 0 && bgMask[p - 1] === 1) ||
        (x + 1 < width && bgMask[p + 1] === 1) ||
        (y > 0 && bgMask[p - width] === 1) ||
        (y + 1 < height && bgMask[p + width] === 1);
      if (touchesBg) {
        const d = colorDist(out[idx], out[idx + 1], out[idx + 2], bgR, bgG, bgB);
        if (d < tolerance + feather) {
          const factor = Math.max(0, Math.min(1, (d - tolerance) / Math.max(1, feather)));
          out[idx + 3] = Math.round(out[idx + 3] * factor);
        }
      }
    }
  } else if (options.mode === 'global' && bgA > 20) {
    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      const a = out[idx + 3];
      if (a === 0) continue;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const d = colorDist(r, g, b, bgR, bgG, bgB);
      if (d <= tolerance) {
        out[idx + 3] = 0;
      } else if (d < tolerance + feather) {
        const factor = (d - tolerance) / Math.max(1, feather);
        out[idx + 3] = Math.round(a * factor);
        // Decontaminate edge color away from background hue to avoid colored fringes
        if (factor > 0.08) {
          out[idx] = Math.max(0, Math.min(255, Math.round((r - bgR * (1 - factor)) / factor)));
          out[idx + 1] = Math.max(0, Math.min(255, Math.round((g - bgG * (1 - factor)) / factor)));
          out[idx + 2] = Math.max(0, Math.min(255, Math.round((b - bgB * (1 - factor)) / factor)));
        }
      }
    }
  }

  // Optional: remove near-black bar (e.g. Purina black rectangle behind white PURINA letters)
  if (options.removeDarkBar) {
    const isNearOuterBg = (px: number, py: number): boolean => {
      if (!outerBgMask) return false;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = py + dy;
        if (ny < 0 || ny >= height) return true;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = px + dx;
          if (nx < 0 || nx >= width) return true;
          if (outerBgMask[ny * width + nx] === 1) return true;
        }
      }
      return false;
    };

    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      const a = out[idx + 3];
      if (a === 0) continue;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const maxCh = Math.max(r, g, b);
      const minCh = Math.min(r, g, b);
      const sat = maxCh - minCh;
      if (sat < 26) {
        const x = p % width;
        const y = (p - x) / width;
        if (maxCh < 62) {
          out[idx + 3] = 0;
        } else if (maxCh < 195 && isNearOuterBg(x, y)) {
          // Clear anti-aliased grey fringe on the OUTSIDE perimeter of the black bar so no ghost box remains
          out[idx + 3] = 0;
        } else if (maxCh < 150) {
          // Anti-aliased grey transition between black bar and white PURINA letters -> crisp white with proportional alpha
          const t = (maxCh - 62) / (150 - 62);
          out[idx] = 248;
          out[idx + 1] = 245;
          out[idx + 2] = 238;
          out[idx + 3] = Math.round(a * Math.max(0, Math.min(1, t)));
        }
      }
    }
  }

  // Optional: recolor dark monochrome logos (Sheba, Kitty Yums) to warm luminous ivory
  if (options.recolorToLight) {
    const [tr, tg, tb] = options.recolorToLight;
    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      const a = out[idx + 3];
      if (a === 0) continue;
      const lum = (0.299 * out[idx] + 0.587 * out[idx + 1] + 0.114 * out[idx + 2]) / 255;
      // Preserve smooth anti-aliased edge density from original darkness on white
      const inkDensity = Math.max(0, Math.min(1, (0.94 - lum) / 0.68));
      out[idx] = tr;
      out[idx + 1] = tg;
      out[idx + 2] = tb;
      out[idx + 3] = Math.round(a * inkDensity);
    }
  }

  // Optional: lift low-saturation dark text/lettering to warm ivory while preserving saturated brand accents
  if (options.liftDarkNeutralToLight) {
    const [tr, tg, tb] = options.liftDarkNeutralToLight;
    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      const a = out[idx + 3];
      if (a === 0) continue;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const maxCh = Math.max(r, g, b);
      const minCh = Math.min(r, g, b);
      const sat = maxCh - minCh;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Neutral dark gray / charcoal / black pixels (e.g. Avant Furst charcoal, Pedigree "Feed the good.", Me-O "CAT FOOD")
      if (sat < 36 && lum < 135) {
        const blend = Math.max(0, Math.min(1, (135 - lum) / 70));
        out[idx] = Math.round(r + (tr - r) * blend);
        out[idx + 1] = Math.round(g + (tg - g) * blend);
        out[idx + 2] = Math.round(b + (tb - b) * blend);
      }
    }
  }

  // Optional: gentle luminance boost for rich dark-red or teal marks on obsidian
  if (options.brightnessBoost && options.brightnessBoost !== 1) {
    const k = options.brightnessBoost;
    for (let p = 0; p < total; p++) {
      const idx = p * 4;
      if (out[idx + 3] === 0) continue;
      out[idx] = Math.min(255, Math.round(out[idx] * k));
      out[idx + 1] = Math.min(255, Math.round(out[idx + 1] * k));
      out[idx + 2] = Math.min(255, Math.round(out[idx + 2] * k));
    }
  }

  if (options.autoCrop === false) {
    return { rgba: out, width, height };
  }

  // Tightly crop to visible artwork bounding box + 2px anti-aliasing margin
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (out[(y * width + x) * 4 + 3] > 14) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { rgba: out, width, height };
  }

  const pad = 2;
  const cropX = Math.max(0, minX - pad);
  const cropY = Math.max(0, minY - pad);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + pad * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + pad * 2);

  const cropped = new Uint8ClampedArray(cropW * cropH * 4);
  for (let y = 0; y < cropH; y++) {
    const srcStart = ((cropY + y) * width + cropX) * 4;
    const dstStart = y * cropW * 4;
    cropped.set(out.subarray(srcStart, srcStart + cropW * 4), dstStart);
  }

  return { rgba: cropped, width: cropW, height: cropH };
}

const blendedLogoCache = new Map<string, Promise<string>>();

/**
 * Loads an image from `src`, blends away its solid background on an offscreen canvas,
 * auto-crops tightly, and caches the resulting transparent PNG data URL.
 */
export function loadBlendedBrandLogoDataUrl(
  src: string,
  options: BrandBlendOptions
): Promise<string> {
  const cacheKey = `${src}|${JSON.stringify(options)}`;
  const existing = blendedLogoCache.get(cacheKey);
  if (existing) return existing;

  const promise = new Promise<string>((resolve, reject) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(src);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        // Cap working resolution to 512px max edge for crisp retina icons & instant CPU processing
        const maxEdge = 512;
        const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight, 1));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));

        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = w;
        srcCanvas.height = h;
        const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
        if (!srcCtx) {
          resolve(src);
          return;
        }
        srcCtx.drawImage(img, 0, 0, w, h);
        const imageData = srcCtx.getImageData(0, 0, w, h);

        const processed = processBrandLogoPixels(imageData.data, w, h, options);

        const outCanvas = document.createElement('canvas');
        outCanvas.width = processed.width;
        outCanvas.height = processed.height;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          resolve(src);
          return;
        }
        const outImgData = outCtx.createImageData(processed.width, processed.height);
        outImgData.data.set(processed.rgba);
        outCtx.putImageData(outImgData, 0, 0);

        resolve(outCanvas.toDataURL('image/png'));
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => reject(new Error(`Failed to load brand logo: ${src}`));
    img.src = src;
  });

  blendedLogoCache.set(cacheKey, promise);
  return promise;
}
