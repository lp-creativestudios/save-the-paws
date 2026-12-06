import assert from 'node:assert/strict';
import test from 'node:test';
import { CLINIC_SERVICES } from '../data/clinicData';
import { DEFAULT_COUPONS } from '../data/promotions';
import { STORE_PRODUCTS, type StoreProduct } from '../data/storeData';
import { createDefaultOffers } from './offers';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  canRevokeAdmin,
  emailToAdminDocId,
  isValidAdminEmail,
  isValidFirestoreId,
  mergeFirestoreCoupons,
  mergeFirestoreOffers,
  mergeFirestoreProducts,
  mergeFirestoreServices,
  sanitizeFirestoreAppointment,
  sanitizeFirestoreCustomerProfile,
  sanitizeFirestoreId,
  sanitizeFirestorePickupOrder,
  serializeAdminLogForFirestore,
  serializeAppointmentCreateForFirestore,
  serializeAppointmentUpdateForFirestore,
  serializeCouponForFirestore,
  serializeCustomerProfileCreateForFirestore,
  serializeCustomerProfileUpdateForFirestore,
  serializeOfferForFirestore,
  serializeOrderCreateForFirestore,
  serializeOrderUpdateForFirestore,
  serializeProductForFirestore,
  serializeServiceForFirestore,
  type AdminMemberRecord,
  type FirestoreProductDoc,
} from './firebaseModels';

test('emailToAdminDocId produces deterministic Firestore-safe IDs matching security rules', () => {
  assert.equal(emailToAdminDocId(BOOTSTRAP_ADMIN_EMAIL), 'lopamudra_biswas24_gmail_com');
  assert.equal(emailToAdminDocId('  Client.Owner+Pets@Example.COM '), 'client_owner_pets_example_com');
  assert.equal(isValidFirestoreId(emailToAdminDocId(BOOTSTRAP_ADMIN_EMAIL)), true);
});

test('isValidAdminEmail and sanitizeFirestoreId reject malformed inputs', () => {
  assert.equal(isValidAdminEmail('owner@savethepaws.in'), true);
  assert.equal(isValidAdminEmail('not-an-email'), false);
  assert.equal(isValidAdminEmail('a@b'), false);
  assert.equal(isValidFirestoreId('../../etc/passwd'), false);
  assert.equal(isValidFirestoreId('valid_id-123'), true);
  assert.equal(isValidFirestoreId(sanitizeFirestoreId('  Weird / ID! 123  ')), true);
});

test('serializeProductForFirestore enforces schema whitelist, bounds, and clean optional fields', () => {
  const sample = STORE_PRODUCTS[0];
  const serialized = serializeProductForFirestore(
    {
      ...sample,
      name: '  ' + 'X'.repeat(220),
      price: -50,
      rating: 9,
      reviewsCount: -3,
      images: Array.from({ length: 15 }, (_, idx) => `/assets/img-${idx}.png`),
    },
    'uid-admin-1',
    'SERVER_TIMESTAMP',
    false
  );

  assert.equal((serialized.name as string).length, 160);
  assert.equal(serialized.price, 1);
  assert.equal(serialized.rating, 5);
  assert.equal(serialized.reviewsCount, 0);
  assert.equal((serialized.images as string[]).length, 2);
  assert.equal(serialized.deleted, false);
  assert.equal(serialized.use3dMockup, true);
  assert.equal(serialized.updatedBy, 'uid-admin-1');
  assert.equal(serialized.updatedAt, 'SERVER_TIMESTAMP');

  const serialized2dOnly = serializeProductForFirestore(
    { ...sample, use3dMockup: false },
    'uid-admin-1',
    'SERVER_TIMESTAMP',
    false
  );
  assert.equal(serialized2dOnly.use3dMockup, false);

  // Every built-in product in STORE_PRODUCTS must serialize preserving exact enums
  for (const prod of STORE_PRODUCTS) {
    const out = serializeProductForFirestore(prod, 'uid-admin-1', 'TS', false);
    assert.equal(out.id, prod.id);
    assert.equal(out.petCategory, prod.petCategory);
    assert.equal(out.subCategory, prod.subCategory);
    assert.equal(out.lifeStage, prod.lifeStage);
  }
});

