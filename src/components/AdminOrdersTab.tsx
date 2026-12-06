import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  PackageCheck,
  Phone,
  Search,
  ShoppingBag,
  StickyNote,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatInr } from '../utils/cart';
import {
  buildOrderStaffReplyWhatsAppUrl,
  PICKUP_ORDER_STATUSES,
  type PickupOrder,
  type PickupOrderStatus,
} from '../utils/orders';

interface AdminOrdersTabProps {
  orders: PickupOrder[];
  onUpdateStatus: (
    order: PickupOrder,
    status: PickupOrderStatus,
    staffNotes?: string
  ) => Promise<void>;
  onDelete: (order: PickupOrder) => Promise<void>;
}

const ORDER_STATUS_STYLES: Record<PickupOrderStatus, string> = {
  Pending: 'border-amber-500/45 bg-amber-950/45 text-amber-200',
  Confirmed: 'border-sky-500/45 bg-sky-950/45 text-sky-200',
  'Ready for Pickup': 'border-[#E5B84B]/55 bg-[#D4AF37]/20 text-[#F4D57B]',
  Completed: 'border-[#2E7D4A]/50 bg-[#122619] text-[#86EFAC]',
  Cancelled: 'border-rose-500/45 bg-rose-950/45 text-rose-200',
};

