import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_PRODUCTS, type StoreProduct } from '../data/storeData';
import {
  addToCart,
  updateCartQuantity,
  removeFromCart,
  calculateCartTotals,
  filterProducts,
  resolveProductForVariant,
  sanitizeStoredProducts,
} from './cart';

test('cart operations add, increment, decrement, remove, and compute totals accurately', () => {
  const dogFood = STORE_PRODUCTS.find((p) => p.petCategory === 'dog')!;
  const catTreat = STORE_PRODUCTS.find(
    (p) => p.petCategory === 'cat' && p.price < 500
  )!;

  let cart = addToCart([], catTreat);
  assert.equal(cart.length, 1);
  let totals = calculateCartTotals(cart);
  assert.equal(totals.itemCount, 1);
  assert.equal(totals.subtotal, catTreat.price);
  assert.equal(totals.deliveryFee, 60);

  cart = addToCart(cart, dogFood);
  totals = calculateCartTotals(cart);
  assert.equal(totals.itemCount, 2);
  assert.equal(totals.subtotal, catTreat.price + dogFood.price);
  assert.equal(totals.deliveryFee, 0);
  assert.equal(totals.remainingForFreeDelivery, 0);

  cart = updateCartQuantity(cart, catTreat.id, -1);
  assert.equal(cart.length, 1);

  cart = removeFromCart(cart, dogFood.id);
  assert.equal(cart.length, 0);
  assert.equal(calculateCartTotals(cart).total, 0);
});

test('calculateCartTotals applies discount coupons correctly', () => {
  const dogFood = STORE_PRODUCTS.find((p) => p.petCategory === 'dog' && p.price >= 500)!;
  const cart = addToCart([], dogFood);
  const totalsNoPromo = calculateCartTotals(cart, '');
  assert.equal(totalsNoPromo.discountAmount, 0);

  const totalsSave10 = calculateCartTotals(cart, 'SAVE10');
  assert.equal(totalsSave10.discountAmount, Math.round(dogFood.price * 0.1));
  assert.ok(totalsSave10.appliedPromo?.includes('SAVE10'));

  const totalsInvalid = calculateCartTotals(cart, 'INVALID');
  assert.ok(totalsInvalid.promoError);
});

test('filterProducts separates dog and cat categories and filters subcategories', () => {
  const catOnly = filterProducts(STORE_PRODUCTS, {
    petCategory: 'cat',
    subCategory: 'all',
    selectedBrands: [],
    lifeStage: 'all',
    searchQuery: '',
    sortBy: 'featured',
  });
  assert.ok(catOnly.length > 0);
  assert.ok(catOnly.every((p) => p.petCategory === 'cat'));

  const dogGrooming = filterProducts(STORE_PRODUCTS, {
    petCategory: 'dog',
    subCategory: 'Grooming & Hygiene',
    selectedBrands: [],
    lifeStage: 'all',
    searchQuery: '',
    sortBy: 'price-asc',
  });
  assert.ok(dogGrooming.length > 0);
  assert.ok(
    dogGrooming.every(
      (p) => p.petCategory === 'dog' && p.subCategory === 'Grooming & Hygiene'
    )
  );
  for (let i = 1; i < dogGrooming.length; i++) {
    assert.ok(dogGrooming[i].price >= dogGrooming[i - 1].price);
  }
});

test('sanitizeStoredProducts replaces Unsplash URLs while keeping uploaded data URIs and edits', () => {
  const sampleDefault = STORE_PRODUCTS[0];
  const uploadedDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  const result = sanitizeStoredProducts(
    [
      {
        ...sampleDefault,
        name: 'Edited Name',
        image: 'https://images.unsplash.com/photo-1589924691995-400dc9ecc119',
      },
      {
        ...STORE_PRODUCTS[1],
        image: uploadedDataUri,
        images: [uploadedDataUri],
      },
    ],
    STORE_PRODUCTS
  );

  assert.equal(result[0].name, 'Edited Name');
  assert.equal(result[0].image, sampleDefault.image);
  assert.ok(!result[0].image.includes('unsplash.com'));
  assert.equal(result[1].image, uploadedDataUri);
  assert.deepEqual(result[1].images, [uploadedDataUri]);
});

