import type { ClinicService, ServiceId } from '../data/clinicData';
import type { CouponCode } from '../data/promotions';
import type {
  LifeStage,
  PetCategory,
  ProductVariant,
  StoreProduct,
  SubCategory,
} from '../data/storeData';
import type { AdminActivityLog } from './adminLogs';
import type { AppointmentStatus, BookingConfirmation, ClinicAppointmentRecord } from './booking';
import type { CartItem } from './cart';
import type { DiscountOffer } from './offers';
import type { PickupOrder, PickupOrderStatus } from './orders';
import { normalizeLegacyAssetPath } from './storage';

export const BOOTSTRAP_ADMIN_EMAIL = 'lopamudra.biswas24@gmail.com';

export interface AdminMemberRecord {
  id: string;
  email: string;
  label: string;
  role: 'owner' | 'admin';
  active: boolean;
  addedBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FirestoreProductDoc extends StoreProduct {
  deleted?: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const VALID_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_COUPON_CODE_REGEX = /^[A-Z0-9_-]+$/;

const VALID_PET_CATEGORIES = new Set<PetCategory>(['dog', 'cat']);
const VALID_SUB_CATEGORIES = new Set<SubCategory>([
  'Dry Food',
  'Wet Food',
  'Treats & Chews',
  'Grooming & Hygiene',
  'Health & Supplements',
  'Toys & Accessories',
]);
const VALID_LIFE_STAGES = new Set<LifeStage>([
  'puppy',
  'adult dog',
  'kitten',
  'adult cat',
  'all',
]);

export function emailToAdminDocId(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
}

export function isValidAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return (
    normalized.length >= 5 &&
    normalized.length <= 160 &&
    VALID_EMAIL_REGEX.test(normalized)
  );
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_REGEX.test(id);
}

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 128);
  if (cleaned.length >= 1 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`.slice(0, 128);
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function serializeProductForFirestore(
  product: StoreProduct,
  uid: string,
  timestampSentinel: unknown,
  deleted = false
): Record<string, unknown> {
  const id = sanitizeFirestoreId(product.id, 'prod');
  const petCategory: PetCategory = VALID_PET_CATEGORIES.has(product.petCategory)
    ? product.petCategory
    : 'dog';
  const subCategory: SubCategory = VALID_SUB_CATEGORIES.has(product.subCategory)
    ? product.subCategory
    : 'Dry Food';
  const lifeStage: LifeStage = VALID_LIFE_STAGES.has(product.lifeStage)
    ? product.lifeStage
    : 'all';

  const fallbackImage =
    petCategory === 'cat'
      ? '/assets/products/cat-whiskas-ocean-fish.webp'
      : '/assets/products/dog-drools-focus-puppy.webp';

  const primaryImage =
    typeof product.image === 'string' &&
    product.image.trim().length > 0 &&
    product.image.length <= 450000
      ? product.image.trim()
      : fallbackImage;

  const images = Array.isArray(product.images)
    ? product.images
        .filter((img): img is string => typeof img === 'string' && img.trim().length > 0 && img.length <= 450000)
        .slice(0, 2)
    : [];

  const variants: ProductVariant[] = Array.isArray(product.variants)
    ? product.variants
        .filter((v) => v && typeof v.unit === 'string' && v.unit.trim().length > 0)
        .slice(0, 12)
        .map((v, idx) => {
          const cleanVariant: ProductVariant = {
            id: sanitizeFirestoreId(v.id || `pack-${idx + 1}`, 'pack'),
            unit: clampString(v.unit, 60, 'Standard Pack'),
            price: clampNumber(v.price, 1, 1000000, 1),
          };
          if (v.originalPrice !== undefined && Number(v.originalPrice) > 0) {
            cleanVariant.originalPrice = clampNumber(v.originalPrice, 0, 1000000, 0);
          }
          if (typeof v.image === 'string' && v.image.trim().length > 0 && v.image.length <= 450000) {
            cleanVariant.image = v.image.trim();
          }
          return cleanVariant;
        })
    : [];

  const payload: Record<string, unknown> = {
    id,
    name: clampString(product.name, 160, 'Untitled Product'),
    brand: clampString(product.brand, 80, 'Save The Paws'),
    petCategory,
    subCategory,
    lifeStage,
    price: clampNumber(product.price, 1, 1000000, 1),
    unit: clampString(product.unit, 60, '1 kg'),
    description: clampString(product.description, 2000, 'Curated pet care nutrition.'),
    image: primaryImage,
    featured: Boolean(product.featured),
    rating: clampNumber(product.rating, 0, 5, 4.8),
    reviewsCount: Math.round(clampNumber(product.reviewsCount, 0, 1000000, 0)),
    deleted: Boolean(deleted),
    updatedBy: clampString(uid, 128, 'admin'),
    updatedAt: timestampSentinel,
  };

  if (product.originalPrice !== undefined && Number(product.originalPrice) > 0) {
    payload.originalPrice = clampNumber(product.originalPrice, 0, 1000000, 0);
  }
  if (images.length > 0) {
    payload.images = images;
  }
  if (variants.length > 0) {
    payload.variants = variants;
  }
  const badge = clampString(product.badge, 60, '');
  if (badge) payload.badge = badge;

  const seoMetaTitle = clampString(product.seoMetaTitle, 160, '');
  if (seoMetaTitle) payload.seoMetaTitle = seoMetaTitle;

  const seoMetaDescription = clampString(product.seoMetaDescription, 320, '');
  if (seoMetaDescription) payload.seoMetaDescription = seoMetaDescription;

  payload.use3dMockup = product.use3dMockup !== false;

  return payload;
}

export function serializeServiceForFirestore(
  service: ClinicService,
  uid: string,
  timestampSentinel: unknown
): Record<string, unknown> {
  const id = sanitizeFirestoreId(service.id, 'service');
  const included = Array.isArray(service.included)
    ? service.included
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 200))
        .slice(0, 20)
    : [];

  const image =
    typeof service.image === 'string' &&
    service.image.trim().length > 0 &&
    service.image.length <= 450000
      ? service.image.trim()
      : '/assets/products/dog-drools-focus-puppy.webp';

  return {
    id,
    name: clampString(service.name, 120, 'Clinic Service'),
    shortDescription: clampString(service.shortDescription, 400, 'Veterinary care service.'),
    fullDescription: clampString(service.fullDescription, 2000, 'Comprehensive veterinary care.'),
    duration: clampString(service.duration, 60, '30 mins'),
    suitability: clampString(service.suitability, 120, 'Dogs & Cats'),
    included,
    image,
    updatedBy: clampString(uid, 128, 'admin'),
    updatedAt: timestampSentinel,
  };
}

export function serializeOfferForFirestore(
  offer: DiscountOffer,
  uid: string,
  timestampSentinel: unknown
): Record<string, unknown> {
  const id = sanitizeFirestoreId(offer.id, 'offer');
  const productIds = Array.isArray(offer.productIds)
    ? offer.productIds
        .filter((pid): pid is string => typeof pid === 'string' && pid.trim().length > 0)
        .map((pid) => pid.trim().slice(0, 128))
        .slice(0, 100)
    : [];

  const payload: Record<string, unknown> = {
    id,
    name: clampString(offer.name, 120, 'Storefront Offer'),
    description: clampString(offer.description, 600, 'Special limited-time pet care savings.'),
    discountPercent: Math.round(clampNumber(offer.discountPercent, 1, 90, 10)),
    productIds,
    validFrom: clampString(offer.validFrom, 64, new Date().toISOString()),
    validTo: clampString(offer.validTo, 64, new Date(Date.now() + 7 * 86400000).toISOString()),
    isActive: Boolean(offer.isActive),
    updatedBy: clampString(uid, 128, 'admin'),
    updatedAt: timestampSentinel,
  };

  if (
    typeof offer.image === 'string' &&
    offer.image.trim().length > 0 &&
    offer.image.length <= 450000
  ) {
    payload.image = offer.image.trim();
  }

  return payload;
}

export function serializeCouponForFirestore(
  coupon: CouponCode,
  uid: string,
  timestampSentinel: unknown
): Record<string, unknown> {
  const id = sanitizeFirestoreId(coupon.id, 'coupon');
  const normalizedCode = (coupon.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 40);
  const code =
    normalizedCode.length >= 2 && VALID_COUPON_CODE_REGEX.test(normalizedCode)
      ? normalizedCode
      : 'PAWS10';

  const discountType =
    coupon.discountType === 'flat' || coupon.discountType === 'free-delivery'
      ? coupon.discountType
      : 'percent';

  const payload: Record<string, unknown> = {
    id,
    code,
    discountType,
    value:
      discountType === 'free-delivery' ? 0 : clampNumber(coupon.value, 0, 100000, 10),
    minSubtotal: clampNumber(coupon.minSubtotal, 0, 1000000, 0),
    active: Boolean(coupon.active),
    updatedBy: clampString(uid, 128, 'admin'),
    updatedAt: timestampSentinel,
  };

  const description = clampString(coupon.description, 240, '');
  if (description) {
    payload.description = description;
  }

  return payload;
}

export function serializeAdminLogForFirestore(
  entry: AdminActivityLog,
  uid: string,
  timestampSentinel: unknown
): Record<string, unknown> {
  const id = sanitizeFirestoreId(entry.id, 'log');
  return {
    id,
    timestamp: clampString(entry.timestamp, 64, new Date().toISOString()),
    actor: clampString(entry.actor, 160, 'admin'),
    category: entry.category,
    action: clampString(entry.action, 40, 'ACTIVITY').toUpperCase(),
    severity: entry.severity,
    target: clampString(entry.target, 140, 'Admin Portal'),
    details: clampString(entry.details, 400, ''),
    createdBy: clampString(uid, 128, 'admin'),
    createdAt: timestampSentinel,
  };
}

function normalizeProductAssets(product: StoreProduct): StoreProduct {
  const image =
    typeof product.image === 'string' && product.image.trim()
      ? normalizeLegacyAssetPath(product.image.trim())
      : product.image;

  const images = Array.isArray(product.images)
    ? product.images.map((img) =>
        typeof img === 'string' && img.trim() ? normalizeLegacyAssetPath(img.trim()) : img
      )
    : product.images;

  const variants = Array.isArray(product.variants)
    ? product.variants.map((v) =>
        v && typeof v.image === 'string' && v.image.trim()
          ? { ...v, image: normalizeLegacyAssetPath(v.image.trim()) }
          : v
      )
    : product.variants;

  return {
    ...product,
    image,
    ...(images !== undefined ? { images } : {}),
    ...(variants !== undefined ? { variants } : {}),
  };
}

function normalizeServiceAssets(service: ClinicService): ClinicService {
  if (typeof service.image === 'string' && service.image.trim()) {
    return { ...service, image: normalizeLegacyAssetPath(service.image.trim()) };
  }
  return service;
}

function normalizeOfferAssets(offer: DiscountOffer): DiscountOffer {
  if (typeof offer.image === 'string' && offer.image.trim()) {
    return { ...offer, image: normalizeLegacyAssetPath(offer.image.trim()) };
  }
  return offer;
}

export function mergeFirestoreProducts(
  defaults: StoreProduct[],
  remoteDocs: FirestoreProductDoc[]
): StoreProduct[] {
  if (!Array.isArray(remoteDocs) || remoteDocs.length === 0) {
    return defaults;
  }

  const remoteById = new Map<string, FirestoreProductDoc>();
  for (const doc of remoteDocs) {
    if (doc && typeof doc.id === 'string' && doc.id.trim().length > 0) {
      remoteById.set(doc.id, doc);
    }
  }

  const defaultIds = new Set(defaults.map((p) => p.id));
  const customActive: StoreProduct[] = [];
  for (const doc of remoteDocs) {
    if (!doc || !doc.id || defaultIds.has(doc.id) || doc.deleted === true) continue;
    const { deleted: _deleted, updatedBy: _uBy, updatedAt: _uAt, ...product } = doc;
    customActive.push(normalizeProductAssets(product));
  }

  const mergedDefaults: StoreProduct[] = [];
  for (const base of defaults) {
    const remote = remoteById.get(base.id);
    if (!remote) {
      mergedDefaults.push(base);
    } else if (remote.deleted === true) {
      // Explicitly deleted by an admin across devices
      continue;
    } else {
      const { deleted: _deleted, updatedBy: _uBy, updatedAt: _uAt, ...product } = remote;
      mergedDefaults.push(normalizeProductAssets(product));
    }
  }

  return [...customActive, ...mergedDefaults];
}

export function mergeFirestoreServices(
  defaults: ClinicService[],
  remoteDocs: ClinicService[]
): ClinicService[] {
  if (!Array.isArray(remoteDocs) || remoteDocs.length === 0) {
    return defaults;
  }
  const remoteById = new Map<string, ClinicService>();
  for (const doc of remoteDocs) {
    if (doc && typeof doc.id === 'string') {
      remoteById.set(doc.id, normalizeServiceAssets(doc));
    }
  }
  const merged = defaults.map((base) => remoteById.get(base.id) ?? base);
  const defaultIds = new Set(defaults.map((s) => s.id));
  const extra = remoteDocs
    .filter((doc) => doc && doc.id && !defaultIds.has(doc.id))
    .map(normalizeServiceAssets);
  return [...merged, ...extra];
}

export function mergeFirestoreOffers(
  defaults: DiscountOffer[],
  remoteDocs: DiscountOffer[],
  hasRemoteSnapshot: boolean
): DiscountOffer[] {
  if (!hasRemoteSnapshot || remoteDocs.length === 0) {
    return defaults;
  }
  return remoteDocs.map(normalizeOfferAssets);
}

export function mergeFirestoreCoupons(
  defaults: CouponCode[],
  remoteDocs: CouponCode[],
  hasRemoteSnapshot: boolean
): CouponCode[] {
  if (!hasRemoteSnapshot || remoteDocs.length === 0) {
    return defaults;
  }
  return remoteDocs;
}

/**
 * Prevents admins from locking themselves out during client handover.
 * You can only revoke or remove an admin if at least one OTHER active admin remains.
 */
export function canRevokeAdmin(
  admins: AdminMemberRecord[],
  targetEmail: string
): { allowed: boolean; reason?: string } {
  const normalizedTarget = targetEmail.trim().toLowerCase();
  const otherActive = admins.filter(
    (member) => member.active && member.email.trim().toLowerCase() !== normalizedTarget
  );
  if (otherActive.length === 0) {
    return {
      allowed: false,
      reason:
        'Add and activate another admin Google email (such as your client) before revoking the last active admin.',
    };
  }
  return { allowed: true };
}

const VALID_APPOINTMENT_STATUSES = new Set<AppointmentStatus>([
  'Pending',
  'Confirmed',
  'Completed',
  'Cancelled',
]);

const VALID_ORDER_STATUSES = new Set<PickupOrderStatus>([
  'Pending',
  'Confirmed',
  'Ready for Pickup',
  'Completed',
  'Cancelled',
]);

const VALID_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const VALID_UPPER_CODE_REGEX = /^[A-Z0-9_-]+$/;
const VALID_PHONE_10_REGEX = /^[0-9]{10}$/;

function firestoreTimestampToIso(value: unknown): string {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
  }
  if (value && typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      try {
        return maybeTs.toDate().toISOString();
      } catch {
        // Fallback below
      }
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      return new Date(maybeTs.seconds * 1000).toISOString();
    }
  }
  return new Date().toISOString();
}

export interface CustomerProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  createdAt: string;
  updatedAt: string;
}

export function serializeCustomerProfileCreateForFirestore(
  input: { uid: string; displayName: string; email: string; phone?: string },
  timestampSentinel: unknown
): Record<string, unknown> {
  const uid = sanitizeFirestoreId(input.uid, 'user');
  const displayName = clampString(input.displayName, 120, 'Pet Parent');
  const normalizedEmail = input.email.trim().toLowerCase().slice(0, 160);
  const payload: Record<string, unknown> = {
    uid,
    displayName,
    email: normalizedEmail,
    createdAt: timestampSentinel,
    updatedAt: timestampSentinel,
  };
  if (typeof input.phone === 'string') {
    const cleanPhone = input.phone.replace(/\D/g, '').slice(0, 10);
    if (VALID_PHONE_10_REGEX.test(cleanPhone)) {
      payload.phone = cleanPhone;
    }
  }
  return payload;
}

export function serializeCustomerProfileUpdateForFirestore(
  input: { displayName?: string; phone?: string },
  timestampSentinel: unknown
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    updatedAt: timestampSentinel,
  };
  if (typeof input.displayName === 'string' && input.displayName.trim()) {
    payload.displayName = clampString(input.displayName, 120, 'Pet Parent');
  }
  if (typeof input.phone === 'string') {
    const cleanPhone = input.phone.replace(/\D/g, '').slice(0, 10);
    if (VALID_PHONE_10_REGEX.test(cleanPhone)) {
      payload.phone = cleanPhone;
    }
  }
  return payload;
}

export function sanitizeFirestoreCustomerProfile(
  docId: string,
  raw: Record<string, unknown>
): CustomerProfileRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const email = clampString(raw.email, 160, '').toLowerCase();
  if (!email || !VALID_EMAIL_REGEX.test(email)) return null;
  const rawPhone = typeof raw.phone === 'string' ? raw.phone.replace(/\D/g, '').slice(0, 10) : '';
  return {
    uid: clampString(raw.uid, 128, docId),
    displayName: clampString(raw.displayName, 120, 'Pet Parent'),
    email,
    phone: VALID_PHONE_10_REGEX.test(rawPhone) ? rawPhone : undefined,
    createdAt: firestoreTimestampToIso(raw.createdAt),
    updatedAt: firestoreTimestampToIso(raw.updatedAt),
  };
}

export function serializeAppointmentCreateForFirestore(
  booking: BookingConfirmation,
  timestampSentinel: unknown,
  userId?: string
): Record<string, unknown> {
  const id = sanitizeFirestoreId(booking.id, 'apt');
  const rawRef = (booking.referenceCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  const referenceCode =
    rawRef.length >= 4 && VALID_UPPER_CODE_REGEX.test(rawRef) ? rawRef : 'STP-0000';

  const serviceId = sanitizeFirestoreId(booking.serviceId, 'general-consultation').slice(0, 80);
  const serviceName = clampString(booking.serviceName, 120, 'General Consultation');
  const rawName = clampString(booking.name, 120, 'Pet Parent');
  const name = rawName.length >= 2 ? rawName : 'Pet Parent';
  const cleanPhone = (booking.phone || '').replace(/\D/g, '').slice(0, 10);
  const phone = VALID_PHONE_10_REGEX.test(cleanPhone) ? cleanPhone : '0000000000';
  const date =
    typeof booking.date === 'string' && VALID_DATE_REGEX.test(booking.date.trim())
      ? booking.date.trim()
      : new Date().toISOString().slice(0, 10);
  const time = clampString(booking.time, 32, '09:30 AM');

  const payload: Record<string, unknown> = {
    id,
    referenceCode,
    serviceId,
    serviceName,
    name,
    phone,
    date,
    time,
    status: 'Pending',
    createdAt: timestampSentinel,
    updatedAt: timestampSentinel,
  };

  const resolvedUid = (userId ?? booking.userId ?? '').trim();
  if (resolvedUid && isValidFirestoreId(resolvedUid)) {
    payload.userId = resolvedUid;
  }

  if (typeof booking.email === 'string') {
    const trimmedEmail = booking.email.trim();
    if (trimmedEmail.length >= 5 && trimmedEmail.length <= 160 && VALID_EMAIL_REGEX.test(trimmedEmail)) {
      payload.email = trimmedEmail;
    }
  }

  return payload;
}

export function serializeAppointmentUpdateForFirestore(
  status: AppointmentStatus,
  staffNotes: string | undefined,
  uid: string,
  timestampSentinel: unknown
): Record<string, unknown> {
  const safeStatus: AppointmentStatus = VALID_APPOINTMENT_STATUSES.has(status) ? status : 'Pending';
  const payload: Record<string, unknown> = {
    status: safeStatus,
    updatedBy: clampString(uid, 128, 'admin'),
    updatedAt: timestampSentinel,
  };
  if (staffNotes !== undefined) {
    payload.staffNotes = staffNotes.trim().slice(0, 500);
  }
  return payload;
}

export function sanitizeFirestoreAppointment(
  docId: string,
  raw: Record<string, unknown>
): ClinicAppointmentRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const referenceCode = clampString(raw.referenceCode, 32, docId);
  const name = clampString(raw.name, 120, '');
  const phone = clampString(raw.phone, 20, '');
  if (!name || !phone) return null;

  const rawStatus = raw.status as AppointmentStatus;
  const status: AppointmentStatus = VALID_APPOINTMENT_STATUSES.has(rawStatus)
    ? rawStatus
    : 'Pending';

  return {
    id: clampString(raw.id, 128, docId),
    referenceCode,
    userId: typeof raw.userId === 'string' && raw.userId.trim() ? raw.userId.trim() : undefined,
    serviceId: clampString(raw.serviceId, 80, 'general-consultation') as ServiceId,
    serviceName: clampString(raw.serviceName, 120, 'General Consultation'),
    name,
    phone,
    email: typeof raw.email === 'string' && raw.email.trim() ? raw.email.trim() : undefined,
    date: clampString(raw.date, 16, ''),
    time: clampString(raw.time, 32, ''),
    status,
    staffNotes: typeof raw.staffNotes === 'string' ? raw.staffNotes : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
    createdAt: firestoreTimestampToIso(raw.createdAt),
    updatedAt: raw.updatedAt ? firestoreTimestampToIso(raw.updatedAt) : undefined,
  };
}

export function serializeOrderCreateForFirestore(
  order: PickupOrder,
  timestampSentinel: unknown,
  userId?: string
): Record<string, unknown> {
  const rawOrderId = (order.orderId || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 40);
  const orderId =
    rawOrderId.length >= 4 && VALID_UPPER_CODE_REGEX.test(rawOrderId)
      ? rawOrderId
      : `STP-${Date.now().toString().slice(-4)}-ORDER`;

  const rawName = clampString(order.customerName, 120, 'Customer');
  const customerName = rawName.length >= 2 ? rawName : 'Customer';
  const cleanPhone = (order.customerPhone || '').replace(/\D/g, '').slice(0, 10);
  const customerPhone = VALID_PHONE_10_REGEX.test(cleanPhone) ? cleanPhone : '0000000000';

  const compactItems = (Array.isArray(order.items) ? order.items : [])
    .filter((item) => item && item.product && Number(item.quantity) > 0)
    .slice(0, 50)
    .map(({ product, quantity }) => {
      const entry: Record<string, unknown> = {
        productId: sanitizeFirestoreId(product.id, 'prod'),
        name: clampString(product.name, 160, 'Pet Product'),
        brand: clampString(product.brand, 80, 'Save The Paws'),
        petCategory: product.petCategory === 'cat' ? 'cat' : 'dog',
        unit: clampString(product.unit, 60, 'Standard Pack'),
        price: clampNumber(product.price, 0, 1000000, 0),
        quantity: Math.round(clampNumber(quantity, 1, 99, 1)),
      };
      // Only store lightweight URL/path images (skip base64 data URIs to keep order docs compact)
      if (
        typeof product.image === 'string' &&
        product.image.trim().length > 0 &&
        product.image.length <= 500 &&
        !product.image.startsWith('data:')
      ) {
        entry.image = product.image.trim();
      }
      return entry;
    });

  const computedItemCount = compactItems.reduce((sum, i) => sum + Number(i.quantity || 1), 0);
  const itemCount = Math.round(
    clampNumber(order.totals?.itemCount ?? computedItemCount, 1, 500, Math.max(1, computedItemCount))
  );

  const payload: Record<string, unknown> = {
    id: orderId,
    orderId,
    customerName,
    customerPhone,
    items: compactItems,
    itemCount,
    subtotal: clampNumber(order.totals?.subtotal, 0, 10000000, 0),
    discountAmount: clampNumber(order.totals?.discountAmount, 0, 10000000, 0),
    deliveryFee: clampNumber(order.totals?.deliveryFee, 0, 100000, 0),
    total: clampNumber(order.totals?.total, 0, 10000000, 0),
    status: 'Pending',
    createdAt: timestampSentinel,
    updatedAt: timestampSentinel,
  };

  const resolvedUid = (userId ?? order.userId ?? '').trim();
  if (resolvedUid && isValidFirestoreId(resolvedUid)) {
    payload.userId = resolvedUid;
  }

  if (typeof order.customerEmail === 'string') {
    const trimmedEmail = order.customerEmail.trim();
    if (trimmedEmail.length >= 5 && trimmedEmail.length <= 160 && VALID_EMAIL_REGEX.test(trimmedEmail)) {
      payload.customerEmail = trimmedEmail;
    }
  }

  const appliedPromo = clampString(order.totals?.appliedPromo, 40, '');
  if (appliedPromo) {
    payload.appliedPromo = appliedPromo;
  }

  return payload;
}

export function serializeOrderUpdateForFirestore(
  status: PickupOrderStatus,
  staffNotes: string | undefined,
  uid: string,
  timestampSentinel: unknown
): Record<string, unknown> {
  const safeStatus: PickupOrderStatus = VALID_ORDER_STATUSES.has(status) ? status : 'Pending';
  const payload: Record<string, unknown> = {
    status: safeStatus,
    updatedBy: clampString(uid, 128, 'admin'),
    updatedAt: timestampSentinel,
  };
  if (staffNotes !== undefined) {
    payload.staffNotes = staffNotes.trim().slice(0, 500);
  }
  return payload;
}

export function sanitizeFirestorePickupOrder(
  docId: string,
  raw: Record<string, unknown>
): PickupOrder | null {
  if (!raw || typeof raw !== 'object') return null;
  const orderId = clampString(raw.orderId, 40, docId);
  const customerName = clampString(raw.customerName, 120, '');
  const customerPhone = clampString(raw.customerPhone, 20, '');
  if (!customerName || !customerPhone) return null;

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: CartItem[] = [];
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const quantity = Math.max(1, Math.round(Number(rec.quantity) || 1));
    const petCategory: PetCategory = rec.petCategory === 'cat' ? 'cat' : 'dog';
    const fallbackImg =
      petCategory === 'cat'
        ? '/assets/products/cat-whiskas-ocean-fish.webp'
        : '/assets/products/dog-drools-focus-puppy.webp';
    items.push({
      product: {
        id: clampString(rec.productId, 128, `item-${items.length + 1}`),
        name: clampString(rec.name, 160, 'Pet Product'),
        brand: clampString(rec.brand, 80, 'Save The Paws'),
        petCategory,
        subCategory: 'Dry Food',
        lifeStage: 'all',
        price: clampNumber(rec.price, 0, 1000000, 0),
        unit: clampString(rec.unit, 60, 'Standard Pack'),
        description: '',
        image:
          typeof rec.image === 'string' && rec.image.trim()
            ? normalizeLegacyAssetPath(rec.image.trim())
            : fallbackImg,
        featured: false,
        rating: 4.8,
        reviewsCount: 0,
      },
      quantity,
    });
  }

  const rawStatus = raw.status as PickupOrderStatus;
  const status: PickupOrderStatus = VALID_ORDER_STATUSES.has(rawStatus) ? rawStatus : 'Pending';

  const subtotal = clampNumber(raw.subtotal, 0, 10000000, 0);
  const discountAmount = clampNumber(raw.discountAmount, 0, 10000000, 0);
  const deliveryFee = clampNumber(raw.deliveryFee, 0, 100000, 0);
  const total = clampNumber(raw.total, 0, 10000000, subtotal - discountAmount + deliveryFee);
  const itemCount = Math.max(
    1,
    Math.round(Number(raw.itemCount) || items.reduce((sum, i) => sum + i.quantity, 0) || 1)
  );

  return {
    orderId,
    userId: typeof raw.userId === 'string' && raw.userId.trim() ? raw.userId.trim() : undefined,
    createdAt: firestoreTimestampToIso(raw.createdAt),
    updatedAt: raw.updatedAt ? firestoreTimestampToIso(raw.updatedAt) : undefined,
    customerName,
    customerPhone,
    customerEmail:
      typeof raw.customerEmail === 'string' && raw.customerEmail.trim()
        ? raw.customerEmail.trim()
        : undefined,
    items,
    totals: {
      itemCount,
      subtotal,
      deliveryFee,
      discountAmount,
      total,
      freeDeliveryThreshold: 999,
      remainingForFreeDelivery: 0,
      appliedPromo:
        typeof raw.appliedPromo === 'string' && raw.appliedPromo.trim()
          ? raw.appliedPromo.trim()
          : undefined,
    },
    status,
    staffNotes: typeof raw.staffNotes === 'string' ? raw.staffNotes : undefined,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}