test('serializeCouponForFirestore preserves active flag and supports percent, flat, and free-delivery', () => {
  const freeDelivery = serializeCouponForFirestore(
    {
      id: 'coupon-free',
      code: ' free ship! ',
      discountType: 'free-delivery',
      value: 999,
      minSubtotal: 1000,
      active: true,
      description: 'Complimentary delivery',
    },
    'uid-1',
    'TS'
  );
  assert.equal(freeDelivery.code, 'FREESHIP');
  assert.equal(freeDelivery.discountType, 'free-delivery');
  assert.equal(freeDelivery.value, 0);
  assert.equal(freeDelivery.active, true);
  assert.equal('isActive' in freeDelivery, false);

  for (const coupon of DEFAULT_COUPONS) {
    const out = serializeCouponForFirestore(coupon, 'uid-1', 'TS');
    assert.equal(typeof out.active, 'boolean');
    assert.equal(out.id, coupon.id);
  }
});

test('serializeServiceForFirestore, serializeOfferForFirestore, and serializeAdminLogForFirestore enforce bounds', () => {
  const serviceOut = serializeServiceForFirestore(CLINIC_SERVICES[0], 'uid-1', 'TS');
  assert.equal(serviceOut.id, CLINIC_SERVICES[0].id);
  assert.equal(serviceOut.updatedBy, 'uid-1');

  const offerOut = serializeOfferForFirestore(
    { ...createDefaultOffers()[0], discountPercent: 150 },
    'uid-1',
    'TS'
  );
  assert.equal(offerOut.discountPercent, 90);
  assert.equal(offerOut.updatedBy, 'uid-1');

  const logOut = serializeAdminLogForFirestore(
    {
      id: 'log-1',
      timestamp: '2026-12-01T10:00:00.000Z',
      actor: BOOTSTRAP_ADMIN_EMAIL,
      category: 'product',
      action: 'update',
      severity: 'info',
      target: 'Royal Canin',
      details: 'Updated price',
    },
    'uid-1',
    'TS'
  );
  assert.equal(logOut.action, 'UPDATE');
  assert.equal(logOut.createdBy, 'uid-1');
});

test('mergeFirestoreProducts preserves all 46 built-in products, applies overrides, adds custom, and respects soft-delete tombstones', () => {
  assert.equal(STORE_PRODUCTS.length, 46);

  // Empty remote falls back to all 46 built-ins untouched
  assert.equal(mergeFirestoreProducts(STORE_PRODUCTS, []).length, 46);

  const editedFirst: FirestoreProductDoc = {
    ...STORE_PRODUCTS[0],
    price: 999,
    image: '/assets/products/dog-drools-focus-puppy.png',
    images: ['/assets/products/dog-drools-focus-puppy.png'],
    variants: [
      {
        id: 'pack-1',
        unit: '4 kg',
        price: 999,
        image: '/assets/products/dog-pedigree-dentastix.png',
      },
    ],
    deleted: false,
    updatedBy: 'uid-1',
  };
  const deletedSecond: FirestoreProductDoc = {
    ...STORE_PRODUCTS[1],
    deleted: true,
    updatedBy: 'uid-1',
  };
  const customProduct: StoreProduct = {
    ...STORE_PRODUCTS[0],
    id: 'custom-prod-777',
    name: 'Clinic Special Puppy Kit',
    price: 1299,
  };

  const merged = mergeFirestoreProducts(STORE_PRODUCTS, [
    editedFirst,
    deletedSecond,
    { ...customProduct, deleted: false },
  ]);

  // 46 built-ins - 1 soft-deleted + 1 custom = 46 total
  assert.equal(merged.length, 46);
  assert.equal(merged[0].id, 'custom-prod-777');
  const mergedFirst = merged.find((p) => p.id === STORE_PRODUCTS[0].id);
  assert.equal(mergedFirst?.price, 999);
  assert.equal(mergedFirst?.image, '/assets/products/dog-drools-focus-puppy.webp');
  assert.deepEqual(mergedFirst?.images, ['/assets/products/dog-drools-focus-puppy.webp']);
  assert.equal(mergedFirst?.variants?.[0]?.image, '/assets/products/dog-pedigree-dentastix.webp');
  assert.equal(merged.some((p) => p.id === STORE_PRODUCTS[1].id), false);
});

test('mergeFirestoreServices, mergeFirestoreOffers, and mergeFirestoreCoupons fall back safely when remote is empty', () => {
  const offers = createDefaultOffers();
  assert.equal(mergeFirestoreServices(CLINIC_SERVICES, []).length, CLINIC_SERVICES.length);
  assert.equal(mergeFirestoreOffers(offers, [], false).length, offers.length);
  assert.equal(mergeFirestoreOffers(offers, [], true).length, offers.length);
  assert.equal(mergeFirestoreCoupons(DEFAULT_COUPONS, [], false).length, DEFAULT_COUPONS.length);
});

