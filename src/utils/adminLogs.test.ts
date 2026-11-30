import test from 'node:test';
import assert from 'node:assert/strict';
import { CLINIC_SERVICES } from '../data/clinicData';
import { STORE_PRODUCTS } from '../data/storeData';
import { createDefaultOffers } from './offers';
import {
  appendAdminLog,
  buildOfferChangeSummary,
  buildProductChangeSummary,
  buildServiceChangeSummary,
  createAdminLogEntry,
  exportAdminLogsToCsv,
  filterAdminLogs,
  mergeAdminLogs,
  sanitizeStoredAdminLogs,
} from './adminLogs';

test('createAdminLogEntry and appendAdminLog normalize fields, deduplicate, and enforce cap', () => {
  const first = createAdminLogEntry({
    id: 'log-1',
    timestamp: '2026-11-29T10:00:00.000Z',
    actor: '  admin  ',
    category: 'product',
    action: 'created',
    severity: 'success',
    target: '  Royal Canin Maxi  ',
    details: 'Added   new   item',
  });

  assert.equal(first.actor, 'admin');
  assert.equal(first.action, 'CREATED');
  assert.equal(first.target, 'Royal Canin Maxi');
  assert.equal(first.details, 'Added new item');

  const second = createAdminLogEntry({
    id: 'log-2',
    timestamp: '2026-11-29T10:05:00.000Z',
    actor: 'admin',
    category: 'coupon',
    action: 'deleted',
    severity: 'danger',
    target: 'SAVE10',
    details: 'Deleted coupon SAVE10.',
  });

  const combined = appendAdminLog(appendAdminLog([], first, 2), second, 2);
  assert.equal(combined.length, 2);
  assert.equal(combined[0].id, 'log-2');

  // Re-appending same id deduplicates cleanly
  const deduped = appendAdminLog(combined, second, 2);
  assert.equal(deduped.length, 2);

  // Cap enforces newest-only retention
  const third = createAdminLogEntry({
    id: 'log-3',
    actor: 'admin',
    category: 'auth',
    action: 'login',
    target: 'Admin Portal',
    details: 'Signed in.',
  });
  const capped = appendAdminLog(deduped, third, 2);
  assert.equal(capped.length, 2);
  assert.deepEqual(
    capped.map((l) => l.id),
    ['log-3', 'log-2']
  );
});

test('sanitizeStoredAdminLogs drops malformed entries and sorts newest first', () => {
  const sanitized = sanitizeStoredAdminLogs([
    null,
    { id: '', timestamp: '2026-11-29T10:00:00Z' },
    { id: 'bad-ts', timestamp: 'not-a-date' },
    {
      id: 'older',
      timestamp: '2026-11-29T08:00:00.000Z',
      actor: 'admin',
      category: 'auth',
      action: 'login',
      severity: 'info',
      target: 'Admin Portal',
      details: 'Signed in.',
    },
    {
      id: 'newer',
      timestamp: '2026-11-29T09:00:00.000Z',
      actor: 'admin',
      category: 'service',
      action: 'updated',
      severity: 'info',
      target: 'Vaccination',
      details: 'Updated duration.',
    },
  ]);

  assert.equal(sanitized.length, 2);
  assert.equal(sanitized[0].id, 'newer');
  assert.equal(sanitized[1].id, 'older');
});

test('mergeAdminLogs deduplicates server and local logs and orders newest first', () => {
  const a = createAdminLogEntry({
    id: 'a',
    timestamp: '2026-11-29T09:00:00.000Z',
    actor: 'admin',
    category: 'auth',
    action: 'LOGIN',
    target: 'Admin Portal',
    details: 'Signed in.',
  });
  const b = createAdminLogEntry({
    id: 'b',
    timestamp: '2026-11-29T10:00:00.000Z',
    actor: 'admin',
    category: 'product',
    action: 'UPDATED',
    target: 'Drools Puppy',
    details: 'Updated price.',
  });

  const merged = mergeAdminLogs([a], [a, b]);
  assert.deepEqual(
    merged.map((l) => l.id),
    ['b', 'a']
  );
});

test('filterAdminLogs filters by category, severity, and keyword query', () => {
  const logs = [
    createAdminLogEntry({
      id: '1',
      actor: 'admin',
      category: 'auth',
      action: 'LOGIN_FAILED',
      severity: 'warning',
      target: 'Admin Portal',
      details: 'Failed login attempt.',
    }),
    createAdminLogEntry({
      id: '2',
      actor: 'admin',
      category: 'product',
      action: 'UPDATED',
      severity: 'info',
      target: 'Farmina N&D Puppy',
      details: 'Updated price ₹2,874 → ₹2,699.',
    }),
    createAdminLogEntry({
      id: '3',
      actor: 'admin',
      category: 'coupon',
      action: 'DELETED',
      severity: 'danger',
      target: 'PAWS100',
      details: 'Deleted coupon PAWS100.',
    }),
  ];

  assert.equal(filterAdminLogs(logs, { category: 'coupon' }).length, 1);
  assert.equal(filterAdminLogs(logs, { severity: 'warning' }).length, 1);
  assert.equal(filterAdminLogs(logs, { query: 'farmina' }).length, 1);
  assert.equal(filterAdminLogs(logs, { category: 'product', query: 'PAWS100' }).length, 0);
});

test('change summary builders describe product, service, and offer edits accurately', () => {
  const prodBefore = STORE_PRODUCTS[0];
  const prodAfter = { ...prodBefore, price: prodBefore.price - 100, badge: 'Sold Out' };
  const prodSummary = buildProductChangeSummary(prodBefore, prodAfter);
  assert.match(prodSummary, /price/i);
  assert.match(prodSummary, /Sold Out/i);

  const svcBefore = CLINIC_SERVICES[0];
  const svcAfter = { ...svcBefore, duration: '45 mins', name: 'Comprehensive Wellness Check' };
  const svcSummary = buildServiceChangeSummary(svcBefore, svcAfter);
  assert.match(svcSummary, /title/i);
  assert.match(svcSummary, /duration/i);

  const offerBefore = createDefaultOffers()[0];
  const offerAfter = { ...offerBefore, discountPercent: 25, isActive: false };
  const offerSummary = buildOfferChangeSummary(offerBefore, offerAfter);
  assert.match(offerSummary, /25%/);
  assert.match(offerSummary, /paused/i);
});

test('exportAdminLogsToCsv escapes quotes and neutralizes spreadsheet formula injection', () => {
  const csv = exportAdminLogsToCsv([
    createAdminLogEntry({
      id: 'csv-1',
      timestamp: '2026-11-29T11:00:00.000Z',
      actor: 'admin',
      category: 'product',
      action: 'CREATED',
      severity: 'success',
      target: '=CMD|" /C calc"!A0',
      details: 'Added "Deluxe, Pack"',
    }),
  ]);

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /^Timestamp,Actor,Category,Action,Severity,Target,Details$/);
  assert.ok(lines[1].includes("'=CMD"));
  assert.ok(lines[1].includes('""Deluxe, Pack""'));
});
