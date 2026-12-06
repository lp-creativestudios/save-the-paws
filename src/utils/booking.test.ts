import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizePhoneInput,
  validateBookingForm,
  createBookingConfirmation,
  buildBookingWhatsAppMessage,
  buildBookingWhatsAppUrl,
  buildBookingStaffReplyWhatsAppUrl,
} from './booking';

test('sanitizePhoneInput strips non-digits and caps at 10 digits', () => {
  assert.equal(sanitizePhoneInput('+91 98044-42232'), '9198044422');
  assert.equal(sanitizePhoneInput('98044 42232'), '9804442232');
  assert.equal(sanitizePhoneInput('abc9876543210xyz'), '9876543210');
});

test('validateBookingForm rejects phone numbers that are not exactly 10 digits', () => {
  const resShort = validateBookingForm(
    {
      service: 'grooming',
      name: 'Aritra',
      phone: '98044422',
      email: '',
      date: '2026-12-01',
      time: '10:30 AM',
    },
    '2026-11-24'
  );
  assert.equal(resShort.valid, false);
  assert.ok(resShort.errors.phone);
});

test('validateBookingForm allows optional blank email and validates non-empty email format', () => {
  const blankEmail = validateBookingForm(
    {
      service: 'vaccination',
      name: 'Sweata Biswas',
      phone: '9804442232',
      email: '',
      date: '2026-12-01',
      time: '11:30 AM',
    },
    '2026-11-24'
  );
  assert.equal(blankEmail.valid, true);

  const invalidEmail = validateBookingForm(
    {
      service: 'vaccination',
      name: 'Sweata Biswas',
      phone: '9804442232',
      email: 'not-an-email',
      date: '2026-12-01',
      time: '11:30 AM',
    },
    '2026-11-24'
  );
  assert.equal(invalidEmail.valid, false);
  assert.ok(invalidEmail.errors.email);

  const validEmail = validateBookingForm(
    {
      service: 'vaccination',
      name: 'Sweata Biswas',
      phone: '9804442232',
      email: 'sweata@example.com',
      date: '2026-12-01',
      time: '11:30 AM',
    },
    '2026-11-24'
  );
  assert.equal(validEmail.valid, true);
});

test('validateBookingForm rejects past dates', () => {
  const pastRes = validateBookingForm(
    {
      service: 'surgery',
      name: 'Ayan',
      phone: '9804442232',
      email: '',
      date: '2026-11-20',
      time: '06:30 PM',
    },
    '2026-11-24'
  );
  assert.equal(pastRes.valid, false);
  assert.ok(pastRes.errors.date);
});

test('createBookingConfirmation builds structured summary with preselected service name and Pending status', () => {
  const confirmation = createBookingConfirmation({
    service: 'grooming',
    name: 'Parbati Singh',
    phone: '9804442232',
    email: '',
    date: '2026-12-02',
    time: '06:30 PM',
  });
  assert.equal(confirmation.serviceName, 'Grooming');
  assert.equal(confirmation.serviceId, 'grooming');
  assert.equal(confirmation.status, 'Pending');
  assert.ok(confirmation.id.startsWith('apt-'));
  assert.match(confirmation.referenceCode, /^STP-\d{4}$/);
});

test('buildBookingWhatsAppUrl targets +91 6290449737 with complete appointment details', () => {
  const confirmation = createBookingConfirmation({
    service: 'vaccination',
    name: 'Ananya Sen',
    phone: '9876543210',
    email: 'ananya@example.com',
    date: '2026-12-10',
    time: '10:30 AM',
  });
  const msg = buildBookingWhatsAppMessage(confirmation);
  assert.ok(msg.includes(confirmation.referenceCode));
  assert.ok(msg.includes('Vaccination'));
  assert.ok(msg.includes('Ananya Sen'));
  assert.ok(msg.includes('Mobile: 9876543210'));

  const url = buildBookingWhatsAppUrl(confirmation);
  assert.ok(url.startsWith('https://wa.me/916290449737?text='));
  assert.ok(decodeURIComponent(url).includes(confirmation.referenceCode));

  const staffReplyUrl = buildBookingStaffReplyWhatsAppUrl(confirmation);
  assert.ok(staffReplyUrl.startsWith('https://wa.me/919876543210?text='));
  assert.ok(decodeURIComponent(staffReplyUrl).includes('Ananya Sen'));
});
