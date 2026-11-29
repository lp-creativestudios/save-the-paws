import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_PRODUCTS } from '../data/storeData';
import {
  applyActiveOfferToResolvedProduct,
  getCountdownParts,
  getOfferPhase,
  sanitizeStoredOffers,
  selectPopupOffer,
  toDatetimeLocalString,
  type DiscountOffer,
} from './offers';

const baseOffer: DiscountOffer = {
  id: 'offer-test-1',
  name: 'Flash Weekend Sale',
  description: '25% off select packs',
  discountPercent: 25,
  productIds: [STORE_PRODUCTS[0].id],
  image: '/assets/aistudio/Hero_Banner_1635dacb.png',
  validFrom: '2026-11-29T10:00',
  validTo: '2026-11-30T10:00',
  isActive: true,
};

test('getOfferPhase classifies upcoming, active, expired, and inactive offers accurately', () => {
  const beforeStart = Date.parse('2026-11-29T09:30');
  const duringOffer = Date.parse('2026-11-29T15:00');
  const afterEnd = Date.parse('2026-11-30T10:05');

  assert.equal(getOfferPhase(baseOffer, beforeStart), 'upcoming');
  assert.equal(getOfferPhase(baseOffer, duringOffer), 'active');
  assert.equal(getOfferPhase(baseOffer, afterEnd), 'expired');
  assert.equal(
    getOfferPhase({ ...baseOffer, isActive: false }, duringOffer),
    'inactive'
  );
});

test('getCountdownParts returns accurate days, hours, minutes, seconds and clamps at 0', () => {
  const now = Date.parse('2026-11-29T08:00:00');
  const target = now + (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000;
  const parts = getCountdownParts(target, now);

  assert.equal(parts.days, 2);
  assert.equal(parts.hours, 3);
  assert.equal(parts.minutes, 4);
  assert.equal(parts.seconds, 5);

  const expired = getCountdownParts(now - 5000, now);
  assert.equal(expired.days, 0);
  assert.equal(expired.hours, 0);
  assert.equal(expired.minutes, 0);
  assert.equal(expired.seconds, 0);
  assert.equal(expired.totalMs, 0);
});

test('selectPopupOffer prioritizes active offers over upcoming and ignores expired/inactive offers', () => {
  const now = Date.parse('2026-11-29T12:00');
  const expiredOffer: DiscountOffer = {
    ...baseOffer,
    id: 'expired',
    validFrom: '2026-11-20T00:00',
    validTo: '2026-11-25T00:00',
  };
  const upcomingOffer: DiscountOffer = {
    ...baseOffer,
    id: 'upcoming',
    validFrom: '2026-12-01T00:00',
    validTo: '2026-12-03T00:00',
  };

  assert.equal(
    selectPopupOffer([expiredOffer, upcomingOffer, baseOffer], now)?.id,
    baseOffer.id
  );
  assert.equal(
    selectPopupOffer([expiredOffer, upcomingOffer], now)?.id,
    upcomingOffer.id
  );
  assert.equal(selectPopupOffer([expiredOffer], now), null);
});

test('applyActiveOfferToResolvedProduct discounts targeted products only while offer is active', () => {
  const prod = STORE_PRODUCTS[0];
  const otherProd = STORE_PRODUCTS[1];
  const duringOffer = Date.parse('2026-11-29T15:00');
  const beforeOffer = Date.parse('2026-11-29T08:00');

  const discounted = applyActiveOfferToResolvedProduct(
    prod,
    prod.id,
    [baseOffer],
    duringOffer
  );
  assert.equal(discounted.appliedOffer?.id, baseOffer.id);
  assert.equal(discounted.product.price, Math.round(prod.price * 0.75));
  assert.ok((discounted.product.originalPrice ?? 0) >= prod.price);

  const notYetActive = applyActiveOfferToResolvedProduct(
    prod,
    prod.id,
    [baseOffer],
    beforeOffer
  );
  assert.equal(notYetActive.appliedOffer, null);
  assert.equal(notYetActive.product.price, prod.price);

  const untargeted = applyActiveOfferToResolvedProduct(
    otherProd,
    otherProd.id,
    [baseOffer],
    duringOffer
  );
  assert.equal(untargeted.appliedOffer, null);
  assert.equal(untargeted.product.price, otherProd.price);

  const localStr = toDatetimeLocalString(new Date('2026-11-29T12:05:00'));
  assert.match(localStr, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
});

test('sanitizeStoredOffers fills missing fields safely from legacy or partial stored objects', () => {
  const cleaned = sanitizeStoredOffers([
    {
      id: 'legacy-1',
      name: 'Legacy Weekend Deal',
      details: 'Migrated details copy',
      discountPercent: 20,
    },
    {
      name: undefined,
      description: undefined,
      productIds: null,
    },
  ]);

  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].description, 'Migrated details copy');
  assert.deepEqual(cleaned[0].productIds, []);
  assert.equal(cleaned[0].image, '');
  assert.equal(cleaned[1].name, 'Special Offer');
  assert.equal(cleaned[1].description, '');
  assert.deepEqual(cleaned[1].productIds, []);
});
