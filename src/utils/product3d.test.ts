import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePhotoPackagingShape,
  computeAdaptiveRigScale,
  computeBorderEdgeRgb,
  computeDominantRgb,
  computeOpaqueContentBounds,
  computeOrbitAngle,
  hashStringToPhase,
  inferMockupShape,
  isProduct3dMockupEnabled,
  resolveProductFrontBackImages,
  sculptStandUpBagVertex,
} from './product3d';

/** Helper to create a studio-white RGBA buffer and draw horizontal bands by width fraction */
function createStudioCanvas(
  w: number,
  h: number,
  fillPixel: (x: number, y: number) => [number, number, number] | null
): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const color = fillPixel(x, y);
      if (color) {
        rgba[idx] = color[0];
        rgba[idx + 1] = color[1];
        rgba[idx + 2] = color[2];
        rgba[idx + 3] = 255;
      } else {
        rgba[idx] = 255;
        rgba[idx + 1] = 255;
        rgba[idx + 2] = 255;
        rgba[idx + 3] = 255;
      }
    }
  }
  return rgba;
}

test('inferMockupShape maps dry food, wet food, bottles, droppers, jars, and treats to appropriate 3D packaging forms', () => {
  assert.equal(
    inferMockupShape({
      name: 'Maxi Adult Dry Dog Food',
      unit: '4 kg Pack',
      subCategory: 'Dry Food',
    }),
    'bag'
  );
  assert.equal(
    inferMockupShape({
      name: 'Premium Wet Cat Food Tuna in Gravy',
      unit: '12 × 70 g Pouches',
      subCategory: 'Wet Food',
    }),
    'pouch'
  );
  assert.equal(
    inferMockupShape({
      name: 'Premium Dog Grooming Shampoo Anti-Tick',
      unit: '250 ml Bottle',
      subCategory: 'Grooming & Hygiene',
    }),
    'bottle'
  );
  assert.equal(
    inferMockupShape({
      name: 'Gentle Ear Drops Soothing Formula',
      unit: '30 ml Dropper',
      subCategory: 'Health & Supplements',
    }),
    'dropper'
  );
  assert.equal(
    inferMockupShape({
      name: 'Omega-3 Skin & Coat Serum',
      unit: '50 ml Pipette',
      subCategory: 'Health & Supplements',
    }),
    'dropper'
  );
  assert.equal(
    inferMockupShape({
      name: 'Joint Care Glucosamine Powder Jar',
      unit: '200 g Tub',
      subCategory: 'Health & Supplements',
    }),
    'jar'
  );
  assert.equal(
    inferMockupShape({
      name: 'Dentastix Oral Care Large Breed',
      unit: '270 g · 7 Sticks',
      subCategory: 'Treats & Chews',
    }),
    'box'
  );
});

test('computeOpaqueContentBounds crops white studio margins around uploaded product art', () => {
  const w = 40;
  const h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 255;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = 255;
  }
  for (let y = 8; y <= 31; y++) {
    for (let x = 10; x <= 29; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 180;
      rgba[idx + 1] = 30;
      rgba[idx + 2] = 45;
      rgba[idx + 3] = 255;
    }
  }

  const bounds = computeOpaqueContentBounds(rgba, w, h);
  assert.ok(bounds.x >= 8 && bounds.x <= 10);
  assert.ok(bounds.y >= 6 && bounds.y <= 8);
  assert.ok(bounds.width >= 20 && bounds.width <= 26);
  assert.ok(bounds.height >= 24 && bounds.height <= 30);
});