test('canRevokeAdmin blocks revoking the last active admin and allows handover once client admin is active', () => {
  const onlyTester: AdminMemberRecord[] = [
    {
      id: 'lopamudra_biswas24_gmail_com',
      email: BOOTSTRAP_ADMIN_EMAIL,
      label: 'Primary Owner',
      role: 'owner',
      active: true,
      addedBy: 'uid-1',
      updatedBy: 'uid-1',
    },
  ];
  assert.equal(canRevokeAdmin(onlyTester, BOOTSTRAP_ADMIN_EMAIL).allowed, false);

  const withInactiveClient: AdminMemberRecord[] = [
    ...onlyTester,
    {
      id: 'client_savethepaws_gmail_com',
      email: 'client.savethepaws@gmail.com',
      label: 'Clinic Owner',
      role: 'owner',
      active: false,
      addedBy: 'uid-1',
      updatedBy: 'uid-1',
    },
  ];
  assert.equal(canRevokeAdmin(withInactiveClient, BOOTSTRAP_ADMIN_EMAIL).allowed, false);

  const withActiveClient: AdminMemberRecord[] = [
    ...onlyTester,
    {
      id: 'client_savethepaws_gmail_com',
      email: 'client.savethepaws@gmail.com',
      label: 'Clinic Owner',
      role: 'owner',
      active: true,
      addedBy: 'uid-1',
      updatedBy: 'uid-1',
    },
  ];
  assert.equal(canRevokeAdmin(withActiveClient, BOOTSTRAP_ADMIN_EMAIL).allowed, true);
});

test('serializeAppointmentCreateForFirestore & update serializer strictly match Firestore rules', () => {
  const created = serializeAppointmentCreateForFirestore(
    {
      id: 'apt-12345',
      referenceCode: 'stp-4821',
      serviceId: 'grooming',
      serviceName: 'Grooming',
      name: 'Priya Sen',
      phone: '+91 98300-12345'.slice(-11),
      email: 'priya@example.com',
      date: '2026-12-15',
      time: '11:30 AM',
      status: 'Completed', // Should be forced to 'Pending' on create
      createdAt: '2026-12-03T10:00:00.000Z',
    },
    'SERVER_TS'
  );

  assert.equal(created.id, 'apt-12345');
  assert.equal(created.referenceCode, 'STP-4821');
  assert.equal(created.status, 'Pending');
  assert.equal('staffNotes' in created, false);
  assert.equal('updatedBy' in created, false);
  assert.equal(created.createdAt, 'SERVER_TS');
  assert.equal(created.updatedAt, 'SERVER_TS');
  assert.equal(created.email, 'priya@example.com');

  const updated = serializeAppointmentUpdateForFirestore(
    'Confirmed',
    '  Confirmed with Dr. Banerjee  ',
    'admin-uid-9',
    'SERVER_TS_2'
  );
  assert.deepEqual(Object.keys(updated).sort(), ['staffNotes', 'status', 'updatedAt', 'updatedBy']);
  assert.equal(updated.status, 'Confirmed');
  assert.equal(updated.staffNotes, 'Confirmed with Dr. Banerjee');
  assert.equal(updated.updatedBy, 'admin-uid-9');

  const parsed = sanitizeFirestoreAppointment('apt-12345', {
    ...created,
    status: 'Confirmed',
    staffNotes: 'Ready',
  });
  assert.ok(parsed);
  assert.equal(parsed.referenceCode, 'STP-4821');
  assert.equal(parsed.status, 'Confirmed');
  assert.equal(parsed.staffNotes, 'Ready');
});

test('serializeOrderCreateForFirestore strips base64 images, forces Pending status, and update serializer whitelists keys', () => {
  const sampleProduct = {
    ...STORE_PRODUCTS[0],
    image: 'data:image/png;base64,AAAA',
  };
  const created = serializeOrderCreateForFirestore(
    {
      orderId: 'stp-20261203-ab99',
      createdAt: '2026-12-03T10:00:00.000Z',
      customerName: 'Souvik Mitra',
      customerPhone: '9876543210',
      customerEmail: 'souvik@example.com',
      items: [{ product: sampleProduct, quantity: 2 }],
      totals: {
        itemCount: 2,
        subtotal: sampleProduct.price * 2,
        discountAmount: 50,
        deliveryFee: 0,
        total: Math.max(0, sampleProduct.price * 2 - 50),
        appliedPromo: 'PAWS50',
        freeDeliveryThreshold: 1499,
        remainingForFreeDelivery: 0,
      },
      status: 'Completed', // Must be forced to 'Pending' on create
    },
    'SERVER_TS'
  );

  assert.equal(created.id, 'STP-20261203-AB99');
  assert.equal(created.orderId, 'STP-20261203-AB99');
  assert.equal(created.status, 'Pending');
  assert.equal('staffNotes' in created, false);
  assert.equal('updatedBy' in created, false);
  assert.equal(created.createdAt, 'SERVER_TS');
  assert.equal(created.updatedAt, 'SERVER_TS');
  const items = created.items as Array<Record<string, unknown>>;
  assert.equal(items.length, 1);
  assert.equal('image' in items[0], false); // Base64 image stripped

  const updated = serializeOrderUpdateForFirestore(
    'Ready for Pickup',
    'Packed at billing desk',
    'admin-uid-2',
    'SERVER_TS_2'
  );
  assert.deepEqual(Object.keys(updated).sort(), ['staffNotes', 'status', 'updatedAt', 'updatedBy']);
  assert.equal(updated.status, 'Ready for Pickup');

  const parsed = sanitizeFirestorePickupOrder('STP-20261203-AB99', {
    ...created,
    status: 'Ready for Pickup',
    staffNotes: 'Packed at billing desk',
  });
  assert.ok(parsed);
  assert.equal(parsed.orderId, 'STP-20261203-AB99');
  assert.equal(parsed.status, 'Ready for Pickup');
  assert.equal(parsed.items.length, 1);
  assert.equal(parsed.items[0].quantity, 2);
});

