import test from 'node:test';
import assert from 'node:assert/strict';
import { getPathForPage, resolvePageFromLocation } from './routing';

test('resolvePageFromLocation maps /admin, /store, /services, /blog, and ?product links cleanly', () => {
  assert.equal(resolvePageFromLocation('/'), 'home');
  assert.equal(resolvePageFromLocation('/admin'), 'admin');
  assert.equal(resolvePageFromLocation('/admin/'), 'admin');
  assert.equal(resolvePageFromLocation('/ADMIN'), 'admin');
  assert.equal(resolvePageFromLocation('/store'), 'store');
  assert.equal(resolvePageFromLocation('/services'), 'services');
  assert.equal(resolvePageFromLocation('/blog'), 'blog');
  assert.equal(resolvePageFromLocation('/', '?product=royal-canin-1'), 'store');
  assert.equal(resolvePageFromLocation('/unknown-path'), 'home');
});

test('getPathForPage returns canonical SPA paths', () => {
  assert.equal(getPathForPage('home'), '/');
  assert.equal(getPathForPage('admin'), '/admin');
  assert.equal(getPathForPage('store'), '/store');
  assert.equal(getPathForPage('services'), '/services');
  assert.equal(getPathForPage('blog'), '/blog');
});
