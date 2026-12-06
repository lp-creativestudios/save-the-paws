import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  ReceiptText,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  buildBookingWhatsAppUrl,
  getSavedLocalAppointments,
  sanitizePhoneInput,
  type AppointmentStatus,
  type ClinicAppointmentRecord,
} from '../utils/booking';
import { formatInr } from '../utils/cart';
import { getUserInitials, type CustomerSessionUser } from '../utils/customerAuth';
import {
  subscribeCustomerAppointments,
  subscribeCustomerPickupOrders,
} from '../utils/firebaseStoreSync';
import {
  buildOrderWhatsAppUrl,
  getSavedPickupOrders,
  type PickupOrder,
  type PickupOrderStatus,
} from '../utils/orders';
import { OrderConfirmationModal } from './OrderConfirmationModal';

interface CustomerAccountDrawerProps {
  isOpen: boolean;
  user: CustomerSessionUser;
  onClose: () => void;
  onSignOut: () => void;
  onSavePhone: (phone: string, displayName: string) => Promise<void>;
  onBookAppointment: () => void;
  onBrowseStore: () => void;
}

function formatShortDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

function appointmentBadgeClass(status: AppointmentStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'border-emerald-500/45 bg-emerald-950/50 text-emerald-300';
    case 'Completed':
      return 'border-sky-500/45 bg-sky-950/50 text-sky-300';
    case 'Cancelled':
      return 'border-rose-500/45 bg-rose-950/50 text-rose-300';
    default:
      return 'border-amber-500/45 bg-amber-950/50 text-amber-200';
  }
}

function orderBadgeClass(status: PickupOrderStatus): string {
  switch (status) {
    case 'Ready for Pickup':
      return 'border-emerald-500/45 bg-emerald-950/50 text-emerald-300';
    case 'Completed':
      return 'border-sky-500/45 bg-sky-950/50 text-sky-300';
    case 'Cancelled':
      return 'border-rose-500/45 bg-rose-950/50 text-rose-300';
    default:
      return 'border-amber-500/45 bg-amber-950/50 text-amber-200';
  }
}

