import assert from 'node:assert/strict';
import test from 'node:test';
import { STORE_PRODUCTS } from '../data/storeData';
import {
  formatAuthErrorMessage,
  getPendingActionCopy,
  getUserFirstName,
  getUserInitials,
  isEmbeddedInAppBrowser,
} from './customerAuth';

test('getPendingActionCopy builds contextual copy for booking, add-to-cart, and direct sign-in', () => {
  const defaultCopy = getPendingActionCopy(null);
  assert.equal(defaultCopy.title, 'Sign in with Google');
  assert.equal(defaultCopy.highlightLabel, undefined);

  const bookingCopy = getPendingActionCopy({
    type: 'book-service',
    serviceId: 'grooming',
    serviceName: 'Grooming',
  });
  assert.match(bookingCopy.title, /book/i);
  assert.match(bookingCopy.highlightLabel || '', /Grooming/);

  const product = STORE_PRODUCTS[0];
  const cartCopy = getPendingActionCopy({
    type: 'add-to-cart',
    product,
  });
  assert.match(cartCopy.title, /add to cart/i);
  assert.match(cartCopy.highlightLabel || '', new RegExp(product.name.slice(0, 12)));
});

test('getUserFirstName and getUserInitials format Google profile names and email fallbacks cleanly', () => {
  assert.equal(getUserFirstName('Priya Sen', 'priya@gmail.com'), 'Priya');
  assert.equal(getUserFirstName('', 'aritra.baul@gmail.com'), 'aritra.baul');
  assert.equal(getUserInitials('Priya Sen', 'priya@gmail.com'), 'PS');
  assert.equal(getUserInitials('Aritra', 'aritra@gmail.com'), 'AR');
  assert.equal(getUserInitials('', 'petlover@gmail.com'), 'PE');
});

test('isEmbeddedInAppBrowser and formatAuthErrorMessage handle in-app WebViews and popup errors clearly', () => {
  assert.equal(
    isEmbeddedInAppBrowser('Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 310.0.0'),
    true
  );
  assert.equal(isEmbeddedInAppBrowser('Mozilla/5.0 (Linux; Android 14) Chrome/126.0.0.0'), false);

  assert.match(
    formatAuthErrorMessage({ code: 'auth/popup-closed-by-user' }),
    /cancelled/i
  );
  assert.match(
    formatAuthErrorMessage({ code: 'auth/popup-blocked' }),
    /blocked/i
  );
  assert.match(
    formatAuthErrorMessage(new Error('disallowed_useragent'), 'Instagram 310.0'),
    /Open in Chrome/i
  );
});
