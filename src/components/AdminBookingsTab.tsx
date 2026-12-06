import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
  Search,
  StickyNote,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  APPOINTMENT_STATUSES,
  buildBookingStaffReplyWhatsAppUrl,
  type AppointmentStatus,
  type ClinicAppointmentRecord,
} from '../utils/booking';

interface AdminBookingsTabProps {
  appointments: ClinicAppointmentRecord[];
  onUpdateStatus: (
    appointment: ClinicAppointmentRecord,
    status: AppointmentStatus,
    staffNotes?: string
  ) => Promise<void>;
  onDelete: (appointment: ClinicAppointmentRecord) => Promise<void>;
}

const STATUS_BADGE_STYLES: Record<AppointmentStatus, string> = {
  Pending: 'border-amber-500/45 bg-amber-950/45 text-amber-200',
  Confirmed: 'border-sky-500/45 bg-sky-950/45 text-sky-200',
  Completed: 'border-[#2E7D4A]/50 bg-[#122619] text-[#86EFAC]',
  Cancelled: 'border-rose-500/45 bg-rose-950/45 text-rose-200',
};

function formatSubmittedAt(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

export const AdminBookingsTab: React.FC<AdminBookingsTabProps> = ({
  appointments,
  onUpdateStatus,
  onDelete,
}) => {
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notesDraftById, setNotesDraftById] = useState<Record<string, string>>({});
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const counts = useMemo(() => {
    const summary: Record<AppointmentStatus, number> = {
      Pending: 0,
      Confirmed: 0,
      Completed: 0,
      Cancelled: 0,
    };
    for (const apt of appointments) {
      if (apt.status in summary) summary[apt.status] += 1;
    }
    return summary;
  }, [appointments]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((apt) => {
      if (statusFilter !== 'all' && apt.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${apt.referenceCode} ${apt.name} ${apt.phone} ${apt.email ?? ''} ${apt.serviceName} ${apt.date} ${apt.time} ${apt.staffNotes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [appointments, statusFilter, searchQuery]);

  const handleStatusChange = async (
    apt: ClinicAppointmentRecord,
    nextStatus: AppointmentStatus
  ) => {
    setBusyId(apt.id);
    setFeedbackMsg('');
    try {
      const draftNotes = notesDraftById[apt.id];
      await onUpdateStatus(
        apt,
        nextStatus,
        draftNotes !== undefined ? draftNotes : apt.staffNotes
      );
      setFeedbackMsg(`Marked ${apt.referenceCode} as ${nextStatus}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNotes = async (apt: ClinicAppointmentRecord) => {
    setBusyId(apt.id);
    setFeedbackMsg('');
    try {
      const notes = notesDraftById[apt.id] ?? apt.staffNotes ?? '';
      await onUpdateStatus(apt, apt.status, notes);
      setFeedbackMsg(`Saved staff notes for ${apt.referenceCode}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (apt: ClinicAppointmentRecord) => {
    setBusyId(apt.id);
    setFeedbackMsg('');
    try {
      await onDelete(apt);
      setConfirmDeleteId(null);
      setFeedbackMsg(`Deleted booking ${apt.referenceCode}.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
            Clinic Appointments ({appointments.length})
          </h2>
          <p className="text-xs text-[#A9A295]">
            Live veterinary &amp; grooming visit requests submitted by pet parents from the website.
          </p>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 px-3.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              Pending
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#FAF5E8] tabular-nums">
              {counts.Pending}
            </p>
          </div>
          <div className="rounded-xl border border-sky-500/35 bg-sky-950/25 px-3.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              Confirmed
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#FAF5E8] tabular-nums">
              {counts.Confirmed}
            </p>
          </div>
          <div className="rounded-xl border border-[#2E7D4A]/45 bg-[#122619]/70 px-3.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#86EFAC]">
              Completed
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#FAF5E8] tabular-nums">
              {counts.Completed}
            </p>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 px-3.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
              Cancelled
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#FAF5E8] tabular-nums">
              {counts.Cancelled}
            </p>
          </div>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 md:max-w-md">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E5B84B]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by ref code, pet parent, phone, or service..."
            aria-label="Search clinic appointments"
            className="w-full rounded-full border border-[#D4AF37]/35 bg-[#121217] py-2.5 pl-10 pr-4 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...APPOINTMENT_STATUSES] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                  : 'border border-[#D4AF37]/25 bg-[#17171F] text-[#C7C1B5] hover:text-white'
              }`}
            >
              {status === 'all' ? `All (${appointments.length})` : `${status} (${counts[status]})`}
            </button>
          ))}
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-xl border border-[#2E7D4A]/45 bg-[#122619] px-4 py-2.5 text-xs font-medium text-[#86EFAC]">
          {feedbackMsg}
        </div>
      )}

      {/* Appointment Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-10 text-center">
          <Calendar className="mx-auto h-8 w-8 text-[#E5B84B]/70" />
          <p className="mt-3 font-serif-display text-lg font-semibold text-[#FAF5E8]">
            {appointments.length === 0
              ? 'No clinic bookings received yet'
              : 'No bookings match your current filter'}
          </p>
          <p className="mt-1 text-xs text-[#A9A295]">
            New appointments submitted via &ldquo;Book a Clinic Visit&rdquo; appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filtered.map((apt) => {
            const isBusy = busyId === apt.id;
            const currentNotes = notesDraftById[apt.id] ?? apt.staffNotes ?? '';
            const notesDirty =
              notesDraftById[apt.id] !== undefined &&
              notesDraftById[apt.id] !== (apt.staffNotes ?? '');

            return (
              <div
                key={apt.id}
                className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#F4D57B]">
                        {apt.referenceCode}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_BADGE_STYLES[apt.status]}`}
                      >
                        {apt.status}
                      </span>
                      <span className="rounded-full border border-[#D4AF37]/25 bg-[#1B1B24] px-2.5 py-0.5 text-[11px] font-medium text-[#FAF5E8]">
                        {apt.serviceName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CFC9BD]">
                      <span>
                        Pet Parent: <strong className="text-[#FAF5E8]">{apt.name}</strong>
                      </span>
                      <a
                        href={`tel:+91${apt.phone}`}
                        className="inline-flex items-center gap-1 font-medium text-[#F4D57B] hover:underline tabular-nums"
                      >
                        <Phone className="h-3 w-3" />
                        <span>+91 {apt.phone}</span>
                      </a>
                      {apt.email && <span className="text-[#A9A295]">{apt.email}</span>}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#FAF5E8] tabular-nums">
                        <Calendar className="h-3.5 w-3.5 text-[#E5B84B]" />
                        <span>{apt.date}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#FAF5E8] tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-[#E5B84B]" />
                        <span>{apt.time}</span>
                      </span>
                      <span className="text-[11px] text-[#8E8779]">
                        Requested {formatSubmittedAt(apt.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Quick WhatsApp + Status Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildBookingStaffReplyWhatsAppUrl(apt)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1F9D55] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#198747]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    {apt.status !== 'Confirmed' && apt.status !== 'Completed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(apt, 'Confirmed')}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-500/45 bg-sky-950/40 px-3.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Confirm</span>
                      </button>
                    )}

                    {apt.status !== 'Completed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(apt, 'Completed')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#2E7D4A]/50 bg-[#122619] px-3.5 py-1.5 text-xs font-semibold text-[#86EFAC] hover:bg-[#1A3825] disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Complete</span>
                      </button>
                    )}

                    {apt.status !== 'Cancelled' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(apt, 'Cancelled')}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-950/35 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}

                    {confirmDeleteId === apt.id ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/45 bg-rose-950/50 px-2.5 py-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmDelete(apt)}
                          className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-500 cursor-pointer"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-[11px] text-[#CFC9BD] px-1 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(apt.id)}
                        aria-label={`Delete booking ${apt.referenceCode}`}
                        className="rounded-full border border-rose-500/30 bg-rose-950/30 p-1.5 text-rose-300 hover:bg-rose-900/50 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Staff Notes Row */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 border-t border-[#D4AF37]/15 pt-3">
                  <div className="relative flex-1">
                    <StickyNote className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A9A295]" />
                    <input
                      type="text"
                      maxLength={500}
                      value={currentNotes}
                      onChange={(e) =>
                        setNotesDraftById((prev) => ({ ...prev, [apt.id]: e.target.value }))
                      }
                      placeholder="Add internal clinic note (e.g. pet breed, doctor assigned, rescheduled slot)..."
                      aria-label={`Staff notes for ${apt.referenceCode}`}
                      className="w-full rounded-xl border border-[#D4AF37]/25 bg-[#181820] py-2 pl-9 pr-3 text-xs text-[#FAF5E8] placeholder:text-[#787166] focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  {notesDirty && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveNotes(apt)}
                      className="rounded-xl bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-4 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      Save Note
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
