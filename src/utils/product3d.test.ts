import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBorderEdgeRgb,
  computeDominantRgb,
  computeOpaqueContentBounds,
  computeOrbitAngle,
  hashStringToPhase,
  inferMockupShape,
} from './product3d';

test('inferMockupShape maps dry food, wet food, bottles, and treats to appropriate 3D packaging forms', () => {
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
  // Fill entire image with pure white
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 255;
    rgba[i * 4 + 1] = 255;
    rgba[i * 4 + 2] = 255;
    rgba[i * 4 + 3] = 255;
  }
  // Draw a colored product rectangle from (10, 8) to (29, 31)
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

test('computeDominantRgb extracts dominant brand color while ignoring white background', () => {
  const w = 20;
  const h = 20;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // Half white background, half vivid purple pack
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
