import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_PRODUCTS } from '../data/storeData';
import { DEFAULT_COUPONS, type CouponCode, type PromoOffer } from '../data/promotions';
import { addToCart, calculateCartTotals } from './cart';
import {
  applyDiscountPercentToPrice,
  getFeaturedPopupOffer,
  getOfferCountdownTarget,
  getOfferPhase,
  resolveProductWithLiveOffers,
} from './promotions';

test('offer phase and real-time countdown distinguish upcoming, live, expired, and inactive offers', () => {
  const baseNow = new Date('2026-11-29T12:00:00Z').getTime();

  const upcomingOffer: PromoOffer = {
    id: 'o1',
    name: 'Weekend Deal',
    discountPercent: 20,
    details: 'Flat 20% off',
    productIds: [STORE_PRODUCTS[0].id],
    validFrom: new Date(baseNow + 2 * 3600 * 1000 + 30 * 1000).toISOString(),
    validTo: new Date(baseNow + 26 * 3600 * 1000).toISOString(),
    active: true,
  };

  assert.equal(getOfferPhase(upcomingOffer, baseNow), 'upcoming');
  const startCountdown = getOfferCountdownTarget(upcomingOffer, baseNow);
  assert.equal(startCountdown.mode, 'starts');
  assert.equal(startCountdown.parts?.hours, 2);
  assert.equal(startCountdown.parts?.seconds, 30);

  const liveOffer: PromoOffer = {
    ...upcomingOffer,
    validFrom: new Date(baseNow - 3600 * 1000).toISOString(),
    validTo: new Date(baseNow + (1 * 86400 + 3 * 3600 + 15 * 60 + 45) * 1000).toISOString(),
  };

  assert.equal(getOfferPhase(liveOffer, baseNow), 'live');
  const endCountdown = getOfferCountdownTarget(liveOffer, baseNow);
  assert.equal(endCountdown.mode, 'ends');
  assert.equal(endCountdown.parts?.days, 1);
  assert.equal(endCountdown.parts?.hours, 3);
  assert.equal(endCountdown.parts?.minutes, 15);
  assert.equal(endCountdown.parts?.seconds, 45);

  const expiredOffer: PromoOffer = {
    ...liveOffer,
    validTo: new Date(baseNow - 1000).toISOString(),
  };
  assert.equal(getOfferPhase(expiredOffer, baseNow), 'expired');
  assert.equal(getFeaturedPopupOffer([expiredOffer], baseNow), null);
  assert.equal(getFeaturedPopupOffer([expiredOffer, upcomingOffer, liveOffer], baseNow)?.id, liveOffer.id);
});

test('applyDiscountPercentToPrice and resolveProductWithLiveOffers compute accurate product and offer discounts', () => {
  const discounted = applyDiscountPercentToPrice(1000, 1000, 25);
  assert.equal(discounted.price, 750);
  assert.equal(discounted.originalPrice, 1000);
  assert.equal(discounted.discountPercent, 25);

  const baseNow = new Date('2026-11-29T12:00:00Z').getTime();
  const liveOffer: PromoOffer = {
    id: 'offer-20',
    name: 'Flash 20%',
    discountPercent: 20,
    details: '20% off selected',
    productIds: [STORE_PRODUCTS[0].id],
    validFrom: new Date(baseNow - 60000).toISOString(),
    validTo: new Date(baseNow + 60000).toISOString(),
    active: true,
  };

  const product = {
    ...STORE_PRODUCTS[0],
    price: 1000,
    originalPrice: 1200,
    variants: [
      { id: 'v1', unit: '1 kg', price: 400, originalPrice: 500 },
      { id: 'v2', unit: '4 kg', price: 1000, originalPrice: 1200 },
    ],
  };

  const resolved = resolveProductWithLiveOffers(product, [liveOffer], baseNow);
  assert.equal(resolved.discountPercent, 20);
  assert.equal(resolved.price, 960);
  assert.equal(resolved.originalPrice, 1200);
  assert.equal(resolved.variants?.[0].price, 400);
  assert.equal(resolved.variants?.[1].price, 960);
});

test('calculateCartTotals respects Admin active/inactive custom CouponCodes', () => {
  const dogFood = { ...STORE_PRODUCTS[0], price: 1000 };
  const cart = addToCart([], dogFood);

  const customCoupons: CouponCode[] = [
    ...DEFAULT_COUPONS.map((c) =>
      c.code === 'SAVE10' ? { ...c, active: false } : c
    ),
    {
      id: 'c-custom',
      code: 'PUPPY25',
      discountType: 'percent',
      value: 25,
      minSubtotal: 800,
      active: true,
    },
  ];

  const disabledResult = calculateCartTotals(cart, 'SAVE10', customCoupons);
  assert.equal(disabledResult.discountAmount, 0);
  assert.ok(disabledResult.promoError?.includes('inactive'));

  const customResult = calculateCartTotals(cart, 'puppy25', customCoupons);
  assert.equal(customResult.discountAmount, 250);
  assert.equal(customResult.total, 750);
  assert.ok(customResult.appliedPromo?.includes('PUPPY25'));
});
