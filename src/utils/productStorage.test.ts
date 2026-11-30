import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_PRODUCTS, type StoreProduct } from '../data/storeData';
import {
  computeDeletedDefaultIds,
  mergeMissingDefaultProducts,
  resolvePersistedProducts,
} from './productStorage';

test('resolvePersistedProducts prefers newer IndexedDB catalog when localStorage hit quota', () => {
  const customProduct: StoreProduct = {
    ...STORE_PRODUCTS[0],
    id: 'custom-prod-99999',
    name: 'Freshly Listed Custom Product',
    price: 1,
    unit: '50 gms',
  };

  const idbSnapshot = [customProduct, ...STORE_PRODUCTS];
  const staleLocalSnapshot = [...STORE_PRODUCTS];

  const resolved = resolvePersistedProducts(
    staleLocalSnapshot,
    idbSnapshot,
    STORE_PRODUCTS,
    1000,
    2000
  );

  assert.equal(resolved.length, STORE_PRODUCTS.length + 1);
  assert.equal(resolved[0].id, 'custom-prod-99999');
});

test('resolvePersistedProducts falls back cleanly to localStorage or defaults when IDB is empty', () => {
  const customOnlyLocal: StoreProduct[] = [
    { ...STORE_PRODUCTS[0], id: 'custom-local-1', name: 'Local Listed Item' },
    ...STORE_PRODUCTS,
  ];
  const fromLocal = resolvePersistedProducts(
    customOnlyLocal,
    null,
    STORE_PRODUCTS,
    500,
    0
  );
  assert.equal(fromLocal.length, STORE_PRODUCTS.length + 1);
  assert.equal(fromLocal[0].id, 'custom-local-1');

  const fromDefaults = resolvePersistedProducts(null, null, STORE_PRODUCTS, 0, 0);
  assert.equal(fromDefaults.length, STORE_PRODUCTS.length);
});

test('mergeMissingDefaultProducts automatically restores missing built-in items from a stale 12-product cache while keeping edits and custom items', () => {
  const editedFirst: StoreProduct = {
    ...STORE_PRODUCTS[0],
    price: 999,
  };
  const customItem: StoreProduct = {
    ...STORE_PRODUCTS[1],
    id: 'admin-custom-item-1',
    name: 'Special Vet Prescribed Diet',
    price: 1250,
  };
  const stale12 = [customItem, editedFirst, ...STORE_PRODUCTS.slice(1, 11)];
  assert.equal(stale12.length, 12);

  const merged = resolvePersistedProducts(stale12, null, STORE_PRODUCTS, 500, 0, []);
  assert.equal(merged.length, STORE_PRODUCTS.length + 1);
  assert.equal(merged[0].id, 'admin-custom-item-1');
  assert.equal(merged[1].price, 999);
});

test('computeDeletedDefaultIds tracks explicit admin deletions so deleted items stay deleted', () => {
  const deletedId = STORE_PRODUCTS[5].id;
  const afterDelete = STORE_PRODUCTS.filter((p) => p.id !== deletedId);
  const deletedIds = computeDeletedDefaultIds(
    STORE_PRODUCTS,
    afterDelete,
    STORE_PRODUCTS,
    []
  );
  assert.deepEqual(deletedIds, [deletedId]);

  const reloaded = mergeMissingDefaultProducts(afterDelete, STORE_PRODUCTS, deletedIds);
  assert.equal(reloaded.length, STORE_PRODUCTS.length - 1);
  assert.equal(
    reloaded.some((p) => p.id === deletedId),
    false
  );
});
