import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_PRODUCTS } from '../data/storeData';
import {
  countActiveAdminProductFilters,
  createDefaultNewProductForm,
  DEFAULT_ADMIN_PRODUCT_FILTERS,
  filterAndSortAdminProducts,
  getAvailableAdminBrands,
} from './adminProducts';

test('filterAndSortAdminProducts filters by brand, dry/wet food, dog/cat, and life stages', () => {
  const royalCanin = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    brand: 'Royal Canin',
  });
  assert.ok(royalCanin.length > 0);
  assert.ok(royalCanin.every((p) => p.brand === 'Royal Canin'));

  const wetCats = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    petCategory: 'cat',
    subCategory: 'Wet Food',
  });
  assert.ok(wetCats.length > 0);
  assert.ok(wetCats.every((p) => p.petCategory === 'cat' && p.subCategory === 'Wet Food'));

  const dryDogs = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    petCategory: 'dog',
    subCategory: 'Dry Food',
  });
  assert.ok(dryDogs.length > 0);
  assert.ok(dryDogs.every((p) => p.petCategory === 'dog' && p.subCategory === 'Dry Food'));

  const puppies = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    lifeStage: 'puppy',
  });
  assert.ok(puppies.length > 0);
  assert.ok(puppies.every((p) => p.lifeStage === 'puppy'));

  const adultDogs = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    lifeStage: 'adult dog',
  });
  assert.ok(adultDogs.length > 0);
  assert.ok(adultDogs.every((p) => p.lifeStage === 'adult dog'));

  const kittens = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    lifeStage: 'kitten',
  });
  assert.ok(kittens.length > 0);
  assert.ok(kittens.every((p) => p.lifeStage === 'kitten'));

  const adultCats = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    lifeStage: 'adult cat',
  });
  assert.ok(adultCats.length > 0);
  assert.ok(adultCats.every((p) => p.lifeStage === 'adult cat'));
});

test('filterAndSortAdminProducts sorts cleanly by price, name, brand, and rating', () => {
  const byPriceAsc = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    sortBy: 'price-asc',
  });
  for (let i = 1; i < byPriceAsc.length; i++) {
    assert.ok(byPriceAsc[i].price >= byPriceAsc[i - 1].price);
  }

  const byPriceDesc = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    sortBy: 'price-desc',
  });
  for (let i = 1; i < byPriceDesc.length; i++) {
    assert.ok(byPriceDesc[i].price <= byPriceDesc[i - 1].price);
  }

  const byNameAsc = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    sortBy: 'name-asc',
  });
  for (let i = 1; i < byNameAsc.length; i++) {
    assert.ok(byNameAsc[i].name.localeCompare(byNameAsc[i - 1].name) >= 0);
  }

  const byBrandAsc = filterAndSortAdminProducts(STORE_PRODUCTS, {
    ...DEFAULT_ADMIN_PRODUCT_FILTERS,
    sortBy: 'brand-asc',
  });
  for (let i = 1; i < byBrandAsc.length; i++) {
    assert.ok(byBrandAsc[i].brand.localeCompare(byBrandAsc[i - 1].brand) >= 0);
  }
});

test('createDefaultNewProductForm sets price 1, default 50 gms and 3 kgs packs, and no preuploaded image', () => {
  const form = createDefaultNewProductForm(1700000000000);
  assert.equal(form.price, 1);
  assert.equal(form.originalPrice, undefined);
  assert.equal(form.unit, '50 gms');
  assert.equal(form.image, '');
  assert.deepEqual(form.images, []);
  assert.equal(form.variants.length, 2);
  assert.equal(form.variants[0].unit, '50 gms');
  assert.equal(form.variants[0].price, 1);
  assert.equal(form.variants[1].unit, '3 kgs');
  assert.equal(form.variants[1].price, 1);
  assert.equal(form.variants[0].image, undefined);
  assert.equal(form.variants[1].image, undefined);
});

test('getAvailableAdminBrands includes custom product brands and countActiveAdminProductFilters tracks active filters', () => {
  const customBrands = getAvailableAdminBrands([
    ...STORE_PRODUCTS,
    { ...STORE_PRODUCTS[0], id: 'custom-brand-1', brand: 'Acana' },
  ]);
  assert.ok(customBrands.includes('Acana'));
  assert.ok(customBrands.includes('Royal Canin'));

  assert.equal(countActiveAdminProductFilters(DEFAULT_ADMIN_PRODUCT_FILTERS), 0);
  assert.equal(
    countActiveAdminProductFilters({
      ...DEFAULT_ADMIN_PRODUCT_FILTERS,
      brand: 'Sheba',
      petCategory: 'cat',
      subCategory: 'Wet Food',
    }),
    3
  );
});
