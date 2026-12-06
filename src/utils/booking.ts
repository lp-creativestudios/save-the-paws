import { CLINIC_INFO, CLINIC_SERVICES, type ClinicService, type ServiceId } from '../data/clinicData';

export type AppointmentStatus = 'Pending' | 'Confirmed' | 'Completed' | 'Cancelled';

export const APPOINTMENT_STATUSES: AppointmentStatus[] = [
  'Pending',
  'Confirmed',
  'Completed',
  'Cancelled',
];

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
  id: string;
  referenceCode: string;
  userId?: string;
  serviceId: ServiceId;
  serviceName: string;
  name: string;
  phone: string;
  email?: string;
  date: string;
  time: string;
  status: AppointmentStatus;
  staffNotes?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ClinicAppointmentRecord = BookingConfirmation;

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
const BOOKINGS_STORAGE_KEY = 'save_the_paws_appointments_v1';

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
  const randSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const nowIso = new Date().toISOString();
  return {
    id: `apt-${Date.now()}-${randomDigits}-${randSuffix}`,
    referenceCode: `STP-${randomDigits}`,
    serviceId: input.service,
    serviceName: serviceObj?.name ?? 'General Consultation',
    name: input.name.trim(),
    phone: input.phone.trim(),
    email: input.email.trim() || undefined,
    date: input.date,
    time: input.time,
    status: 'Pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function buildBookingWhatsAppMessage(booking: BookingConfirmation): string {
  const lines = [
    `Hello Save The Paws Clinic!`,
    `I have requested a clinic appointment:`,
    ``,
    `Ref Code: ${booking.referenceCode}`,
    `Service: ${booking.serviceName}`,
    `Date & Time: ${booking.date} at ${booking.time}`,
    `Pet Parent: ${booking.name}`,
    `Mobile: ${booking.phone}`,
  ];
  if (booking.email) {
    lines.push(`Email: ${booking.email}`);
  }
  lines.push(``, `Please confirm my slot. Thank you!`);
  return lines.join('\n');
}

export function buildBookingWhatsAppUrl(
  booking: BookingConfirmation,
  whatsappNumber: string = CLINIC_INFO.bookingOrdersWhatsappNumber
): string {
  const cleanDigits = whatsappNumber.replace(/\D/g, '') || CLINIC_INFO.bookingOrdersWhatsappNumber;
  const message = buildBookingWhatsAppMessage(booking);
  return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(message)}`;
}

export function buildBookingStaffReplyWhatsAppUrl(booking: ClinicAppointmentRecord): string {
  const cleanPhone = sanitizePhoneInput(booking.phone);
  const target = cleanPhone.length === 10 ? `91${cleanPhone}` : CLINIC_INFO.bookingOrdersWhatsappNumber;
  const statusLine =
    booking.status === 'Confirmed'
      ? `Your appointment (${booking.referenceCode}) for ${booking.serviceName} on ${booking.date} at ${booking.time} is CONFIRMED.`
      : booking.status === 'Completed'
        ? `Thank you for visiting Save The Paws Clinic for ${booking.serviceName} (${booking.referenceCode}). We hope your pet is doing great!`
        : booking.status === 'Cancelled'
          ? `Your appointment request (${booking.referenceCode}) for ${booking.serviceName} on ${booking.date} has been cancelled. Reply here if you'd like to reschedule.`
          : `We received your appointment request (${booking.referenceCode}) for ${booking.serviceName} on ${booking.date} at ${booking.time}.`;
  const text = `Hi ${booking.name},\n\n${statusLine}\n\n— Save The Paws Clinic, Santoshpur`;
  return `https://wa.me/${target}?text=${encodeURIComponent(text)}`;
}

export function saveLocalAppointment(booking: BookingConfirmation): BookingConfirmation[] {
  try {
    const raw = window.localStorage.getItem(BOOKINGS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const existing = Array.isArray(parsed) ? (parsed as BookingConfirmation[]) : [];
    const updated = [booking, ...existing.filter((b) => b?.id !== booking.id)].slice(0, 20);
    window.localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [booking];
  }
}

export function getSavedLocalAppointments(): BookingConfirmation[] {
  try {
    const raw = window.localStorage.getItem(BOOKINGS_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is BookingConfirmation =>
        Boolean(b && typeof b === 'object' && typeof (b as BookingConfirmation).referenceCode === 'string')
    );
  } catch {
    return [];
  }
}
