import type { ClinicService, ServiceId } from '../data/clinicData';
import type { CouponCode } from '../data/promotions';
import type { StoreProduct } from '../data/storeData';
import type { CartItem } from './cart';
import type { PickupOrder } from './orders';

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,[a-zA-Z0-9+/=\s]+$/i;
const SAFE_HTTP_RE = /^https?:\/\/[^\s]+$/i;

/**
 * Validates that an image URL is a safe root-relative path, HTTP(S) URL,
 * or raster data URI (blocking javascript:, data:image/svg+xml, etc.).
 */
export function isSafeImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.includes('\n') && !trimmed.includes('\r');
  }
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return true;
  }
  if (SAFE_HTTP_RE.test(trimmed)) {
    return true;
  }
  return false;
}

const LEGACY_ASSET_REMAP: Record<string, string> = {
  '/assets/aistudio/Transperant_Logo_3340f930.png': '/assets/brand-logo-transparent.webp',
  '/assets/aistudio/Save_the_Paws_LOGO_90804152.png': '/assets/brand-logo-solid.webp',
  '/assets/aistudio/Grooming_73e02d94.png': '/assets/aistudio/Grooming_73e02d94.webp',
  '/assets/aistudio/Hero_Banner_1635dacb.png': '/assets/aistudio/Hero_Banner_1635dacb.webp',
  '/assets/aistudio/Vaccination_ab75cd41.png': '/assets/aistudio/Vaccination_ab75cd41.webp',
  '/assets/aistudio/Temporary_Stay_7ed810a9.png': '/assets/aistudio/Temporary_Stay_7ed810a9.webp',
  '/assets/aistudio/General_Consultation_83a002be.png': '/assets/aistudio/General_Consultation_83a002be.webp',
  '/assets/aistudio/Deworming_bfe52c46.png': '/assets/aistudio/Deworming_bfe52c46.webp',
  '/assets/aistudio/Store_front_8e2f20e2.png': '/assets/aistudio/Store_front_8e2f20e2.webp',
  '/assets/peeking_kitten.png': '/assets/peeking_kitten.webp',
  '/assets/peeking_puppy.png': '/assets/peeking_puppy.webp',
  '/src/assets/images/founder_portrait_1795530985625.jpg': '/assets/founder-portrait.webp',
  '/src/assets/images/service_surgery_1795530988955.jpg': '/assets/service-surgery.webp',
};

const LEGACY_PRODUCT_PNG_RE = /^\/assets\/products\/([a-z0-9-]+)\.png$/i;

export function normalizeLegacyAssetPath(url: string): string {
  const mapped = LEGACY_ASSET_REMAP[url];
  if (mapped) return mapped;
  const prodMatch = LEGACY_PRODUCT_PNG_RE.exec(url);
  if (prodMatch) return `/assets/products/${prodMatch[1]}.webp`;
  return url;
}

export function sanitizeImageUrl(url: unknown, fallback: string): string {
  if (!isSafeImageUrl(url)) return fallback;
  const trimmed = url.trim();
  if (trimmed.includes('images.unsplash.com')) return fallback;
  return normalizeLegacyAssetPath(trimmed);
}

const VALID_SERVICE_IDS = new Set<ServiceId>([
  'general-consultation',
  'vaccination',
  'deworming',
  'grooming',
  'surgery',
  'boarding',
]);

export function sanitizeStoredServices(
  raw: unknown,
  defaults: ClinicService[]
): ClinicService[] {
  if (!Array.isArray(raw) || raw.length === 0) return defaults;
  const defaultMap = new Map(defaults.map((s) => [s.id, s]));
  const result: ClinicService[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && VALID_SERVICE_IDS.has(obj.id as ServiceId)
      ? (obj.id as ServiceId)
      : null;
    if (!id) continue;
    const fallback = defaultMap.get(id) ?? defaults[0];
    const included = Array.isArray(obj.included)
      ? obj.included
          .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
          .map((entry) => entry.trim())
      : fallback.included;

    result.push({
      id,
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : fallback.name,
      shortDescription:
        typeof obj.shortDescription === 'string' && obj.shortDescription.trim()
          ? obj.shortDescription.trim()
          : fallback.shortDescription,
      fullDescription:
        typeof obj.fullDescription === 'string' && obj.fullDescription.trim()
          ? obj.fullDescription.trim()
          : fallback.fullDescription,
      duration:
        typeof obj.duration === 'string' && obj.duration.trim()
          ? obj.duration.trim()
          : fallback.duration,
      suitability:
        typeof obj.suitability === 'string' && obj.suitability.trim()
          ? obj.suitability.trim()
          : fallback.suitability,
      included: included.length > 0 ? included : fallback.included,
      iconKey:
        typeof obj.iconKey === 'string' && VALID_SERVICE_IDS.has(obj.iconKey as ServiceId)
          ? (obj.iconKey as ServiceId)
          : fallback.iconKey,
      image: sanitizeImageUrl(obj.image, fallback.image),
    });
  }

  return result.length > 0 ? result : defaults;
}

