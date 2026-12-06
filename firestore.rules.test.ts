import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');

const rules = fs.readFileSync(RULES_PATH, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
  entities: Record<string, { properties: Record<string, unknown>; required: string[] }>;
  firestore: Record<string, { schema: string; description: string }>;
};

test('Dirty Dozen #1: Global default-deny safety net covers all collections and blocks anonymous writes', () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  for (const collection of [
    'users',
    'products',
    'services',
    'offers',
    'coupons',
    'admins',
    'adminLogs',
    'appointments',
    'orders',
  ]) {
    assert.match(rules, new RegExp(`match \\/${collection}\\/\\{`));
  }
  assert.doesNotMatch(rules, /allow write: if true/);
  assert.doesNotMatch(rules, /allow create: if true/);
  // Appointments and orders now strictly require a verified Google user (no anonymous spam)
  assert.match(rules, /match \/appointments\/\{appointmentId\}[\s\S]*?allow create: if isVerifiedUser\(\)/);
  assert.match(rules, /match \/orders\/\{orderId\}[\s\S]*?allow create: if isVerifiedUser\(\)/);
});

test('Dirty Dozen #2: Verified email gate enforced for all admin and customer identity operations', () => {
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isOwner\(userId\)\s*\{\s*return isVerifiedUser\(\) && request\.auth\.uid == userId;\s*\}/);
  assert.match(rules, /function isAdmin\(\)\s*\{\s*return isBootstrapAdmin\(\) \|\| isListedAdmin\(\);\s*\}/);
  assert.match(
    rules,
    /request\.auth\.token\.email\.lower\(\) == 'lopamudra\.biswas24@gmail\.com'/
  );
  // Bootstrap admin can be cleanly revoked via active: false during client handover
  assert.match(
    rules,
    /!exists\(\/databases\/\$\(database\)\/documents\/admins\/lopamudra_biswas24_gmail_com\)\s*\|\|\s*get\(\/databases\/\$\(database\)\/documents\/admins\/lopamudra_biswas24_gmail_com\)\.data\.active == true/
  );
});

