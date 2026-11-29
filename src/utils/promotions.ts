import type { StoreProduct } from '../data/storeData';
import type { PromoOffer } from '../data/promotions';

export type OfferPhase = 'inactive' | 'upcoming' | 'live' | 'expired';

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

export function parseDateTimeMs(value: string | undefined): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getOfferPhase(offer: PromoOffer, nowMs = Date.now()): OfferPhase {
  if (!offer.active) return 'inactive';
  const startMs = parseDateTimeMs(offer.validFrom);
  const endMs = parseDateTimeMs(offer.validTo);

  if (startMs !== null && nowMs < startMs) return 'upcoming';
  if (endMs !== null && nowMs > endMs) return 'expired';
  return 'live';
}

export function getOfferCountdownParts(
  targetMs: number,
  nowMs = Date.now()
): CountdownParts {
  const totalMs = Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.floor(totalMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds, totalMs };
}

export function getOfferCountdownTarget(
  offer: PromoOffer,
  nowMs = Date.now()
): { mode: 'starts' | 'ends' | null; targetMs: number | null; parts: CountdownParts | null } {
  const phase = getOfferPhase(offer, nowMs);
  if (phase === 'upcoming') {
    const startMs = parseDateTimeMs(offer.validFrom);
    if (startMs === null) return { mode: null, targetMs: null, parts: null };
    return {
      mode: 'starts',
      targetMs: startMs,
      parts: getOfferCountdownParts(startMs, nowMs),
    };
  }
  if (phase === 'live') {
    const endMs = parseDateTimeMs(offer.validTo);
    if (endMs === null) return { mode: null, targetMs: null, parts: null };
    return {
      mode: 'ends',
      targetMs: endMs,
      parts: getOfferCountdownParts(endMs, nowMs),
    };
  }
  return { mode: null, targetMs: null, parts: null };
}

export function getFeaturedPopupOffer(
  offers: PromoOffer[],
  nowMs = Date.now()
): PromoOffer | null {
  const activeOffers = offers.filter((o) => {
    const phase = getOfferPhase(o, nowMs);
    return phase === 'live' || phase === 'upcoming';
  });
  if (activeOffers.length === 0) return null;

  const liveOffer = activeOffers.find((o) => getOfferPhase(o, nowMs) === 'live');
  return liveOffer ?? activeOffers[0];
}

export function applyDiscountPercentToPrice(
  currentPrice: number,
  currentOriginalPrice: number | undefined,
  discountPercent: number
): { price: number; originalPrice?: number; discountPercent: number } {
  const clamped = Math.max(0, Math.min(90, Math.round(discountPercent)));
  if (clamped <= 0) {
    const restoredPrice =
      currentOriginalPrice && currentOriginalPrice > currentPrice
        ? currentOriginalPrice
        : currentPrice;
    return {
      price: restoredPrice,
      originalPrice:
        currentOriginalPrice && currentOriginalPrice > restoredPrice
          ? currentOriginalPrice
          : undefined,
      discountPercent: 0,
    };
  }

  const baseMrp = Math.max(currentOriginalPrice || currentPrice, currentPrice);
  const discounted = Math.max(1, Math.round(baseMrp * (1 - clamped / 100)));
  return {
    price: discounted,
    originalPrice: baseMrp,
    discountPercent: clamped,
  };
}

export function getEffectiveProductDiscount(
  product: StoreProduct,
  offers: PromoOffer[],
  nowMs = Date.now()
): { discountPercent: number; matchingOffer: PromoOffer | null } {
  const productDiscount = Math.max(0, product.discountPercent || 0);
  let bestOffer: PromoOffer | null = null;
  let bestOfferDiscount = 0;

  for (const offer of offers) {
    if (getOfferPhase(offer, nowMs) !== 'live') continue;
    if (!offer.productIds.includes(product.id)) continue;
    if (offer.discountPercent > bestOfferDiscount) {
      bestOfferDiscount = offer.discountPercent;
      bestOffer = offer;
    }
  }

  if (bestOfferDiscount > productDiscount) {
    return { discountPercent: bestOfferDiscount, matchingOffer: bestOffer };
  }
  return { discountPercent: productDiscount, matchingOffer: bestOffer };
}

export function resolveProductWithLiveOffers(
  product: StoreProduct,
  offers: PromoOffer[],
  nowMs = Date.now()
): StoreProduct {
  const { discountPercent: bestDiscount } = getEffectiveProductDiscount(
    product,
    offers,
    nowMs
  );
  const storedDiscount = Math.max(0, product.discountPercent || 0);

  if (bestDiscount <= storedDiscount) {
    return product;
  }

  const applyOfferPrice = (price: number, originalPrice?: number) => {
    const baseMrp = Math.max(originalPrice || price, price);
    const nextPrice = Math.max(1, Math.round(baseMrp * (1 - bestDiscount / 100)));
    return { price: nextPrice, originalPrice: baseMrp };
  };

  const leadPrices = applyOfferPrice(product.price, product.originalPrice);
  const nextVariants = product.variants?.map((variant) => {
    const vp = applyOfferPrice(variant.price, variant.originalPrice);
    return {
      ...variant,
      price: vp.price,
      originalPrice: vp.originalPrice,
    };
  });

  return {
    ...product,
    price: leadPrices.price,
    originalPrice: leadPrices.originalPrice,
    discountPercent: bestDiscount,
    ...(nextVariants ? { variants: nextVariants } : {}),
  };
}