test('serializeCustomerProfile serializers strip RBAC fields and enforce phone/email bounds', () => {
  const created = serializeCustomerProfileCreateForFirestore(
    {
      uid: 'uid_customer_42',
      displayName: '  Riya Mukherjee  ',
      email: '  RIYA.M@GMAIL.COM ',
      phone: '+91 98300-11223'.slice(-11),
    },
    'SERVER_TS'
  );

  assert.equal(created.uid, 'uid_customer_42');
  assert.equal(created.displayName, 'Riya Mukherjee');
  assert.equal(created.email, 'riya.m@gmail.com');
  assert.equal(created.phone, '9830011223');
  assert.equal(created.createdAt, 'SERVER_TS');
  assert.equal(created.updatedAt, 'SERVER_TS');
  assert.equal('role' in created, false);
  assert.equal('isAdmin' in created, false);

  const updated = serializeCustomerProfileUpdateForFirestore(
    { displayName: 'Riya M.', phone: '9876543210' },
    'SERVER_TS_2'
  );
  assert.deepEqual(Object.keys(updated).sort(), ['displayName', 'phone', 'updatedAt']);
  assert.equal(updated.displayName, 'Riya M.');
  assert.equal(updated.phone, '9876543210');

  const parsed = sanitizeFirestoreCustomerProfile('uid_customer_42', {
    ...created,
    createdAt: '2026-12-06T09:00:00.000Z',
    updatedAt: '2026-12-06T09:05:00.000Z',
  });
  assert.ok(parsed);
  assert.equal(parsed.uid, 'uid_customer_42');
  assert.equal(parsed.email, 'riya.m@gmail.com');
  assert.equal(parsed.phone, '9830011223');
});

test('appointment and order create serializers bind verified userId when provided', () => {
  const apt = serializeAppointmentCreateForFirestore(
    {
      id: 'apt-user-1',
      referenceCode: 'STP-9911',
      serviceId: 'vaccination',
      serviceName: 'Vaccination',
      name: 'Riya Mukherjee',
      phone: '9830011223',
      email: 'riya.m@gmail.com',
      date: '2026-12-20',
      time: '10:30 AM',
      status: 'Pending',
      createdAt: '2026-12-06T09:00:00.000Z',
    },
    'SERVER_TS',
    'uid_customer_42'
  );
  assert.equal(apt.userId, 'uid_customer_42');
  const parsedApt = sanitizeFirestoreAppointment('apt-user-1', apt);
  assert.equal(parsedApt?.userId, 'uid_customer_42');

  const ord = serializeOrderCreateForFirestore(
    {
      orderId: 'STP-20261206-USER',
      createdAt: '2026-12-06T09:00:00.000Z',
      customerName: 'Riya Mukherjee',
      customerPhone: '9830011223',
      customerEmail: 'riya.m@gmail.com',
      items: [{ product: STORE_PRODUCTS[0], quantity: 1 }],
      totals: {
        itemCount: 1,
        subtotal: STORE_PRODUCTS[0].price,
        discountAmount: 0,
        deliveryFee: 0,
        total: STORE_PRODUCTS[0].price,
        appliedPromo: undefined,
        freeDeliveryThreshold: 1499,
        remainingForFreeDelivery: 0,
      },
      status: 'Pending',
    },
    'SERVER_TS',
    'uid_customer_42'
  );
  assert.equal(ord.userId, 'uid_customer_42');
  const parsedOrd = sanitizeFirestorePickupOrder('STP-20261206-USER', ord);
  assert.equal(parsedOrd?.userId, 'uid_customer_42');
});