test('Dirty Dozen #3, #4, #5: Strict Admin Separation & Owner-Scoped PII isolation on /users, /admins, /adminLogs, /appointments, and /orders', () => {
  // /users strictly isolates customer PII to owner or admin and forbids any RBAC role/isAdmin fields
  assert.match(
    rules,
    /match \/users\/\{userId\}[\s\S]*?allow get: if isVerifiedUser\(\) && isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/
  );
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(
    rules,
    /function isValidCustomerProfile\(data, userId\)[\s\S]*?data\.keys\(\)\.hasOnly\(\['uid', 'displayName', 'email', 'phone', 'createdAt', 'updatedAt'\]\)/
  );
  assert.match(
    rules,
    /match \/users\/\{userId\}[\s\S]*?affectedKeys\(\)\.hasOnly\(\['displayName', 'phone', 'updatedAt'\]\)/
  );

  // /admins allows list only to isAdmin() and get only to own deterministic doc or isAdmin()
  assert.match(
    rules,
    /match \/admins\/\{adminId\}[\s\S]*?allow get: if isVerifiedUser\(\) && isValidId\(adminId\) && \(\s*emailToAdminDocId\(request\.auth\.token\.email\) == adminId \|\| isAdmin\(\)\s*\);/
  );
  assert.match(rules, /match \/admins\/\{adminId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rules, /match \/admins\/\{adminId\}[\s\S]*?allow create:[\s\S]*?&& isAdmin\(\);/);

  // /adminLogs is strictly admin-only and immutable (allow update: if false)
  assert.match(rules, /match \/adminLogs\/\{logId\}[\s\S]*?allow get: if isVerifiedUser\(\) && isValidId\(logId\) && isAdmin\(\);/);
  assert.match(rules, /match \/adminLogs\/\{logId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rules, /match \/adminLogs\/\{logId\}[\s\S]*?allow update: if false;/);

  // /appointments enforces owner-only get/list (Query Enforcer) + verified owner create + admin-only update/delete
  assert.match(
    rules,
    /match \/appointments\/\{appointmentId\}[\s\S]*?allow get: if isVerifiedUser\(\) && isValidId\(appointmentId\) && \(\s*\(\('userId' in existing\(\)\) && existing\(\)\.userId == request\.auth\.uid\) \|\| isAdmin\(\)\s*\);/
  );
  assert.match(
    rules,
    /match \/appointments\/\{appointmentId\}[\s\S]*?allow list: if isVerifiedUser\(\) && \(resource\.data\.userId == request\.auth\.uid \|\| isAdmin\(\)\);/
  );
  assert.match(
    rules,
    /match \/appointments\/\{appointmentId\}[\s\S]*?allow create:[\s\S]*?incoming\(\)\.userId == request\.auth\.uid[\s\S]*?incoming\(\)\.status == 'Pending'[\s\S]*?!\('staffNotes' in incoming\(\)\)[\s\S]*?!\('updatedBy' in incoming\(\)\)/
  );
  assert.match(
    rules,
    /match \/appointments\/\{appointmentId\}[\s\S]*?allow update:[\s\S]*?affectedKeys\(\)\.hasOnly\(\['status', 'staffNotes', 'updatedBy', 'updatedAt'\]\)[\s\S]*?&& isAdmin\(\);/
  );

  // /orders enforces owner-only get/list (Query Enforcer) + verified owner create + admin-only update/delete
  assert.match(
    rules,
    /match \/orders\/\{orderId\}[\s\S]*?allow get: if isVerifiedUser\(\) && isValidId\(orderId\) && \(\s*\(\('userId' in existing\(\)\) && existing\(\)\.userId == request\.auth\.uid\) \|\| isAdmin\(\)\s*\);/
  );
  assert.match(
    rules,
    /match \/orders\/\{orderId\}[\s\S]*?allow list: if isVerifiedUser\(\) && \(resource\.data\.userId == request\.auth\.uid \|\| isAdmin\(\)\);/
  );
  assert.match(
    rules,
    /match \/orders\/\{orderId\}[\s\S]*?allow create:[\s\S]*?incoming\(\)\.userId == request\.auth\.uid[\s\S]*?incoming\(\)\.status == 'Pending'[\s\S]*?!\('staffNotes' in incoming\(\)\)[\s\S]*?!\('updatedBy' in incoming\(\)\)/
  );
  assert.match(
    rules,
    /match \/orders\/\{orderId\}[\s\S]*?allow update:[\s\S]*?affectedKeys\(\)\.hasOnly\(\['status', 'staffNotes', 'updatedBy', 'updatedAt'\]\)[\s\S]*?&& isAdmin\(\);/
  );
});

test('Dirty Dozen #6, #7, #8, #12: Strict schema hasAll/hasOnly, isValidId, update validation, and bounded sizes', () => {
  // ID poisoning protection
  assert.match(rules, /function isValidId\(id\)[\s\S]*?id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);

  // Anti-shadow-field and anti-update-gap checks on every entity
  for (const helper of [
    'isValidCustomerProfile',
    'isValidAdminMember',
    'isValidProduct',
    'isValidService',
    'isValidOffer',
    'isValidCoupon',
    'isValidAdminLog',
    'isValidAppointment',
    'isValidPickupOrder',
  ]) {
    assert.match(rules, new RegExp(`function ${helper}\\([\\s\\S]*?data\\.keys\\(\\)\\.hasAll\\(`));
    assert.match(rules, new RegExp(`function ${helper}\\([\\s\\S]*?data\\.keys\\(\\)\\.hasOnly\\(`));
  }

  // Coupon enum + numeric validation on update as well as create
  assert.match(rules, /data\.discountType in \['percent', 'flat', 'free-delivery'\]/);
  assert.match(rules, /allow update:[\s\S]*?isValidCoupon\(incoming\(\), couponId\)/);

  // Bounded list and string limits
  assert.match(rules, /data\.images\.size\(\) <= 10/);
  assert.match(rules, /data\.name\.size\(\) <= 160/);
  assert.match(rules, /data\.productIds\.size\(\) <= 100/);
  assert.match(rules, /data\.items\.size\(\) >= 1\s*&&\s*data\.items\.size\(\) <= 50/);
});

test('Dirty Dozen #9, #10, #11: Identity binding (uid), temporal integrity (request.time), and immutable fields', () => {
  assert.match(rules, /data\.uid == request\.auth\.uid/);
  assert.match(rules, /data\.updatedBy == request\.auth\.uid/);
  assert.match(rules, /data\.createdBy == request\.auth\.uid/);
  assert.match(rules, /data\.updatedAt == request\.time/);
  assert.match(rules, /data\.createdAt == request\.time/);

  // Immutable fields on /users and /admins updates
  assert.match(rules, /incoming\(\)\.uid == existing\(\)\.uid/);
  assert.match(rules, /incoming\(\)\.email == existing\(\)\.email/);
  assert.match(rules, /incoming\(\)\.addedBy == existing\(\)\.addedBy/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(
    rules,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['label', 'role', 'active', 'updatedBy', 'updatedAt'\]\)/
  );
});

test('firebase-blueprint.json stays synchronized with Firestore collections and schemas', () => {
  const expectedCollections = [
    '/users/{userId}',
    '/admins/{adminId}',
    '/products/{productId}',
    '/services/{serviceId}',
    '/offers/{offerId}',
    '/coupons/{couponId}',
    '/adminLogs/{logId}',
    '/appointments/{appointmentId}',
    '/orders/{orderId}',
  ];
  for (const col of expectedCollections) {
    assert.ok(blueprint.firestore[col], `Missing blueprint collection ${col}`);
  }
  assert.ok(blueprint.entities.CustomerProfile, 'CustomerProfile entity must be defined');
  assert.equal('role' in blueprint.entities.CustomerProfile.properties, false);
  assert.equal('isAdmin' in blueprint.entities.CustomerProfile.properties, false);
  assert.ok(blueprint.entities.ClinicAppointment.properties.userId);
  assert.ok(blueprint.entities.PickupOrder.properties.userId);
  assert.ok(blueprint.entities.CouponCode.properties.active, 'CouponCode must define active');
  assert.equal('isActive' in blueprint.entities.CouponCode.properties, false);
  assert.ok(
    blueprint.entities.StoreProduct.properties.use3dMockup,
    'StoreProduct must define use3dMockup'
  );
  assert.match(rules, /'use3dMockup'/);
  assert.match(rules, /\(!\('use3dMockup' in data\) \|\| data\.use3dMockup is bool\)/);
});