export const CustomerAccountDrawer: React.FC<CustomerAccountDrawerProps> = ({
  isOpen,
  user,
  onClose,
  onSignOut,
  onSavePhone,
  onBookAppointment,
  onBrowseStore,
}) => {
  const [activeTab, setActiveTab] = useState<'bookings' | 'orders'>('bookings');
  const [remoteAppointments, setRemoteAppointments] = useState<ClinicAppointmentRecord[]>([]);
  const [remoteOrders, setRemoteOrders] = useState<PickupOrder[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [phoneInput, setPhoneInput] = useState(user.phone || '');
  const [editingPhone, setEditingPhone] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneFeedback, setPhoneFeedback] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState<PickupOrder | null>(null);

  useEffect(() => {
    setPhoneInput(user.phone || '');
  }, [user.phone]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user.photoURL]);

  // Attach user-scoped Firestore listeners ONLY while drawer is open (0 reads during normal browsing)
  useEffect(() => {
    if (!isOpen || !user.uid) return;
    setLoadingBookings(true);
    setLoadingOrders(true);

    const unsubAppointments = subscribeCustomerAppointments(
      user.uid,
      (items) => {
        setRemoteAppointments(items);
        setLoadingBookings(false);
      },
      () => {
        setLoadingBookings(false);
      }
    );

    const unsubOrders = subscribeCustomerPickupOrders(
      user.uid,
      (items) => {
        setRemoteOrders(items);
        setLoadingOrders(false);
      },
      () => {
        setLoadingOrders(false);
      }
    );

    return () => {
      unsubAppointments();
      unsubOrders();
    };
  }, [isOpen, user.uid]);

  useEffect(() => {
    if (!isOpen || selectedReceiptOrder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, selectedReceiptOrder, onClose]);

  const appointments = useMemo(() => {
    const map = new Map<string, ClinicAppointmentRecord>();
    for (const item of remoteAppointments) {
      map.set(item.id, item);
    }
    if (isOpen) {
      const localItems = getSavedLocalAppointments().filter(
        (b) => b.userId === user.uid || (b.email && b.email.toLowerCase() === user.email.toLowerCase())
      );
      for (const local of localItems) {
        if (!map.has(local.id)) {
          map.set(local.id, local);
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }, [isOpen, remoteAppointments, user.uid, user.email]);

  const orders = useMemo(() => {
    const map = new Map<string, PickupOrder>();
    for (const item of remoteOrders) {
      map.set(item.orderId, item);
    }
    if (isOpen) {
      const localItems = getSavedPickupOrders().filter(
        (o) =>
          o.userId === user.uid ||
          (o.customerEmail && o.customerEmail.toLowerCase() === user.email.toLowerCase())
      );
      for (const local of localItems) {
        if (!map.has(local.orderId)) {
          map.set(local.orderId, local);
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }, [isOpen, remoteOrders, user.uid, user.email]);

  const handleSavePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = sanitizePhoneInput(phoneInput);
    if (digits.length !== 10) {
      setPhoneError('Enter a valid 10-digit mobile number.');
      return;
    }
    setPhoneError('');
    setSavingPhone(true);
    try {
      await onSavePhone(digits, user.displayName);
      setEditingPhone(false);
      setPhoneFeedback('Mobile saved');
      window.setTimeout(() => setPhoneFeedback(''), 2500);
    } catch {
      setPhoneError('Could not save mobile right now. Please try again.');
    } finally {
      setSavingPhone(false);
    }
  };

  if (!isOpen && !selectedReceiptOrder) return null;

  return (
    <>
      {isOpen && !selectedReceiptOrder && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="My Save The Paws account"
          onClick={onClose}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[#D4AF37]/35 bg-[#111115] text-[#FAF5E8] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="border-b border-[#D4AF37]/25 px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {user.photoURL && !avatarFailed ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarFailed(true)}
                      className="h-11 w-11 shrink-0 rounded-full border border-[#D4AF37]/55 object-cover"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/55 bg-[#1C1B15] text-sm font-bold text-[#F4D57B]">
                      {getUserInitials(user.displayName, user.email)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <h2 className="font-serif-display text-lg font-semibold text-[#FAF5E8] truncate">
                      {user.displayName}
                    </h2>
                    <p className="text-xs text-[#A9A295] truncate">{user.email}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close account panel"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Saved Mobile Number Bar */}
              <div className="mt-3.5 rounded-xl border border-[#D4AF37]/25 bg-[#17171E] px-3 py-2.5">
                {!editingPhone ? (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-[#E5B84B]" />
                      <div className="min-w-0">
                        <p className="text-[10.5px] uppercase tracking-wider text-[#9A9386]">
                          Saved Mobile (Auto-Fill)
                        </p>
                        <p className="text-xs font-medium text-[#FAF5E8] tabular-nums truncate">
                          {user.phone ? `+91 ${user.phone}` : 'Not added yet'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {phoneFeedback && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                          <Check className="h-3 w-3" />
                          {phoneFeedback}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneInput(user.phone || '');
                          setPhoneError('');
                          setEditingPhone(true);
                        }}
                        className="rounded-lg border border-[#D4AF37]/35 bg-[#22222B] px-2.5 py-1 text-[11px] font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer"
                      >
                        {user.phone ? 'Edit' : 'Add'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(e) => void handleSavePhoneSubmit(e)} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={phoneInput}
                        onChange={(e) => {
                          setPhoneInput(sanitizePhoneInput(e.target.value));
                          setPhoneError('');
                        }}
                        placeholder="10-digit mobile number"
                        aria-label="Saved 10-digit mobile number"
                        className="flex-1 rounded-lg border border-[#D4AF37]/35 bg-[#111115] px-2.5 py-1.5 text-xs text-[#FAF5E8] tabular-nums placeholder:text-[#787166] focus:border-[#E5B84B] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingPhone}
                        className="rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-bold text-[#09090B] hover:brightness-110 disabled:opacity-60 cursor-pointer"
                      >
                        {savingPhone ? 'Saving…' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPhone(false);
                          setPhoneError('');
                        }}
                        className="rounded-lg border border-[#D4AF37]/30 px-2 py-1.5 text-xs text-[#A9A295] hover:text-[#FAF5E8] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    {phoneError && <p className="text-[11px] text-rose-400">{phoneError}</p>}
                  </form>
                )}
              </div>

              {/* Tabs */}
              <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#17171E] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'bookings'
                      ? 'bg-[#D4AF37]/20 text-[#F4D57B]'
                      : 'text-[#A9A295] hover:text-[#FAF5E8]'
                  }`}
                >
                  <CalendarCheck className="h-3.5 w-3.5" />
                  <span>My Bookings ({appointments.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'orders'
                      ? 'bg-[#D4AF37]/20 text-[#F4D57B]'
                      : 'text-[#A9A295] hover:text-[#FAF5E8]'
                  }`}
                >
                  <ReceiptText className="h-3.5 w-3.5" />
                  <span>My Orders ({orders.length})</span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {activeTab === 'bookings' ? (
                loadingBookings && appointments.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-14 text-[#A9A295]">
                    <Loader2 className="h-6 w-6 animate-spin text-[#E5B84B]" />
                    <p className="mt-2.5 text-xs">Loading your clinic bookings…</p>
                  </div>
                ) : appointments.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#E5B84B]">
                      <CalendarCheck className="h-6 w-6" />
                    </div>
                    <p className="mt-4 font-serif-display text-lg font-semibold text-[#FAF5E8]">
                      No clinic bookings yet
                    </p>
                    <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#A9A295]">
                      Book a veterinary consultation, vaccination, grooming, or boarding visit and
                      track live clinic confirmation right here.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onBookAppointment();
                      }}
                      className="mt-5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
                    >
                      Book a Clinic Visit
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {appointments.map((apt) => (
                      <div
                        key={apt.id}
                        className="rounded-xl border border-[#D4AF37]/25 bg-[#18181E] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-bold text-[#F4D57B]">
                              {apt.referenceCode}
                            </p>
                            <h3 className="mt-0.5 text-sm font-semibold text-[#FAF5E8]">
                              {apt.serviceName}
                            </h3>
                          </div>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${appointmentBadgeClass(
                              apt.status
                            )}`}
                          >
                            {apt.status}
                          </span>
                        </div>

                        <div className="text-xs text-[#CFC9BD] tabular-nums">
                          <span className="font-medium text-[#FAF5E8]">{apt.date}</span> ·{' '}
                          {apt.time}
                        </div>

                        {apt.staffNotes && (
                          <div className="rounded-lg border border-[#D4AF37]/25 bg-[#111115] px-3 py-2 text-[11.5px] text-[#E6DFD1]">
                            <span className="font-semibold text-[#E5B84B]">Clinic note: </span>
                            {apt.staffNotes}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-[#8E8779]">
                            {formatShortDateTime(apt.createdAt)}
                          </span>
                          <a
                            href={buildBookingWhatsAppUrl(apt)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F9D55] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#198747]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : loadingOrders && orders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-14 text-[#A9A295]">
                  <Loader2 className="h-6 w-6 animate-spin text-[#E5B84B]" />
                  <p className="mt-2.5 text-xs">Loading your pickup orders…</p>
                </div>
              ) : orders.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#E5B84B]">
                    <ShoppingBag className="h-6 w-6" />
                  </div>
                  <p className="mt-4 font-serif-display text-lg font-semibold text-[#FAF5E8]">
                    No pickup orders yet
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#A9A295]">
                    Reserve pet food, treats, or grooming essentials online and pay at our
                    Santoshpur store counter when ready.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onBrowseStore();
                    }}
                    className="mt-5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
                  >
                    Explore Pet Store
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {orders.map((order) => (
                    <div
                      key={order.orderId}
                      className="rounded-xl border border-[#D4AF37]/25 bg-[#18181E] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-[#F4D57B] truncate">
                            {order.orderId}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#A9A295]">
                            {formatShortDateTime(order.createdAt)} · {order.totals.itemCount}{' '}
                            {order.totals.itemCount === 1 ? 'item' : 'items'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${orderBadgeClass(
                            order.status
                          )}`}
                        >
                          {order.status}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <p className="text-[#CFC9BD] truncate">
                          {order.items.map((i) => `${i.quantity}x ${i.product.name}`).join(', ')}
                        </p>
                        <span className="shrink-0 font-semibold text-[#FAF5E8] tabular-nums">
                          {formatInr(order.totals.total)}
                        </span>
                      </div>

                      {order.staffNotes && (
                        <div className="rounded-lg border border-[#D4AF37]/25 bg-[#111115] px-3 py-2 text-[11.5px] text-[#E6DFD1]">
                          <span className="font-semibold text-[#E5B84B]">Store note: </span>
                          {order.staffNotes}
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedReceiptOrder(order)}
                          className="flex-1 rounded-lg border border-[#D4AF37]/40 bg-[#22222B] px-3 py-1.5 text-xs font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer"
                        >
                          View Receipt
                        </button>
                        <a
                          href={buildOrderWhatsAppUrl(order)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1F9D55] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#198747]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-[#D4AF37]/25 bg-[#0A0A0D] px-5 py-3.5 flex items-center justify-between gap-3">
              <p className="text-[11px] text-[#8E8779] truncate">
                Signed in with Google
              </p>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/35 bg-[#18181E] px-3.5 py-1.5 text-xs font-semibold text-[#E6DFD1] transition-colors hover:border-rose-500/45 hover:bg-rose-950/35 hover:text-rose-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <OrderConfirmationModal
        isOpen={selectedReceiptOrder !== null}
        order={selectedReceiptOrder}
        syncState="saved"
        onClose={() => setSelectedReceiptOrder(null)}
      />
    </>
  );
};
