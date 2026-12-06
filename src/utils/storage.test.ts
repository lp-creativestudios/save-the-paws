import test from 'node:test';
import assert from 'node:assert/strict';
import { CLINIC_SERVICES } from '../data/clinicData';
import { DEFAULT_COUPONS } from '../data/promotions';
import { STORE_PRODUCTS } from '../data/storeData';
import { createBookingConfirmation, validateBookingForm } from './booking';
import { addToCart, calculateCartTotals, sanitizeStoredProducts } from './cart';
import { validateOfferDates } from './offers';
import {
  isSafeImageUrl,
  sanitizeImageUrl,
  sanitizeStoredCart,
  sanitizeStoredCoupons,
  sanitizeStoredOrders,
  sanitizeStoredServices,
} from './storage';

test('isSafeImageUrl and sanitizeImageUrl block unsafe schemes and SVG data URIs while allowing valid images', () => {
  assert.equal(isSafeImageUrl('/assets/products/dog-drools-focus-puppy.png'), true);
  assert.equal(isSafeImageUrl('https://example.com/photo.jpg'), true);
  assert.equal(
    isSafeImageUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),
    true
  );

  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
  assert.equal(isSafeImageUrl('//evil.example.com/img.png'), false);
  assert.equal(isSafeImageUrl(''), false);

  const fallback = '/assets/products/dog-drools-focus-puppy.webp';
  assert.equal(sanitizeImageUrl('javascript:alert(1)', fallback), fallback);
  assert.equal(sanitizeImageUrl('https://images.unsplash.com/photo-123', fallback), fallback);
  assert.equal(
    sanitizeImageUrl('/assets/aistudio/Grooming_73e02d94.png', fallback),
    '/assets/aistudio/Grooming_73e02d94.webp'
  );
  assert.equal(
    sanitizeImageUrl('/assets/products/cat-sheba-tuna-pouch.png', fallback),
    '/assets/products/cat-sheba-tuna-pouch.webp'
  );
  assert.equal(
    sanitizeImageUrl('/src/assets/images/founder_portrait_1795530985625.jpg', fallback),
    '/assets/founder-portrait.webp'
  );
});

test('sanitizeStoredProducts drops unsafe product image schemes', () => {
  const result = sanitizeStoredProducts(
    [
      {
        ...STORE_PRODUCTS[0],
        image: 'javascript:alert(1)',
        images: ['data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='],
      },
    ],
    STORE_PRODUCTS
  );
  assert.equal(result[0].image, STORE_PRODUCTS[0].image);
  assert.deepEqual(result[0].images, [STORE_PRODUCTS[0].image]);
});

test('sanitizeStoredCart, sanitizeStoredServices, sanitizeStoredCoupons, and sanitizeStoredOrders reject malformed entries', () => {
  const validCart = sanitizeStoredCart([
    { product: STORE_PRODUCTS[0], quantity: 2 },
    { product: { id: 'bad', name: 'Broken', price: -10 }, quantity: 1 },
    { product: null, quantity: 3 },
    { product: STORE_PRODUCTS[1], quantity: 0 },
  ]);
  assert.equal(validCart.length, 1);
  assert.equal(validCart[0].quantity, 2);

  const validServices = sanitizeStoredServices(
    [
      { ...CLINIC_SERVICES[0], name: 'Updated Vet Checkup', image: 'javascript:evil()' },
      { id: 'unknown-service', name: 'Invalid' },
    ],
    CLINIC_SERVICES
  );
  assert.equal(validServices.length, 1);
  assert.equal(validServices[0].name, 'Updated Vet Checkup');
  assert.equal(validServices[0].image, CLINIC_SERVICES[0].image);

  const validCoupons = sanitizeStoredCoupons(
    [
      { id: 'c1', code: '  paws20 ', discountType: 'percent', value: 20, minSubtotal: 500, active: true },
      { id: 'c2', code: 'PAWS20', discountType: 'flat', value: 50, minSubtotal: 0, active: true },
      { id: 'c3', code: '', discountType: 'flat', value: 50, minSubtotal: 0, active: true },
    ],
    DEFAULT_COUPONS
  );
  assert.equal(validCoupons.length, 1);
  assert.equal(validCoupons[0].code, 'PAWS20');

  const validOrders = sanitizeStoredOrders([
    {
      orderId: 'STP-1234-ABCDE',
      createdAt: '2026-11-29T10:00:00.000Z',
      customerName: 'Aritra',
      customerPhone: '9804442232',
      items: [{ product: STORE_PRODUCTS[0], quantity: 1 }],
      totals: { itemCount: 1, subtotal: 500, deliveryFee: 0, discountAmount: 0, total: 500 },
      status: 'Ready for Pickup',
    },
    { orderId: '', customerName: 'Missing' },
  ]);
  assert.equal(validOrders.length, 1);
  assert.equal(validOrders[0].orderId, 'STP-1234-ABCDE');
});

test('calculateCartTotals charges zero delivery fee for store pickup orders under free-delivery threshold', () => {
  const smallItem = STORE_PRODUCTS.find((p) => p.price < 500)!;
  const cart = addToCart([], smallItem);

  const deliveryTotals = calculateCartTotals(cart, '', DEFAULT_COUPONS, 'delivery');
  assert.equal(deliveryTotals.deliveryFee, 60);
  assert.equal(deliveryTotals.total, smallItem.price + 60);

  const pickupTotals = calculateCartTotals(cart, '', DEFAULT_COUPONS, 'pickup');
  assert.equal(pickupTotals.deliveryFee, 0);
  assert.equal(pickupTotals.total, smallItem.price);
  assert.equal(pickupTotals.remainingForFreeDelivery, 0);
});

test('booking validation and confirmation use updated custom clinic service names', () => {
  const customServices = CLINIC_SERVICES.map((svc) =>
    svc.id === 'grooming' ? { ...svc, name: 'Herbal Spa & Grooming' } : svc
  );

  const input = {
    service: 'grooming' as const,
    name: 'Rituparna Sen',
    phone: '9804442232',
    email: '',
    date: '2026-12-10',
    time: '10:30 AM',
  };

  const validation = validateBookingForm(input, '2026-11-29', customServices);
  assert.equal(validation.valid, true);

  const confirmation = createBookingConfirmation(input, customServices);
  assert.equal(confirmation.serviceName, 'Herbal Spa & Grooming');
});

test('validateOfferDates rejects inverted or equal schedules and accepts valid windows', () => {
  assert.ok(validateOfferDates('2026-12-05T10:00', '2026-12-04T10:00'));
  assert.ok(validateOfferDates('2026-12-05T10:00', '2026-12-05T10:00'));
  assert.equal(validateOfferDates('2026-12-05T10:00', '2026-12-06T10:00'), null);
});
