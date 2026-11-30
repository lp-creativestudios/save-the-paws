import React, { useEffect, useState } from 'react';
import { CheckCircle2, Copy, MapPin, X } from 'lucide-react';
import { CLINIC_INFO } from '../data/clinicData';
import { formatInr } from '../utils/cart';
import { type PickupOrder } from '../utils/orders';

interface OrderConfirmationModalProps {
  isOpen: boolean;
  order: PickupOrder | null;
  onClose: () => void;
  onViewAllOrders?: () => void;
}

export const OrderConfirmationModal: React.FC<OrderConfirmationModalProps> = ({
  isOpen,
  order,
  onClose,
  onViewAllOrders,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !order) return null;

  const handleCopyId = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(order.orderId);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2500);
      }
    } catch {
      // Clipboard API may be restricted inside sandboxed iframes
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Order Pickup Confirmation"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg rounded-2xl border border-[#D4AF37]/40 bg-[#121217] p-6 text-[#FAF5E8] shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[#3C8D57]/50 bg-[#122619] text-[#A7E6BA]">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <h2 className="mt-3 font-serif-display text-2xl font-semibold text-[#FAF5E8]">
            Store Pickup Reserved!
          </h2>
          <p className="mt-1 text-xs text-[#A9A295]">
            Your items are being prepared at our Santoshpur clinic. No online payment required now.
          </p>

          {/* Unique Order ID Box */}
          <div className="mt-5 w-full rounded-xl border border-[#E5B84B]/50 bg-[#191922] p-4 text-center">
            <p className="text-[10px] font-semibold tracking-widest text-[#E5B84B] uppercase">
              Your Unique Order ID
            </p>
            <div className="mt-1 flex items-center justify-center gap-3">
              <span className="font-mono text-2xl md:text-3xl font-bold tracking-wider text-[#FAF5E8] tabular-nums">
                {order.orderId}
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex items-center gap-1 rounded-lg bg-[#252530] border border-[#D4AF37]/40 px-3 py-1.5 text-xs font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/20 cursor-pointer transition-all"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copied ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[#CFC9BD]">
              Reveal this Order ID at our front desk to pay and collect your order.
            </p>
          </div>
        </div>

        {/* Order Details Breakdown */}
        <div className="mt-6 rounded-xl border border-[#D4AF37]/25 bg-[#17171E] p-4 text-xs space-y-3">
          <div className="flex justify-between border-b border-[#D4AF37]/20 pb-2 text-[#A9A295]">
            <span>Customer: <strong className="text-[#FAF5E8]">{order.customerName}</strong></span>
            <span className="tabular-nums">Phone: {order.customerPhone}</span>
          </div>

          <div>
            <p className="font-semibold text-[#E5B84B] mb-2">Reserved Items ({order.totals.itemCount}):</p>
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {order.items.map(({ product, quantity }) => (
                <div key={product.id} className="flex justify-between items-center text-[#CFC9BD]">
                  <div className="truncate pr-2">
                    <span className="font-medium text-[#FAF5E8]">{product.name}</span>
                    {product.unit && (
                      <span className="text-[#E5B84B] text-[11px] ml-1.5">({product.unit})</span>
                    )}
                    <span className="text-[#A9A295] text-[11px] ml-1.5">x{quantity}</span>
                  </div>
                  <span className="font-semibold text-[#F4D57B] tabular-nums shrink-0">
                    {formatInr(product.price * quantity)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-[#D4AF37]/20 pt-2.5 space-y-1 text-[#B5AFA2]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium text-[#FAF5E8]">{formatInr(order.totals.subtotal)}</span>
            </div>
            {order.totals.discountAmount > 0 && (
              <div className="flex justify-between text-[#A7E6BA]">
                <span>{order.totals.appliedPromo ? `Discount (${order.totals.appliedPromo})` : 'Discount'}</span>
                <span className="tabular-nums font-medium">-{formatInr(order.totals.discountAmount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Store Pickup</span>
              <span className="tabular-nums font-medium text-[#A7E6BA]">
                {order.totals.deliveryFee > 0 ? formatInr(order.totals.deliveryFee) : 'Free'}
              </span>
            </div>
            <div className="flex justify-between border-t border-[#D4AF37]/20 pt-2 text-sm font-semibold text-[#F4D57B]">
              <span>Total Payable at Store</span>
              <span className="tabular-nums">{formatInr(order.totals.total)}</span>
            </div>
          </div>
        </div>

        {/* Store Location Notice */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#D4AF37]/30 bg-[#16161B] p-3 text-[11px] text-[#CFC9BD]">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E5B84B]" />
          <div>
            <strong className="text-[#FAF5E8]">Save The Paws Clinic &amp; Store</strong>
            <p className="mt-0.5 text-[#A9A295]">{CLINIC_INFO.shortAddress}</p>
            <p className="mt-1 text-[#F4D57B] font-medium">Open Daily: 9:30 AM – 2:00 PM &amp; 6:30 – 10:30 PM</p>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          {onViewAllOrders && (
            <button
              type="button"
              onClick={onViewAllOrders}
              className="flex-1 rounded-full border border-[#D4AF37]/50 bg-[#1A1A22] px-4 py-2.5 text-xs font-semibold text-[#FAF5E8] hover:bg-[#D4AF37]/15 cursor-pointer"
            >
              View My Orders
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-4 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