function formatPlacedAt(iso: string): string {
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

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  orders,
  onUpdateStatus,
  onDelete,
}) => {
  const [statusFilter, setStatusFilter] = useState<PickupOrderStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notesDraftById, setNotesDraftById] = useState<Record<string, string>>({});
  const [feedbackMsg, setFeedbackMsg] = useState('');

  const { counts, activeRevenue } = useMemo(() => {
    const summary: Record<PickupOrderStatus, number> = {
      Pending: 0,
      Confirmed: 0,
      'Ready for Pickup': 0,
      Completed: 0,
      Cancelled: 0,
    };
    let rev = 0;
    for (const order of orders) {
      if (order.status in summary) summary[order.status] += 1;
      if (order.status !== 'Cancelled') {
        rev += order.totals.total;
      }
    }
    return { counts: summary, activeRevenue: rev };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (q) {
        const itemsText = order.items.map((i) => `${i.product.name} ${i.product.brand}`).join(' ');
        const hay =
          `${order.orderId} ${order.customerName} ${order.customerPhone} ${itemsText} ${order.totals.appliedPromo ?? ''} ${order.staffNotes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, statusFilter, searchQuery]);

  const handleStatusChange = async (order: PickupOrder, nextStatus: PickupOrderStatus) => {
    setBusyId(order.orderId);
    setFeedbackMsg('');
    try {
      const draftNotes = notesDraftById[order.orderId];
      await onUpdateStatus(
        order,
        nextStatus,
        draftNotes !== undefined ? draftNotes : order.staffNotes
      );
      setFeedbackMsg(`Updated order ${order.orderId} to ${nextStatus}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNotes = async (order: PickupOrder) => {
    setBusyId(order.orderId);
    setFeedbackMsg('');
    try {
      const notes = notesDraftById[order.orderId] ?? order.staffNotes ?? '';
      await onUpdateStatus(order, order.status, notes);
      setFeedbackMsg(`Saved staff notes for ${order.orderId}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (order: PickupOrder) => {
    setBusyId(order.orderId);
    setFeedbackMsg('');
    try {
      await onDelete(order);
      setConfirmDeleteId(null);
      setFeedbackMsg(`Deleted order ${order.orderId}.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
            Store Pickup Orders ({orders.length})
          </h2>
          <p className="text-xs text-[#A9A295]">
            Live store pickup reservations placed by shoppers. Mark orders Confirmed, Ready for Pickup, or Completed.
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
          <div className="rounded-xl border border-[#E5B84B]/40 bg-[#D4AF37]/15 px-3.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#F4D57B]">
              Ready
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#FAF5E8] tabular-nums">
              {counts['Ready for Pickup']}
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
          <div className="rounded-xl border border-[#D4AF37]/30 bg-[#181822] px-3.5 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#CFC9BD]">
              Order Value
            </p>
            <p className="mt-0.5 text-lg font-bold text-[#F4D57B] tabular-nums">
              {formatInr(activeRevenue)}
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
            placeholder="Search by Order ID, customer, mobile, or product..."
            aria-label="Search store pickup orders"
            className="w-full rounded-full border border-[#D4AF37]/35 bg-[#121217] py-2.5 pl-10 pr-4 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...PICKUP_ORDER_STATUSES] as const).map((status) => (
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
              {status === 'all' ? `All (${orders.length})` : `${status} (${counts[status]})`}
            </button>
          ))}
        </div>
      </div>

      {feedbackMsg && (
        <div className="rounded-xl border border-[#2E7D4A]/45 bg-[#122619] px-4 py-2.5 text-xs font-medium text-[#86EFAC]">
          {feedbackMsg}
        </div>
      )}

      {/* Pickup Order Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-10 text-center">
          <ShoppingBag className="mx-auto h-8 w-8 text-[#E5B84B]/70" />
          <p className="mt-3 font-serif-display text-lg font-semibold text-[#FAF5E8]">
            {orders.length === 0
              ? 'No store pickup orders received yet'
              : 'No orders match your current filter'}
          </p>
          <p className="mt-1 text-xs text-[#A9A295]">
            When shoppers reserve items for Santoshpur pickup, their orders appear here live.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((order) => {
            const isBusy = busyId === order.orderId;
            const currentNotes = notesDraftById[order.orderId] ?? order.staffNotes ?? '';
            const notesDirty =
              notesDraftById[order.orderId] !== undefined &&
              notesDraftById[order.orderId] !== (order.staffNotes ?? '');

            return (
              <div
                key={order.orderId}
                className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-4 sm:p-5 shadow-lg space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[#F4D57B]">
                        {order.orderId}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ORDER_STATUS_STYLES[order.status]}`}
                      >
                        {order.status}
                      </span>
                      <span className="rounded-full border border-[#D4AF37]/25 bg-[#1B1B24] px-2.5 py-0.5 text-[11px] font-semibold text-[#FAF5E8] tabular-nums">
                        {formatInr(order.totals.total)} · {order.totals.itemCount}{' '}
                        {order.totals.itemCount === 1 ? 'item' : 'items'}
                      </span>
                      {order.totals.appliedPromo && (
                        <span className="rounded-full border border-[#2E7D4A]/45 bg-[#122619] px-2.5 py-0.5 text-[10.5px] font-mono font-semibold text-[#86EFAC]">
                          Promo: {order.totals.appliedPromo}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CFC9BD]">
                      <span>
                        Customer: <strong className="text-[#FAF5E8]">{order.customerName}</strong>
                      </span>
                      <a
                        href={`tel:+91${order.customerPhone}`}
                        className="inline-flex items-center gap-1 font-medium text-[#F4D57B] hover:underline tabular-nums"
                      >
                        <Phone className="h-3 w-3" />
                        <span>+91 {order.customerPhone}</span>
                      </a>
                      <span className="text-[11px] text-[#8E8779]">
                        Placed {formatPlacedAt(order.createdAt)}
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={buildOrderStaffReplyWhatsAppUrl(order)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1F9D55] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#198747]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    {order.status === 'Pending' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(order, 'Confirmed')}
                        className="inline-flex items-center gap-1 rounded-full border border-sky-500/45 bg-sky-950/40 px-3.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Confirm</span>
                      </button>
                    )}

                    {order.status !== 'Ready for Pickup' &&
                      order.status !== 'Completed' &&
                      order.status !== 'Cancelled' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusChange(order, 'Ready for Pickup')}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5B84B]/55 bg-[#D4AF37]/20 px-3.5 py-1.5 text-xs font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/30 disabled:opacity-50 cursor-pointer"
                        >
                          <PackageCheck className="h-3.5 w-3.5" />
                          <span>Ready</span>
                        </button>
                      )}

                    {order.status !== 'Completed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(order, 'Completed')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#2E7D4A]/50 bg-[#122619] px-3.5 py-1.5 text-xs font-semibold text-[#86EFAC] hover:bg-[#1A3825] disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Complete</span>
                      </button>
                    )}

                    {order.status !== 'Cancelled' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleStatusChange(order, 'Cancelled')}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-950/35 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}

                    {confirmDeleteId === order.orderId ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/45 bg-rose-950/50 px-2.5 py-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleConfirmDelete(order)}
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
                        onClick={() => setConfirmDeleteId(order.orderId)}
                        aria-label={`Delete order ${order.orderId}`}
                        className="rounded-full border border-rose-500/30 bg-rose-950/30 p-1.5 text-rose-300 hover:bg-rose-900/50 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Itemized Products List */}
                <div className="rounded-xl border border-[#D4AF37]/20 bg-[#17171F] p-3.5 text-xs space-y-2">
                  {order.items.map(({ product, quantity }, idx) => (
                    <div
                      key={`${product.id}-${idx}`}
                      className="flex items-center justify-between gap-2 text-[#CFC9BD]"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-semibold text-[#FAF5E8]">{quantity}x</span>{' '}
                        <span className="text-[#FAF5E8]">{product.name}</span>
                        {product.unit && (
                          <span className="ml-1.5 text-[11px] text-[#E5B84B]">({product.unit})</span>
                        )}
                      </div>
                      <span className="shrink-0 font-semibold text-[#F4D57B] tabular-nums">
                        {formatInr(product.price * quantity)}
                      </span>
                    </div>
                  ))}
                  {order.totals.discountAmount > 0 && (
                    <div className="flex justify-between border-t border-[#D4AF37]/15 pt-2 text-[11px] text-[#86EFAC]">
                      <span>Coupon Discount</span>
                      <span className="tabular-nums">-{formatInr(order.totals.discountAmount)}</span>
                    </div>
                  )}
                </div>

                {/* Staff Notes Row */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <StickyNote className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A9A295]" />
                    <input
                      type="text"
                      maxLength={500}
                      value={currentNotes}
                      onChange={(e) =>
                        setNotesDraftById((prev) => ({ ...prev, [order.orderId]: e.target.value }))
                      }
                      placeholder="Add store counter note (e.g. packed at shelf 2, customer arriving at 7 PM)..."
                      aria-label={`Staff notes for ${order.orderId}`}
                      className="w-full rounded-xl border border-[#D4AF37]/25 bg-[#181820] py-2 pl-9 pr-3 text-xs text-[#FAF5E8] placeholder:text-[#787166] focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  {notesDirty && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveNotes(order)}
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
