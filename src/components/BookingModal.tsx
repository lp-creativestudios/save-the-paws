import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, Loader2, MessageCircle, X } from 'lucide-react';
import { CLINIC_INFO, CLINIC_SERVICES, type ClinicService, type ServiceId } from '../data/clinicData';
import {
  buildBookingWhatsAppUrl,
  CLINIC_TIME_SLOTS,
  createBookingConfirmation,
  getTodayIsoDate,
  sanitizePhoneInput,
  saveLocalAppointment,
  validateBookingForm,
  type BookingConfirmation,
  type BookingFormInput,
} from '../utils/booking';
import { createFirestoreAppointment } from '../utils/firebaseStoreSync';
import type { CustomerSessionUser } from '../utils/customerAuth';

interface BookingModalProps {
  isOpen: boolean;
  initialServiceId: ServiceId;
  services?: ClinicService[];
  customerUser?: CustomerSessionUser | null;
  onProfileDetailsUsed?: (name: string, phone: string) => void;
  onRequireSignIn?: () => void;
  onClose: () => void;
  onBookingConfirmed?: (booking: BookingConfirmation) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  initialServiceId,
  services = CLINIC_SERVICES,
  customerUser = null,
  onProfileDetailsUsed,
  onRequireSignIn,
  onClose,
  onBookingConfirmed,
}) => {
  const activeServices = services.length > 0 ? services : CLINIC_SERVICES;
  const [form, setForm] = useState<BookingFormInput>({
    service: initialServiceId,
    name: '',
    phone: '',
    email: '',
    date: getTodayIsoDate(),
    time: CLINIC_TIME_SLOTS[0],
  });
  const [errors, setErrors] = useState<Partial<Record<keyof BookingFormInput, string>>>({});
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncState, setSyncState] = useState<'synced' | 'offline-fallback'>('synced');
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const today = getTodayIsoDate();
      setForm({
        service: initialServiceId,
        name: customerUser?.displayName || '',
        phone: customerUser?.phone || '',
        email: customerUser?.email || '',
        date: today,
        time: CLINIC_TIME_SLOTS[0],
      });
      setErrors({});
      setConfirmation(null);
      setIsSubmitting(false);
      setSyncState('synced');
      setCopiedRef(false);
    }
  }, [isOpen, initialServiceId, customerUser?.uid]);

  useEffect(() => {
    if (!isOpen || !customerUser) return;
    setForm((prev) => ({
      ...prev,
      name: prev.name || customerUser.displayName || '',
      email: prev.email || customerUser.email || '',
      phone: prev.phone || customerUser.phone || '',
    }));
  }, [isOpen, customerUser]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!customerUser) {
      onRequireSignIn?.();
      return;
    }
    const validation = validateBookingForm(form, getTodayIsoDate(), activeServices);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setIsSubmitting(true);
    const result: BookingConfirmation = {
      ...createBookingConfirmation(form, activeServices),
      userId: customerUser.uid,
    };
    saveLocalAppointment(result);
    onProfileDetailsUsed?.(form.name, form.phone);

    try {
      await createFirestoreAppointment(result, customerUser.uid);
      setSyncState('synced');
    } catch {
      // Saved locally and WhatsApp handoff remains available even if offline or quota-limited
      setSyncState('offline-fallback');
    } finally {
      setIsSubmitting(false);
      setConfirmation(result);
      onBookingConfirmed?.(result);
    }
  };

  const handleCopyRef = async () => {
    if (!confirmation) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(confirmation.referenceCode);
        setCopiedRef(true);
        window.setTimeout(() => setCopiedRef(false), 2500);
      }
    } catch {
      // Clipboard may be restricted in sandboxed iframes
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#D4AF37]/45 bg-[#111115] p-5 sm:p-6 text-[#FAF5E8] shadow-2xl max-h-[95vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#D4AF37]/25 pb-3.5">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#E5B84B] uppercase">
              Save The Paws · Appointment
            </p>
            <h2
              id="booking-modal-title"
              className="mt-0.5 font-serif-display text-xl font-semibold text-[#FAF5E8]"
            >
              {confirmation ? 'Appointment Requested' : 'Book a Clinic Visit'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking dialog"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/15 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {confirmation ? (
          <div className="py-4">
            <div
              className={`flex items-start gap-3 rounded-xl border p-4 ${
                syncState === 'synced'
                  ? 'border-[#3C8D57]/50 bg-[#122619] text-[#A7E6BA]'
                  : 'border-amber-500/45 bg-amber-950/35 text-amber-200'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Ref: {confirmation.referenceCode}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopyRef()}
                    className="inline-flex items-center gap-1 rounded-md border border-current/30 bg-black/20 px-2 py-0.5 text-[11px] font-semibold hover:bg-black/35 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    <span>{copiedRef ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="mt-0.5 text-xs opacity-90">
                  {syncState === 'synced'
                    ? 'Sent directly to our Santoshpur clinic desk. Our team will confirm your slot shortly.'
                    : 'Saved on this device. Tap Send on WhatsApp below so our clinic desk receives it right away.'}
                </p>
              </div>
            </div>

            <dl className="mt-4 space-y-2 rounded-xl border border-[#D4AF37]/30 bg-[#18181E] p-4 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-[#A9A295]">Service</dt>
                <dd className="font-semibold text-[#F4D57B]">{confirmation.serviceName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#A9A295]">Pet Parent</dt>
                <dd className="font-semibold text-[#FAF5E8]">{confirmation.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#A9A295]">Mobile</dt>
                <dd className="font-semibold text-[#FAF5E8] tabular-nums">
                  {confirmation.phone}
                </dd>
              </div>
              {confirmation.email && (
                <div className="flex justify-between gap-2">
                  <dt className="text-[#A9A295]">Email</dt>
                  <dd className="font-medium text-[#FAF5E8] truncate">{confirmation.email}</dd>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <dt className="text-[#A9A295]">Date &amp; Time</dt>
                <dd className="font-semibold text-[#FAF5E8] tabular-nums">
                  {confirmation.date} · {confirmation.time}
                </dd>
              </div>
            </dl>

            <div className="mt-4 space-y-2.5">
              <a
                href={buildBookingWhatsAppUrl(confirmation)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#1F9D55] px-6 py-3 text-sm font-semibold text-white shadow-[0_6px_20px_rgba(31,157,85,0.3)] transition-all hover:bg-[#198747]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>Send on WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-full border border-[#D4AF37]/45 bg-[#18181E] px-6 py-2.5 text-sm font-semibold text-[#FAF5E8] transition-all hover:bg-[#D4AF37]/15 cursor-pointer"
              >
                Done
              </button>
            </div>

            <p className="mt-3 text-center text-[11px] text-[#A9A295]">
              WhatsApp desk: {CLINIC_INFO.bookingOrdersWhatsappDisplay} · Clinic: +91{' '}
              {CLINIC_INFO.phoneDisplay}
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 space-y-3">
            {customerUser && (
              <div className="rounded-xl border border-[#D4AF37]/25 bg-[#18181E] px-3 py-2 text-[11px] text-[#CFC9BD]">
                Signed in as{' '}
                <span className="font-semibold text-[#F4D57B]">{customerUser.email}</span> · Track
                live status in <strong>My Bookings</strong>.
              </div>
            )}

            {/* Service Dropdown (preselected from card) */}
            <div>
              <label
                htmlFor="booking-service"
                className="block text-xs font-semibold text-[#F4D57B]"
              >
                Service
              </label>
              <select
                id="booking-service"
                value={form.service}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    service: e.target.value as ServiceId,
                  }))
                }
                className="mt-1 w-full rounded-xl border border-[#D4AF37]/35 bg-[#18181E] px-3.5 py-2.5 text-sm text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              >
                {activeServices.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name}
                  </option>
                ))}
              </select>
              {errors.service && (
                <p className="mt-1 text-xs text-rose-400">{errors.service}</p>
              )}
            </div>

            {/* Name */}
            <div>
              <label
                htmlFor="booking-name"
                className="block text-xs font-semibold text-[#F4D57B]"
              >
                Your Name
              </label>
              <input
                id="booking-name"
                type="text"
                required
                placeholder="e.g. Aritra Baul"
                value={form.name}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, name: e.target.value }));
                  if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                className="mt-1 w-full rounded-xl border border-[#D4AF37]/35 bg-[#18181E] px-3.5 py-2 text-sm text-[#FAF5E8] placeholder:text-[#787166] focus:border-[#E5B84B] focus:outline-none"
              />
              {errors.name && (
                <p className="mt-1 text-xs text-rose-400">{errors.name}</p>
              )}
            </div>

            {/* Phone (10 digits strictly) & Email (optional) */}
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="booking-phone"
                  className="block text-xs font-semibold text-[#F4D57B]"
                >
                  Mobile (10 digits)
                </label>
                <input
                  id="booking-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  placeholder="9804442232"
                  value={form.phone}
                  onChange={(e) => {
                    const digits = sanitizePhoneInput(e.target.value);
                    setForm((prev) => ({ ...prev, phone: digits }));
                    if (errors.phone) setErrors((prev) => ({ ...prev, phone: undefined }));
                  }}
                  className="mt-1 w-full min-w-0 rounded-xl border border-[#D4AF37]/35 bg-[#18181E] px-3 py-2 text-sm text-[#FAF5E8] tabular-nums placeholder:text-[#787166] focus:border-[#E5B84B] focus:outline-none"
                />
                {errors.phone && (
                  <p className="mt-1 text-xs text-rose-400">{errors.phone}</p>
                )}
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="booking-email"
                  className="block text-xs font-semibold text-[#F4D57B]"
                >
                  Email <span className="font-normal text-[#A9A295]">(Optional)</span>
                </label>
                <input
                  id="booking-email"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, email: e.target.value }));
                    if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  className="mt-1 w-full min-w-0 rounded-xl border border-[#D4AF37]/35 bg-[#18181E] px-3 py-2 text-sm text-[#FAF5E8] placeholder:text-[#787166] focus:border-[#E5B84B] focus:outline-none"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-400">{errors.email}</p>
                )}
              </div>
            </div>

            {/* Date & Time Slot */}
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="booking-date"
                  className="block text-xs font-semibold text-[#F4D57B]"
                >
                  Preferred Date
                </label>
                <input
                  id="booking-date"
                  type="date"
                  required
                  min={getTodayIsoDate()}
                  value={form.date}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, date: e.target.value }));
                    if (errors.date) setErrors((prev) => ({ ...prev, date: undefined }));
                  }}
                  className="mt-1 w-full min-w-0 rounded-xl border border-[#D4AF37]/35 bg-[#18181E] px-3 py-2 text-sm text-[#FAF5E8] tabular-nums focus:border-[#E5B84B] focus:outline-none"
                />
                {errors.date && (
                  <p className="mt-1 text-xs text-rose-400">{errors.date}</p>
                )}
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="booking-time"
                  className="block text-xs font-semibold text-[#F4D57B]"
                >
                  Preferred Time
                </label>
                <select
                  id="booking-time"
                  value={form.time}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, time: e.target.value }));
                    if (errors.time) setErrors((prev) => ({ ...prev, time: undefined }));
                  }}
                  className="mt-1 w-full rounded-xl border border-[#D4AF37]/35 bg-[#18181E] px-3 py-2 text-sm text-[#FAF5E8] tabular-nums focus:border-[#E5B84B] focus:outline-none"
                >
                  {CLINIC_TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
                {errors.time && (
                  <p className="mt-1 text-xs text-rose-400">{errors.time}</p>
                )}
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] via-[#D4AF37] to-[#C29327] px-6 py-3 text-sm font-semibold text-[#09090B] shadow-[0_6px_20px_rgba(212,175,55,0.25)] transition-all hover:brightness-110 disabled:opacity-65 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B] cursor-pointer"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Sending to Clinic…</span>
                  </>
                ) : (
                  'Confirm Appointment'
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
