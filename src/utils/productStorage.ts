import type { StoreProduct } from '../data/storeData';
import { sanitizeStoredProducts } from './cart';

const IDB_DB_NAME = 'save_the_paws_catalog_db';
const IDB_STORE_NAME = 'catalog_kv';
const IDB_PRODUCTS_KEY = 'products_v1';

function productSignature(product: Pick<StoreProduct, 'brand' | 'name'>): string {
  return `${(product.brand ?? '').trim().toLowerCase()}::${(product.name ?? '').trim().toLowerCase()}`;
}

/**
 * Merges any missing built-in default catalog products into a stored snapshot
 * (e.g. when a browser still holds an older 12-product localStorage/IDB cache
 * after the store catalog expanded to 46 products).
 * Preserves all existing user edits and custom-added products untouched, and
 * skips built-in product IDs explicitly deleted by an admin.
 */
export function mergeMissingDefaultProducts(
  stored: StoreProduct[],
  defaults: StoreProduct[],
  deletedDefaultIds: readonly string[] = []
): StoreProduct[] {
  const existingIds = new Set(stored.map((item) => item.id));
  const existingSignatures = new Set(stored.map((item) => productSignature(item)));
  const deletedSet = new Set(deletedDefaultIds);

  const missingDefaults = defaults.filter(
    (item) =>
      !existingIds.has(item.id) &&
      !existingSignatures.has(productSignature(item)) &&
      !deletedSet.has(item.id)
  );

  if (missingDefaults.length === 0) {
    return stored;
  }
  return [...stored, ...missingDefaults];
}

/**
 * Computes the updated list of explicitly deleted built-in default product IDs
 * whenever an admin modifies the catalog.
 */
export function computeDeletedDefaultIds(
  prevProducts: StoreProduct[],
  nextProducts: StoreProduct[],
  defaults: StoreProduct[],
  currentDeletedIds: readonly string[] = []
): string[] {
  const defaultIds = new Set(defaults.map((item) => item.id));
  const prevIds = new Set(prevProducts.map((item) => item.id));
  const nextIds = new Set(nextProducts.map((item) => item.id));
  const deleted = new Set(currentDeletedIds.filter((id) => defaultIds.has(id)));

  for (const id of defaultIds) {
    if (prevIds.has(id) && !nextIds.has(id)) {
      deleted.add(id);
    } else if (nextIds.has(id)) {
      deleted.delete(id);
    }
  }

  return Array.from(deleted);
}

/**
 * Pure helper to choose the most complete persisted product catalog when
 * both localStorage and IndexedDB snapshots are available, automatically
 * restoring any missing built-in catalog items without overwriting user edits
 * or dropping custom-listed products.
 */
export function resolvePersistedProducts(
  localProducts: StoreProduct[] | null,
  idbProducts: StoreProduct[] | null,
  defaults: StoreProduct[],
  localMetaUpdatedAt = 0,
  idbMetaUpdatedAt = 0,
  deletedDefaultIds: readonly string[] = []
): StoreProduct[] {
  const validLocal =
    Array.isArray(localProducts) && localProducts.length > 0
      ? sanitizeStoredProducts(localProducts, defaults)
      : null;
  const validIdb =
    Array.isArray(idbProducts) && idbProducts.length > 0
      ? sanitizeStoredProducts(idbProducts, defaults)
      : null;

  let chosen: StoreProduct[];
  if (validIdb && validLocal) {
    // Prefer whichever snapshot was saved more recently (IDB succeeds even when localStorage hits 5MB quota)
    chosen = idbMetaUpdatedAt >= localMetaUpdatedAt ? validIdb : validLocal;
  } else if (validIdb) {
    chosen = validIdb;
  } else if (validLocal) {
    chosen = validLocal;
  } else {
    return defaults;
  }

  return mergeMissingDefaultProducts(chosen, defaults, deletedDefaultIds);
}

interface StoredCatalogEnvelope {
  updatedAt: number;
  products: StoreProduct[];
}

function openCatalogDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveProductsToIndexedDb(
  products: StoreProduct[],
  updatedAt = Date.now()
): Promise<boolean> {
  const db = await openCatalogDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      const envelope: StoredCatalogEnvelope = { updatedAt, products };
      store.put(envelope, IDB_PRODUCTS_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function loadProductsFromIndexedDb(): Promise<StoredCatalogEnvelope | null> {
  const db = await openCatalogDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(IDB_PRODUCTS_KEY);
      req.onsuccess = () => {
        db.close();
        const val = req.result as StoredCatalogEnvelope | StoreProduct[] | undefined;
        if (!val) {
          resolve(null);
          return;
        }
        if (Array.isArray(val)) {
          resolve({ updatedAt: 1, products: val });
          return;
        }
        if (Array.isArray(val.products)) {
          resolve({
            updatedAt: typeof val.updatedAt === 'number' ? val.updatedAt : 1,
            products: val.products,
          });
          return;
        }
        resolve(null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

/**
 * Optimizes large uploaded product photos (e.g. 2-5 MB camera photos) down to
 * crisp studio-resolution raster data URLs (max 1024px edge) so both 3D mockup
 * rendering and browser storage remain fast and never drop listed products.
 */
export function optimizeUploadedImageDataUrl(
  rawDataUrl: string,
  maxDimension = 1024
): Promise<string> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(rawDataUrl);
  }
  // Already compact (< 180 KB) — keep original untouched
  if (rawDataUrl.length < 180_000) {
    return Promise.resolve(rawDataUrl);
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width;
        const natH = img.naturalHeight || img.height;
        if (natW <= 0 || natH <= 0) {
          resolve(rawDataUrl);
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(natW, natH));
        const outW = Math.max(1, Math.round(natW * scale));
        const outH = Math.max(1, Math.round(natH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, outW, outH);

        // Prefer WebP (preserves transparency at 10x smaller size); fall back to JPEG/PNG
        const webpUrl = canvas.toDataURL('image/webp', 0.88);
        if (webpUrl.startsWith('data:image/webp') && webpUrl.length < rawDataUrl.length) {
          resolve(webpUrl);
          return;
        }
        const pngUrl = canvas.toDataURL('image/png');
        resolve(pngUrl.length < rawDataUrl.length ? pngUrl : rawDataUrl);
      } catch {
        resolve(rawDataUrl);
      }
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}