test('analyzePhotoPackagingShape automatically detects dropper bottle silhouette and samples pipette color', () => {
  const w = 120;
  const h = 160;
  const cx = w / 2;
  // Tall slender dropper bottle centered on white background (width ~44px, height ~128px -> aspect ~0.36)
  const rgba = createStudioCanvas(w, h, (x, y) => {
    if (y < 16 || y > 144) return null;
    const ny = (y - 16) / 128; // 0 top .. 1 bottom
    const dx = Math.abs(x - cx);
    // Top rubber pipette bulb (0..0.16): narrow width 10px (half=5)
    if (ny < 0.16) return dx <= 5 ? [24, 24, 28] : null;
    // Ribbed collar (0.16..0.28): medium width 22px (half=11)
    if (ny < 0.28) return dx <= 11 ? [196, 160, 62] : null;
    // Curved shoulder (0.28..0.38): expands from 11 to 22
    if (ny < 0.38) {
      const t = (ny - 0.28) / 0.10;
      return dx <= 11 + t * 11 ? [118, 66, 28] : null;
    }
    // Cylindrical amber glass body (0.38..1.0): full width 44px (half=22)
    return dx <= 22 ? [118, 66, 28] : null;
  });

  const bounds = computeOpaqueContentBounds(rgba, w, h);
  // Pass generic non-dropper fallback metadata to prove detection comes purely from the photo silhouette
  const analysis = analyzePhotoPackagingShape(rgba, w, h, bounds, {
    name: 'Clinic Formula',
    unit: '1 Pack',
    subCategory: 'Dry Food',
  });

  assert.equal(analysis.shape, 'dropper');
  assert.equal(analysis.detectedFromPhoto, true);
  assert.ok(analysis.bodyStartFrac >= 0.22, `Expected bodyStartFrac >= 0.22, got ${analysis.bodyStartFrac}`);
  assert.ok(analysis.capRgb !== null && analysis.capRgb.r < 60 && analysis.capRgb.g < 60);
});

test('analyzePhotoPackagingShape automatically detects shampoo/liquid bottle silhouette', () => {
  const w = 140;
  const h = 160;
  const cx = w / 2;
  // Standard cylindrical bottle (body width ~66px, height ~128px -> aspect ~0.52)
  const rgba = createStudioCanvas(w, h, (x, y) => {
    if (y < 16 || y > 144) return null;
    const ny = (y - 16) / 128;
    const dx = Math.abs(x - cx);
    // Cap (0..0.14): width 28px (half=14)
    if (ny < 0.14) return dx <= 14 ? [36, 98, 168] : null;
    // Neck (0.14..0.22): width 24px (half=12)
    if (ny < 0.22) return dx <= 12 ? [220, 224, 232] : null;
    // Rounded shoulder (0.22..0.34)
    if (ny < 0.34) {
      const t = (ny - 0.22) / 0.12;
      return dx <= 12 + t * 21 ? [210, 82, 46] : null;
    }
    // Full cylindrical body (0.34..1.0): width 66px (half=33)
    return dx <= 33 ? [210, 82, 46] : null;
  });

  const bounds = computeOpaqueContentBounds(rgba, w, h);
  const analysis = analyzePhotoPackagingShape(rgba, w, h, bounds, {
    name: 'Generic Item',
    unit: '1 Unit',
    subCategory: 'Dry Food',
  });

  assert.equal(analysis.shape, 'bottle');
  assert.equal(analysis.detectedFromPhoto, true);
  assert.ok(analysis.neckToBodyRatio < 0.62);
});

test('analyzePhotoPackagingShape automatically detects wide-mouth jar/tub silhouette', () => {
  const w = 160;
  const h = 140;
  const cx = w / 2;
  // Squat wide jar (body width ~96px, height ~100px -> aspect ~0.96)
  const rgba = createStudioCanvas(w, h, (x, y) => {
    if (y < 20 || y > 120) return null;
    const ny = (y - 20) / 100;
    const dx = Math.abs(x - cx);
    // Wide screw lid (0..0.20): width 76px (half=38) -> ~79% of body width
    if (ny < 0.20) return dx <= 38 ? [22, 24, 28] : null;
    // Slight neck step (0.20..0.26): width 72px (half=36)
    if (ny < 0.26) return dx <= 36 ? [180, 150, 70] : null;
    // Wide jar body (0.26..1.0): width 96px (half=48)
    return dx <= 48 ? [46, 134, 118] : null;
  });

  const bounds = computeOpaqueContentBounds(rgba, w, h);
  const analysis = analyzePhotoPackagingShape(rgba, w, h, bounds, {
    name: 'Pet Product',
    unit: '1 Unit',
    subCategory: 'Dry Food',
  });

  assert.equal(analysis.shape, 'jar');
  assert.equal(analysis.detectedFromPhoto, true);
  assert.ok(analysis.aspect >= 0.78);
});

