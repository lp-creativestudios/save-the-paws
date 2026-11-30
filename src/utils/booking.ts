import { CLINIC_SERVICES, type ClinicService, type ServiceId } from '../data/clinicData';

export interface BookingFormInput {
  service: ServiceId;
  name: string;
  phone: string;
  email: string;
  date: string;
  time: string;
}

export interface BookingValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof BookingFormInput, string>>;
}

export interface BookingConfirmation {
  referenceCode: string;
  serviceId: ServiceId;
  serviceName: string;
  name: string;
  phone: string;
  email?: string;
  date: string;
  time: string;
  createdAt: string;
}

export const CLINIC_TIME_SLOTS = [
  '09:30 AM',
  '10:30 AM',
  '11:30 AM',
  '12:30 PM',
  '01:15 PM',
  '06:30 PM',
  '07:30 PM',
  '08:30 PM',
  '09:30 PM',
];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_10_DIGIT_PATTERN = /^\d{10}$/;

export function sanitizePhoneInput(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 10);
}

export function getTodayIsoDate(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function validateBookingForm(
  input: BookingFormInput,
  todayIso = getTodayIsoDate(),
  services: ClinicService[] = CLINIC_SERVICES
): BookingValidationResult {
  const errors: Partial<Record<keyof BookingFormInput, string>> = {};

  const activeServices = services.length > 0 ? services : CLINIC_SERVICES;
  const validServiceIds = new Set(activeServices.map((s) => s.id));
  if (!validServiceIds.has(input.service)) {
    errors.service = 'Please choose a clinic service.';
  }

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2) {
    errors.name = 'Please enter your name (at least 2 characters).';
  }

  const cleanPhone = input.phone.trim();
  if (!PHONE_10_DIGIT_PATTERN.test(cleanPhone)) {
    errors.phone = 'Enter a valid 10-digit mobile number.';
  }

  const trimmedEmail = input.email.trim();
  if (trimmedEmail.length > 0 && !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Please enter a valid email address or leave blank.';
  }

  if (!input.date || !/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    errors.date = 'Please select an appointment date.';
  } else if (input.date < todayIso) {
    errors.date = 'Appointment date cannot be in the past.';
  }

  if (!input.time || input.time.trim().length === 0) {
    errors.time = 'Please choose a preferred clinic slot.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function createBookingConfirmation(
  input: BookingFormInput,
  services: ClinicService[] = CLINIC_SERVICES
): BookingConfirmation {
  const activeServices = services.length > 0 ? services : CLINIC_SERVICES;
  const serviceObj = activeServices.find((s) => s.id === input.service);
  const randomDigits = Math.floor(1000 + Math.random() * 9000);
  return {
    referenceCode: `STP-${randomDigits}`,
    serviceId: input.service,
    serviceName: serviceObj?.name ?? 'General Consultation',
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email.trim() || undefined,
    date: input.date,
    time: input.time,
    createdAt: new Date().toISOString(),
  };
}
