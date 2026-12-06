import test from 'node:test';
import assert from 'node:assert/strict';
import { processBrandLogoPixels } from './brandLogoBlend';

function createSolidBitmap(
  width: number,
  height: number,
  rgba: [number, number, number, number]
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = rgba[0];
    data[i * 4 + 1] = rgba[1];
    data[i * 4 + 2] = rgba[2];
    data[i * 4 + 3] = rgba[3];
  }
  return data;
}

function fillRect(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgba: [number, number, number, number]
) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = rgba[0];
      data[idx + 1] = rgba[1];
      data[idx + 2] = rgba[2];
      data[idx + 3] = rgba[3];
    }
  }
}

test('flood mode removes outer white background while preserving enclosed white cloud interior', () => {
  const w = 24;
  const h = 24;
  const img = createSolidBitmap(w, h, [250, 250, 250, 255]);
  // Dark cloud outline (Temptations style) enclosing a white interior
  fillRect(img, w, 6, 6, 17, 17, [20, 20, 20, 255]);
  fillRect(img, w, 8, 8, 15, 15, [255, 255, 255, 255]);

  const res = processBrandLogoPixels(img, w, h, {
    mode: 'flood',
    tolerance: 30,
    feather: 15,
    autoCrop: false,
  });

  // Corner outside outline must be fully transparent
  assert.equal(res.rgba[3], 0);
  // Dark outline pixel at (6,6) must remain opaque
  assert.equal(res.rgba[(6 * w + 6) * 4 + 3], 255);
  // Enclosed white interior at (11,11) must stay opaque white
  assert.equal(res.rgba[(11 * w + 11) * 4 + 3], 255);
  assert.equal(res.rgba[(11 * w + 11) * 4], 255);
});

test('global mode removes outer olive background AND interior holes and tightly auto-crops', () => {
  const w = 30;
  const h = 30;
  const img = createSolidBitmap(w, h, [89, 92, 11, 255]); // Signature olive
  // Gold ring from x=10..19, y=10..19 with olive hole inside x=13..16, y=13..16
  fillRect(img, w, 10, 10, 19, 19, [225, 205, 145, 255]);
  fillRect(img, w, 13, 13, 16, 16, [89, 92, 11, 255]);

  const res = processBrandLogoPixels(img, w, h, {
    mode: 'global',
    tolerance: 45,
    feather: 25,
    autoCrop: true,
  });

  // Cropped tightly around 10x10 artwork + 2px pad on each side = 14x14
  assert.equal(res.width, 14);
  assert.equal(res.height, 14);
  // Center of cropped image (7,7) corresponds to the olive interior hole -> transparent
  assert.equal(res.rgba[(7 * res.width + 7) * 4 + 3], 0);
  // Gold ring pixel at (3,3) inside crop -> opaque gold
  assert.equal(res.rgba[(3 * res.width + 3) * 4 + 3], 255);
});

test('recolorToLight converts dark monochrome marks on white into luminous ivory on transparent', () => {
  const w = 20;
  const h = 20;
  const img = createSolidBitmap(w, h, [255, 255, 255, 255]);
  fillRect(img, w, 6, 6, 13, 13, [0, 0, 0, 255]); // Sheba pure black ink

  const res = processBrandLogoPixels(img, w, h, {
    mode: 'global',
    tolerance: 35,
    feather: 20,
    recolorToLight: [245, 239, 230],
    autoCrop: false,
  });

  assert.equal(res.rgba[3], 0);
  const centerIdx = (10 * w + 10) * 4;
  assert.equal(res.rgba[centerIdx], 245);
  assert.equal(res.rgba[centerIdx + 1], 239);
  assert.equal(res.rgba[centerIdx + 2], 230);
  assert.equal(res.rgba[centerIdx + 3], 255);
});

test('liftDarkNeutralToLight lifts charcoal letters to ivory while keeping saturated orange accent', () => {
  const w = 20;
  const h = 20;
  const img = createSolidBitmap(w, h, [255, 255, 255, 255]);
  fillRect(img, w, 4, 6, 9, 12, [70, 70, 70, 255]); // Charcoal grey "Avant"
  fillRect(img, w, 11, 6, 15, 12, [232, 106, 23, 255]); // Vibrant orange "n"

  const res = processBrandLogoPixels(img, w, h, {
    mode: 'global',
    tolerance: 35,
    feather: 20,
    liftDarkNeutralToLight: [245, 239, 230],
    autoCrop: false,
  });

  // Charcoal pixel lifted toward warm ivory
  const greyIdx = (8 * w + 6) * 4;
  assert.ok(res.rgba[greyIdx] > 220, 'charcoal pixel should lift to luminous ivory');
  // Vibrant orange pixel preserved
  const orangeIdx = (8 * w + 13) * 4;
  assert.equal(res.rgba[orangeIdx], 232);
  assert.equal(res.rgba[orangeIdx + 1], 106);
  assert.equal(res.rgba[orangeIdx + 2], 23);
});

test('removeDarkBar removes Purina black rectangle and outer grey edge while keeping white letters intact', () => {
  const w = 32;
  const h = 24;
  const img = createSolidBitmap(w, h, [255, 255, 255, 255]);
  // Outer grey anti-aliased halo around black bar
  fillRect(img, w, 5, 5, 26, 18, [125, 125, 125, 255]);
  // Black bar
  fillRect(img, w, 6, 6, 25, 17, [15, 15, 15, 255]);
  // White letter stroke well inside black bar
  fillRect(img, w, 12, 10, 19, 13, [255, 255, 255, 255]);

  const res = processBrandLogoPixels(img, w, h, {
    mode: 'flood',
    tolerance: 32,
    feather: 22,
    removeDarkBar: true,
    autoCrop: false,
  });

  // Outer grey perimeter of black bar must be completely transparent (no ghost box!)
  assert.equal(res.rgba[(5 * w + 12) * 4 + 3], 0);
  // Black bar body must be transparent
  assert.equal(res.rgba[(7 * w + 12) * 4 + 3], 0);
  // White letter stroke inside must remain crisp and opaque
  assert.equal(res.rgba[(11 * w + 15) * 4 + 3], 255);
  assert.equal(res.rgba[(11 * w + 15) * 4], 255);
});