test('analyzePhotoPackagingShape detects rigid retail box vs stand-up bag and handles full-bleed fallback', () => {
  // 1) Crisp rectangular retail carton on white studio background
  const w = 140;
  const h = 140;
  const boxRgba = createStudioCanvas(w, h, (x, y) => {
    if (x >= 28 && x <= 112 && y >= 18 && y <= 122) return [192, 54, 42];
    return null;
  });
  const boxBounds = computeOpaqueContentBounds(boxRgba, w, h);
  const boxAnalysis = analyzePhotoPackagingShape(boxRgba, w, h, boxBounds, {
    name: 'Dental Chews',
    unit: '7 Sticks',
    subCategory: 'Treats & Chews',
  });
  assert.equal(boxAnalysis.shape, 'box');
  assert.equal(boxAnalysis.detectedFromPhoto, true);

  // 2) Full-top curved stand-up food bag (flared belly, narrower top seal)
  const bagRgba = createStudioCanvas(w, h, (x, y) => {
    if (y < 14 || y > 126) return null;
    const ny = (y - 14) / 112;
    const halfWidth = 34 + Math.sin(ny * Math.PI) * 11;
    return Math.abs(x - w / 2) <= halfWidth ? [34, 148, 198] : null;
  });
  const bagBounds = computeOpaqueContentBounds(bagRgba, w, h);
  const bagAnalysis = analyzePhotoPackagingShape(bagRgba, w, h, bagBounds, {
    name: 'Ocean Fish Cat Food',
    unit: '1.2 kg',
    subCategory: 'Dry Food',
  });
  assert.equal(bagAnalysis.shape, 'bag');
  assert.equal(bagAnalysis.detectedFromPhoto, true);

  // 3) Full-bleed non-cutout photo fills entire canvas -> gracefully falls back to metadata
  const fullBleed = createStudioCanvas(60, 60, () => [88, 120, 64]);
  const fullBounds = computeOpaqueContentBounds(fullBleed, 60, 60);
  const fallbackAnalysis = analyzePhotoPackagingShape(fullBleed, 60, 60, fullBounds, {
    name: 'Wet Gravy Cat Food',
    unit: '85 g Pouch',
    subCategory: 'Wet Food',
  });
  assert.equal(fallbackAnalysis.detectedFromPhoto, false);
  assert.equal(fallbackAnalysis.shape, 'pouch');
});

test('computeAdaptiveRigScale scales slender vs wide containers proportionally within safe bounds', () => {
  const slenderBottle = computeAdaptiveRigScale('bottle', 0.34);
  const wideBottle = computeAdaptiveRigScale('bottle', 0.72);
  assert.equal(slenderBottle.scaleX, slenderBottle.scaleZ); // Cylinders stay circular
  assert.equal(wideBottle.scaleX, wideBottle.scaleZ);
  assert.ok(slenderBottle.scaleX < wideBottle.scaleX);
  assert.ok(slenderBottle.scaleY > wideBottle.scaleY);

  const tallBag = computeAdaptiveRigScale('bag', 0.56);
  const wideBag = computeAdaptiveRigScale('bag', 0.96);
  assert.ok(tallBag.scaleX < wideBag.scaleX);
  assert.ok(wideBag.scaleX <= 1.24 && tallBag.scaleX >= 0.78);
});

test('resolveProductFrontBackImages enforces a clean [front, back] pair', () => {
  assert.deepEqual(resolveProductFrontBackImages('/front.png', undefined), {
    frontImage: '/front.png',
    backImage: undefined,
  });
  assert.deepEqual(resolveProductFrontBackImages('/front.png', ['/front.png']), {
    frontImage: '/front.png',
    backImage: undefined,
  });
  assert.deepEqual(resolveProductFrontBackImages('/front.png', ['/front.png', '/back.png']), {
    frontImage: '/front.png',
    backImage: '/back.png',
  });
  assert.deepEqual(
    resolveProductFrontBackImages('/front.png', ['/front.png', '/back.png', '/extra.png']),
    {
      frontImage: '/front.png',
      backImage: '/back.png',
    }
  );
  assert.deepEqual(resolveProductFrontBackImages('/front.png', ['/front.png', '/front.png']), {
    frontImage: '/front.png',
    backImage: undefined,
  });
});

test('isProduct3dMockupEnabled defaults to true and respects explicit false opt-out', () => {
  assert.equal(isProduct3dMockupEnabled(undefined), true);
  assert.equal(isProduct3dMockupEnabled({}), true);
  assert.equal(isProduct3dMockupEnabled({ use3dMockup: true }), true);
  assert.equal(isProduct3dMockupEnabled({ use3dMockup: false }), false);
});

