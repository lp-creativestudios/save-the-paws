import React, { useEffect, useState } from 'react';
import { CheckCircle2, X } from 'lucide-react';
import { CLINIC_INFO, CLINIC_SERVICES, type ClinicService, type ServiceId } from '../data/clinicData';
import {
  CLINIC_TIME_SLOTS,
  createBookingConfirmation,
  getTodayIsoDate,
  sanitizePhoneInput,
  validateBookingForm,
  type BookingConfirmation,
  type BookingFormInput,
} from '../utils/booking';

interface BookingModalProps {
  isOpen: boolean;
  initialServiceId: ServiceId;
  services?: ClinicService[];
  onClose: () => void;
  onBookingConfirmed?: (booking: BookingConfirmation) => void;
}

export const BookingModal: React.FC<BookingModalProps> = ({
  isOpen,
  initialServiceId,
  services = CLINIC_SERVICES,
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

  useEffect(() => {
    if (isOpen) {
      const today = getTodayIsoDate();
      setForm({
        service: initialServiceId,
        name: '',
        phone: '',
        email: '',
        date: today,
        time: CLINIC_TIME_SLOTS[0],
      });
      setErrors({});
      setConfirmation(null);
    }
  }, [isOpen, initialServiceId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateBookingForm(form, getTodayIsoDate(), activeServices);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    const result = createBookingConfirmation(form, activeServices);
    setConfirmation(result);
    onBookingConfirmed?.(result);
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
            <div className="flex items-center gap-3 rounded-xl border border-[#3C8D57]/50 bg-[#122619] p-4 text-[#A7E6BA]">
              <CheckCircle2 className="h-6 w-6 shrink-0" />
              <div>
                <p className="text-sm font-semibold">
                  Booking Confirmed ({confirmation.referenceCode})
                </p>
                <p className="text-xs opacity-90">
                  We look forward to welcoming you and your pet at our Santoshpur clinic.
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

            <p className="mt-3 text-center text-[11px] text-[#A9A295]">
              Need to reschedule? Call +91 {CLINIC_INFO.phoneDisplay}
            </p>

            <button
              type="button"
              onClick={onClose}
              className="mt-4 w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 text-sm font-semibold text-[#09090B] transition-all hover:brightness-110 cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3">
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
                className="w-full rounded-full bg-gradient-to-r from-[#E5B84B] via-[#D4AF37] to-[#C29327] px-6 py-3 text-sm font-semibold text-[#09090B] shadow-[0_6px_20px_rgba(212,175,55,0.25)] transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B] cursor-pointer"
              >
                Confirm Appointment
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