test('resolveProductForVariant switches weight unit, price, image, and keeps cart items distinct per pack', () => {
  const baseProduct = {
    ...STORE_PRODUCTS[0],
    variants: [
      {
        id: 'pack-400g',
        unit: '400 g Pack',
        price: 299,
        originalPrice: 349,
        image: '/assets/products/dog-drools-focus-puppy.png',
      },
      {
        id: 'pack-4kg',
        unit: '4 kg Pack',
        price: 1349,
        originalPrice: 1599,
        image: '/assets/products/dog-acana-prairie-poultry.png',
      },
    ],
  };

  const smallPack = resolveProductForVariant(baseProduct, 'pack-400g');
  const largePack = resolveProductForVariant(baseProduct, 'pack-4kg');

  assert.equal(smallPack.unit, '400 g Pack');
  assert.equal(smallPack.price, 299);
  assert.equal(smallPack.image, '/assets/products/dog-drools-focus-puppy.png');

  assert.equal(largePack.unit, '4 kg Pack');
  assert.equal(largePack.price, 1349);
  assert.equal(largePack.image, '/assets/products/dog-acana-prairie-poultry.png');

  let cart = addToCart([], smallPack);
  cart = addToCart(cart, largePack);
  assert.equal(cart.length, 2);
  assert.equal(calculateCartTotals(cart).subtotal, 299 + 1349);
});

test('filterProducts keeps Dry Food and Wet Food completely separate', () => {
  const dryFoods = filterProducts(STORE_PRODUCTS, {
    petCategory: 'all',
    subCategory: 'Dry Food',
    selectedBrands: [],
    lifeStage: 'all',
    searchQuery: '',
    sortBy: 'featured',
  });
  const wetFoods = filterProducts(STORE_PRODUCTS, {
    petCategory: 'all',
    subCategory: 'Wet Food',
    selectedBrands: [],
    lifeStage: 'all',
    searchQuery: '',
    sortBy: 'featured',
  });

  assert.ok(dryFoods.length > 0);
  assert.ok(wetFoods.length > 0);
  assert.ok(dryFoods.every((p) => p.subCategory === 'Dry Food'));
  assert.ok(wetFoods.every((p) => p.subCategory === 'Wet Food'));

  const dryIds = new Set(dryFoods.map((p) => p.id));
  assert.ok(wetFoods.every((p) => !dryIds.has(p.id)));
  assert.ok(wetFoods.some((p) => p.id === 'pedigree-gravy-box'));
  assert.ok(wetFoods.some((p) => p.id === 'sheba-tuna-gravy-box'));
  assert.ok(dryFoods.some((p) => p.id === 'royal-canin-maxi-adult'));
});

test('sanitizeStoredProducts migrates legacy Dry & Wet Food items to Dry Food or Wet Food', () => {
  const legacyDry = {
    ...STORE_PRODUCTS.find((p) => p.id === 'drools-puppy-chicken-egg')!,
    subCategory: 'Dry & Wet Food' as unknown as StoreProduct['subCategory'],
  };
  const legacyWet = {
    ...STORE_PRODUCTS.find((p) => p.id === 'sheba-tuna-gravy-box')!,
    subCategory: 'Dry & Wet Food' as unknown as StoreProduct['subCategory'],
  };
  const customWet = {
    ...STORE_PRODUCTS[0],
    id: 'custom-wet-pouch',
    name: 'Homemade Chicken Gravy Pouches',
    unit: '6 × 80 g Pouches',
    subCategory: 'Dry & Wet Food' as unknown as StoreProduct['subCategory'],
  };
  const customDry = {
    ...STORE_PRODUCTS[0],
    id: 'custom-dry-kibble',
    name: 'Adult Lamb Kibble Bag',
    unit: '3 kg Bag',
    subCategory: 'Dry & Wet Food' as unknown as StoreProduct['subCategory'],
  };

  const migrated = sanitizeStoredProducts(
    [legacyDry, legacyWet, customWet, customDry],
    STORE_PRODUCTS
  );

  assert.equal(migrated[0].subCategory, 'Dry Food');
  assert.equal(migrated[1].subCategory, 'Wet Food');
  assert.equal(migrated[2].subCategory, 'Wet Food');
  assert.equal(migrated[3].subCategory, 'Dry Food');
});

test('weight variants without per-weight images inherit the primary product image cleanly', () => {
  const productWithImageFreeVariants: StoreProduct = {
    ...STORE_PRODUCTS[0],
    variants: [
      { id: 'pack-1kg', unit: '1 kg Pack', price: 420, originalPrice: 480 },
      { id: 'pack-4kg', unit: '4 kg Pack', price: 1349, originalPrice: 1599 },
    ],
  };

  const sanitized = sanitizeStoredProducts([productWithImageFreeVariants], STORE_PRODUCTS)[0];
  assert.equal(sanitized.variants?.[0].image, undefined);
  assert.equal(sanitized.variants?.[1].image, undefined);

  const resolvedSmall = resolveProductForVariant(sanitized, 'pack-1kg');
  const resolvedLarge = resolveProductForVariant(sanitized, 'pack-4kg');
  assert.equal(resolvedSmall.image, sanitized.image);
  assert.equal(resolvedLarge.image, sanitized.image);
  assert.equal(resolvedSmall.price, 420);
  assert.equal(resolvedLarge.price, 1349);
});