test('computeDominantRgb extracts dominant brand color while ignoring white background', () => {
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const isPack = i % 2 === 0;
    rgba[i * 4] = isPack ? 140 : 255;
    rgba[i * 4 + 1] = isPack ? 20 : 255;
    rgba[i * 4 + 2] = isPack ? 160 : 255;
    rgba[i * 4 + 3] = 255;
  }
  const color = computeDominantRgb(rgba, w, h);
  assert.ok(color.r > 80 && color.b > 95 && color.g < 40);
});

test('computeOrbitAngle wraps continuously across 0..2PI and hashStringToPhase is deterministic', () => {
  const a0 = computeOrbitAngle(0, 0, 1.0);
  const a1 = computeOrbitAngle(1.0, 0, 1.0);
  const aWrap = computeOrbitAngle(Math.PI * 2 + 0.5, 0, 1.0);
  assert.equal(a0, 0);
  assert.equal(a1, 1.0);
  assert.ok(Math.abs(aWrap - 0.5) < 1e-6);

  const p1 = hashStringToPhase('drools-puppy');
  const p2 = hashStringToPhase('drools-puppy');
  const p3 = hashStringToPhase('sheba-tuna');
  assert.equal(p1, p2);
  assert.notEqual(p1, p3);
});

test('computeBorderEdgeRgb extracts charcoal wrapper color on dark bags without red center logo bleed', () => {
  const w = 30;
  const h = 30;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const inInnerLogo = x >= 10 && x <= 20 && y >= 10 && y <= 20;
      rgba[idx] = inInnerLogo ? 225 : 28;
      rgba[idx + 1] = inInnerLogo ? 30 : 30;
      rgba[idx + 2] = inInnerLogo ? 35 : 34;
      rgba[idx + 3] = 255;
    }
  }
  const edge = computeBorderEdgeRgb(rgba, w, h, { x: 0, y: 0, width: w, height: h });
  assert.ok(edge.r < 45 && edge.g < 45 && edge.b < 45);
});

test('sculptStandUpBagVertex forms a realistic pinched-top, pillowed-belly, gusseted stand-up pouch', () => {
  const W = 1.24;
  const H = 1.68;
  const D = 0.56;

  const topCenter = sculptStandUpBagVertex(0, 1.0, 1.0, W, H, D);
  const topEdge = sculptStandUpBagVertex(1.0, 1.0, 1.0, W, H, D);
  assert.ok(topCenter.z > 0 && topCenter.z < 0.025, `Expected thin top seal, got ${topCenter.z}`);

  const sealAboveZip = sculptStandUpBagVertex(0, 0.92, 1.0, W, H, D);
  const zipLine = sculptStandUpBagVertex(0, 0.815, 1.0, W, H, D);
  assert.ok(zipLine.z > sealAboveZip.z + 0.005);

  const bellyCenter = sculptStandUpBagVertex(0, -0.32, 1.0, W, H, D);
  const bellyHip = sculptStandUpBagVertex(1.0, -0.32, 1.0, W, H, D);
  assert.ok(bellyCenter.z > topCenter.z * 10);
  assert.ok(bellyHip.x > topEdge.x * 1.06);

  assert.ok(bellyCenter.z > bellyHip.z * 1.6);

  const bottomCorner = sculptStandUpBagVertex(1.0, -1.0, 1.0, W, H, D);
  assert.ok(bottomCorner.x < bellyHip.x);

  const gussetCenter = sculptStandUpBagVertex(1.0, -0.4, 0, W, H, D);
  const gussetCorner = sculptStandUpBagVertex(1.0, -0.4, 1.0, W, H, D);
  assert.ok(gussetCenter.x < gussetCorner.x - 0.05);

  const leftBelly = sculptStandUpBagVertex(-0.6, -0.3, 1.0, W, H, D);
  const rightBelly = sculptStandUpBagVertex(0.6, -0.3, 1.0, W, H, D);
  assert.ok(Math.abs(leftBelly.x + rightBelly.x) < 1e-6);
  assert.ok(Math.abs(leftBelly.z - rightBelly.z) < 1e-6);
});
