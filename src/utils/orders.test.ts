import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUniqueOrderId } from './orders';

test('generateUniqueOrderId creates unique formatted order ids', () => {
  const id1 = generateUniqueOrderId();
  const id2 = generateUniqueOrderId();
  assert.ok(id1.startsWith('STP-'));
  assert.notEqual(id1, id2);
  assert.equal(id1.length >= 12, true);
});