export function sanitizeStoredCart(raw: unknown): CartItem[] {
  if (!Array.isArray(raw)) return [];
  const clean: CartItem[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const qty = Number(obj.quantity);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 99) continue;
    const prod = obj.product as Record<string, unknown> | undefined;
    if (!prod || typeof prod !== 'object') continue;
    if (typeof prod.id !== 'string' || !prod.id.trim()) continue;
    if (typeof prod.name !== 'string' || !prod.name.trim()) continue;
    const price = Number(prod.price);
    if (!Number.isFinite(price) || price <= 0) continue;

    const fallbackImg =
      prod.petCategory === 'cat'
        ? '/assets/products/cat-whiskas-ocean-fish.webp'
        : '/assets/products/dog-drools-focus-puppy.webp';

    const sanitizedProduct: StoreProduct = {
      ...(prod as unknown as StoreProduct),
      id: prod.id,
      name: prod.name,
      brand: typeof prod.brand === 'string' && prod.brand ? prod.brand : 'Save The Paws',
      petCategory: prod.petCategory === 'cat' ? 'cat' : 'dog',
      unit: typeof prod.unit === 'string' ? prod.unit : 'Standard Pack',
      price: Math.round(price),
      image: sanitizeImageUrl(prod.image, fallbackImg),
    };

    clean.push({
      product: sanitizedProduct,
      quantity: qty,
    });
  }

  return clean;
}

export function sanitizeStoredCoupons(
  raw: unknown,
  defaults: CouponCode[]
): CouponCode[] {
  if (!Array.isArray(raw)) return defaults;
  const clean: CouponCode[] = [];
  const seenCodes = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const code = typeof obj.code === 'string' ? obj.code.trim().toUpperCase() : '';
    if (!code || seenCodes.has(code)) continue;

    const discountType =
      obj.discountType === 'percent' ||
      obj.discountType === 'flat' ||
      obj.discountType === 'free-delivery'
        ? obj.discountType
        : 'percent';

    const rawVal = Number(obj.value);
    const value =
      discountType === 'free-delivery'
        ? 0
        : discountType === 'percent'
          ? Math.min(90, Math.max(1, Number.isFinite(rawVal) ? Math.round(rawVal) : 10))
          : Math.max(1, Number.isFinite(rawVal) ? Math.round(rawVal) : 50);

    const rawMin = Number(obj.minSubtotal);
    const minSubtotal = Number.isFinite(rawMin) && rawMin >= 0 ? Math.round(rawMin) : 0;

    seenCodes.add(code);
    clean.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `coupon-${i}-${code}`,
      code,
      discountType,
      value,
      minSubtotal,
      active: typeof obj.active === 'boolean' ? obj.active : true,
    });
  }

  return clean;
}

export function sanitizeStoredOrders(raw: unknown): PickupOrder[] {
  if (!Array.isArray(raw)) return [];
  const clean: PickupOrder[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    if (typeof obj.orderId !== 'string' || !obj.orderId.trim()) continue;
    if (typeof obj.customerName !== 'string' || !obj.customerName.trim()) continue;
    if (typeof obj.customerPhone !== 'string' || !obj.customerPhone.trim()) continue;

    const items = sanitizeStoredCart(obj.items);
    const totals = obj.totals as Record<string, unknown> | undefined;
    if (!totals || typeof totals !== 'object') continue;
    const total = Number(totals.total);
    const subtotal = Number(totals.subtotal);
    if (!Number.isFinite(total) || !Number.isFinite(subtotal)) continue;

    const status =
      obj.status === 'Pending' ||
      obj.status === 'Confirmed' ||
      obj.status === 'Ready for Pickup' ||
      obj.status === 'Completed' ||
      obj.status === 'Cancelled'
        ? obj.status
        : 'Pending';

    clean.push({
      orderId: obj.orderId,
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt
          ? obj.createdAt
          : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
      customerName: obj.customerName,
      customerPhone: obj.customerPhone,
      customerEmail:
        typeof obj.customerEmail === 'string' && obj.customerEmail.trim()
          ? obj.customerEmail.trim()
          : undefined,
      items,
      totals: {
        itemCount: Number(totals.itemCount) || items.reduce((s, i) => s + i.quantity, 0),
        subtotal,
        deliveryFee: Number(totals.deliveryFee) || 0,
        discountAmount: Number(totals.discountAmount) || 0,
        total,
        freeDeliveryThreshold: Number(totals.freeDeliveryThreshold) || 999,
        remainingForFreeDelivery: Number(totals.remainingForFreeDelivery) || 0,
        appliedPromo:
          typeof totals.appliedPromo === 'string' ? totals.appliedPromo : undefined,
      },
      status,
      staffNotes: typeof obj.staffNotes === 'string' ? obj.staffNotes : undefined,
      updatedBy: typeof obj.updatedBy === 'string' ? obj.updatedBy : undefined,
    });
  }

  return clean;
}
