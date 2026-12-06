import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_PRODUCTS } from '../data/storeData';
import {
  buildOrderStaffReplyWhatsAppUrl,
  buildOrderWhatsAppMessage,
  buildOrderWhatsAppUrl,
  generateUniqueOrderId,
  type PickupOrder,
} from './orders';

test('generateUniqueOrderId creates unique formatted order ids', () => {
  const id1 = generateUniqueOrderId();
  const id2 = generateUniqueOrderId();
  assert.ok(id1.startsWith('STP-'));
  assert.notEqual(id1, id2);
  assert.equal(id1.length >= 12, true);
});

test('buildOrderWhatsAppUrl targets +91 6290449737 with order summary, items, and totals', () => {
  const sampleOrder: PickupOrder = {
    orderId: 'STP-20261203-AB12',
    createdAt: '2026-12-03T10:00:00.000Z',
    customerName: 'Rohan Das',
    customerPhone: '9830011223',
    customerEmail: 'rohan@example.com',
    items: [
      { product: STORE_PRODUCTS[0], quantity: 2 },
    ],
    totals: {
      itemCount: 2,
      subtotal: STORE_PRODUCTS[0].price * 2,
      discountAmount: 100,
      deliveryFee: 0,
      total: Math.max(0, STORE_PRODUCTS[0].price * 2 - 100),
      appliedPromo: 'PAWS100',
      freeDeliveryThreshold: 1499,
      remainingForFreeDelivery: 0,
    },
    status: 'Pending',
  };

  const msg = buildOrderWhatsAppMessage(sampleOrder);
  assert.ok(msg.includes('STP-20261203-AB12'));
  assert.ok(msg.includes('Rohan Das'));
  assert.ok(msg.includes('Mobile: 9830011223'));
  assert.ok(msg.includes(STORE_PRODUCTS[0].name));
  assert.ok(msg.includes('PAWS100'));

  const url = buildOrderWhatsAppUrl(sampleOrder);
  assert.ok(url.startsWith('https://wa.me/916290449737?text='));
  assert.ok(decodeURIComponent(url).includes('STP-20261203-AB12'));

  const replyUrl = buildOrderStaffReplyWhatsAppUrl(sampleOrder);
  assert.ok(replyUrl.startsWith('https://wa.me/919830011223?text='));
  assert.ok(decodeURIComponent(replyUrl).includes('Rohan Das'));
});
