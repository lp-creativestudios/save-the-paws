import type { StoreProduct } from '../data/storeData';
import { isSafeImageUrl } from './storage';

export interface DiscountOffer {
  id: string;
  name: string;
  description: string;
  discountPercent: number;
  productIds: string[];
  image: string;
  validFrom: string; // ISO local datetime format YYYY-MM-DDTHH:mm
  validTo: string;   // ISO local datetime format YYYY-MM-DDTHH:mm
  isActive: boolean;
}

export type OfferPhase = 'upcoming' | 'active' | 'expired' | 'inactive';

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

export function toDatetimeLocalString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function createDefaultOffers(nowMs = Date.now()): DiscountOffer[] {
  const start = new Date(nowMs - 60 * 60 * 1000); // Started 1 hour ago
  const end = new Date(nowMs + 5 * 24 * 60 * 60 * 1000); // Ends in 5 days
  return [
    {
      id: 'default-pet-care-offer',
      name: 'Save The Paws Vet-Curated Nutrition Week',
      description:
        'Flat 15% savings on select puppy growth kibbles, adult cat ocean fish favorites, and oral dental treats for Santoshpur pet parents.',
      discountPercent: 15,
      productIds: [
        'drools-puppy-chicken-egg',
        'farmina-nd-puppy-chicken',
        'whiskas-ocean-fish-adult',
        'pedigree-dentastix-large',
      ],
      image: '/assets/aistudio/Grooming_73e02d94.webp',
      validFrom: toDatetimeLocalString(start),
      validTo: toDatetimeLocalString(end),
      isActive: true,
    },
  ];
}

export function getOfferPhase(
  offer: DiscountOffer,
  nowMs = Date.now()
): OfferPhase {
  if (!offer.isActive) return 'inactive';
  const fromMs = Date.parse(offer.validFrom);
  const toMs = Date.parse(offer.validTo);

  if (Number.isFinite(fromMs) && nowMs < fromMs) {
    return 'upcoming';
  }
  if (Number.isFinite(toMs) && nowMs >= toMs) {
    return 'expired';
  }
  return 'active';
}

export function getCountdownParts(
  targetMs: number,
  nowMs = Date.now()
): CountdownParts {
  const diff = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds, totalMs: diff };
}

export function selectPopupOffer(
  offers: DiscountOffer[],
  nowMs = Date.now()
): DiscountOffer | null {
  const activeOffer = offers.find((o) => getOfferPhase(o, nowMs) === 'active');
  if (activeOffer) return activeOffer;

  const upcomingOffer = offers.find(
    (o) => getOfferPhase(o, nowMs) === 'upcoming'
  );
  return upcomingOffer || null;
}

export function sanitizeStoredOffers(raw: unknown): DiscountOffer[] {
  if (!Array.isArray(raw)) return createDefaultOffers();
  const now = Date.now();
  const fallbackFrom = toDatetimeLocalString(new Date(now));
  const fallbackTo = toDatetimeLocalString(new Date(now + 7 * 86400000));

  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const legacyDesc =
        typeof item.description === 'string'
          ? item.description
          : typeof item.details === 'string'
            ? item.details
            : '';
      const rawPct = Number(item.discountPercent);
      const discountPercent = Number.isFinite(rawPct)
        ? Math.min(90, Math.max(1, Math.round(rawPct)))
        : 15;

      return {
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id
            : `offer-${now}-${idx}`,
        name: typeof item.name === 'string' ? item.name : 'Special Offer',
        description: legacyDesc,
        discountPercent,
        productIds: Array.isArray(item.productIds)
          ? item.productIds.filter((id): id is string => typeof id === 'string')
          : [],
        image: isSafeImageUrl(item.image) ? item.image.trim() : '',
        validFrom:
          typeof item.validFrom === 'string' && item.validFrom
            ? item.validFrom
            : fallbackFrom,
        validTo:
          typeof item.validTo === 'string' && item.validTo
            ? item.validTo
            : fallbackTo,
        isActive: typeof item.isActive === 'boolean' ? item.isActive : true,
      };
    });
}

export function getOfferDismissSignature(offer: DiscountOffer): string {
  const ids = Array.isArray(offer.productIds) ? offer.productIds : [];
  return `${offer.id}::${offer.name ?? ''}::${offer.discountPercent}::${offer.validFrom ?? ''}::${offer.validTo ?? ''}::${ids.join(',')}`;
}

export function getBestActiveOfferForProduct(
  productId: string,
  offers: DiscountOffer[],
  nowMs = Date.now()
): DiscountOffer | null {
  let best: DiscountOffer | null = null;
  for (const offer of offers) {
    if (getOfferPhase(offer, nowMs) !== 'active') continue;
    if (!Array.isArray(offer.productIds) || !offer.productIds.includes(productId)) continue;
    if (!best || offer.discountPercent > best.discountPercent) {
      best = offer;
    }
  }
  return best;
}

export function applyActiveOfferToResolvedProduct(
  resolvedProduct: StoreProduct,
  baseProductId: string,
  offers: DiscountOffer[],
  nowMs = Date.now()
): { product: StoreProduct; appliedOffer: DiscountOffer | null } {
  const activeOffer = getBestActiveOfferForProduct(baseProductId, offers, nowMs);
  if (!activeOffer || activeOffer.discountPercent <= 0) {
    return { product: resolvedProduct, appliedOffer: null };
  }

  const pct = Math.min(90, Math.max(1, activeOffer.discountPercent));
  const discountedPrice = Math.max(
    1,
    Math.round(resolvedProduct.price * (1 - pct / 100))
  );
  const previousOriginal =
    resolvedProduct.originalPrice &&
    resolvedProduct.originalPrice > resolvedProduct.price
      ? resolvedProduct.originalPrice
      : resolvedProduct.price;

  return {
    product: {
      ...resolvedProduct,
      price: discountedPrice,
      originalPrice: previousOriginal,
    },
    appliedOffer: activeOffer,
  };
}

export function validateOfferDates(validFrom: string, validTo: string): string | null {
  const fromMs = Date.parse(validFrom);
  const toMs = Date.parse(validTo);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    return 'Please select valid start and end dates for this offer.';
  }
  if (toMs <= fromMs) {
    return 'Offer end date ("Valid To") must be later than the start date ("Valid From").';
  }
  return null;
}
