import React, { useEffect, useState } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { DEFAULT_COUPONS, type CouponCode } from '../data/promotions';
import { sanitizePhoneInput } from '../utils/booking';
import { calculateCartTotals, formatInr, type CartItem } from '../utils/cart';
import { generateUniqueOrderId, savePickupOrder, type PickupOrder } from '../utils/orders';
import { OrderConfirmationModal } from './OrderConfirmationModal';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  coupons?: CouponCode[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onBrowseStore: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  coupons = DEFAULT_COUPONS,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onBrowseStore,
}) => {
  const [promoInput, setPromoInput] = useState('');
  const [activeCoupon, setActiveCoupon] = useState('');
  const [promoErrorMsg, setPromoErrorMsg] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [pickupFormError, setPickupFormError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<PickupOrder | null>(null);
  const [confirmationModalOpen, setConfirmationModalOpen] = useState(false);

  // Close drawer on Escape when confirmation modal is not open
  useEffect(() => {
    if (!isOpen || confirmationModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, confirmationModalOpen, onClose]);

  const totals = calculateCartTotals(items, activeCoupon, coupons, 'pickup');
  const activeCouponList = coupons.filter((c) => c.active);

  // If cart items changed and an applied coupon is no longer eligible (e.g. subtotal fell below minimum),
  // clear activeCoupon and surface the reason instead of showing a misleading green "Applied" banner.
  useEffect(() => {
    if (activeCoupon && items.length > 0 && totals.promoError) {
      setPromoErrorMsg(totals.promoError);
      setActiveCoupon('');
    } else if (items.length === 0 && activeCoupon) {
      setActiveCoupon('');
      setPromoInput('');
      setPromoErrorMsg('');
    }
  }, [activeCoupon, items.length, totals.promoError]);

  const applyCode = (rawCode: string) => {
    const trimmed = rawCode.trim().toUpperCase();
    if (!trimmed) {
      setPromoErrorMsg('Please enter a coupon code');
      return;
    }
    const preview = calculateCartTotals(items, trimmed, coupons, 'pickup');
    if (preview.promoError) {
      setActiveCoupon('');
      setPromoErrorMsg(preview.promoError);
      return;
    }
    setPromoInput(trimmed);
    setActiveCoupon(trimmed);
    setPromoErrorMsg('');
  };

  const handleApplyCoupon = () => {
    applyCode(promoInput);
  };

  const handleRemoveCoupon = () => {
    setActiveCoupon('');
    setPromoInput('');
    setPromoErrorMsg('');
  };

  const handleReservePickup = (e: React.FormEvent) => {
    e.preventDefault();
    const nameTrim = customerName.trim();
    const phoneDigits = sanitizePhoneInput(customerPhone);

    if (nameTrim.length < 2) {
      setPickupFormError('Please enter your full name for store pickup.');
      return;
    }
    if (phoneDigits.length !== 10) {
      setPickupFormError('Please enter a valid 10-digit mobile phone number.');
      return;
    }

    const finalTotals = calculateCartTotals(items, activeCoupon, coupons, 'pickup');
    const orderId = generateUniqueOrderId();
    const newOrder: PickupOrder = {
      orderId,
      createdAt: new Date().toISOString(),
      customerName: nameTrim,
      customerPhone: phoneDigits,
      items: [...items],
      totals: finalTotals,
      status: 'Ready for Pickup',
    };

    savePickupOrder(newOrder);
    setConfirmedOrder(newOrder);
    setConfirmationModalOpen(true);
    onClearCart();
    setActiveCoupon('');
    setPromoInput('');
    setPromoErrorMsg('');
    setCustomerName('');
    setCustomerPhone('');
    setPickupFormError('');
    onClose();
  };

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping cart"
          onClick={onClose}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-[#D4AF37]/35 bg-[#111115] text-[#FAF5E8] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#D4AF37]/25 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#E5B84B]" />
                <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
                  Your Cart{' '}
                  <span className="text-sm font-normal text-[#A9A295] tabular-nums">
                    ({totals.itemCount})
                  </span>
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close cart"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#E5B84B]">
                    <ShoppingBag className="h-7 w-7" />
                  </div>
                  <p className="mt-4 font-serif-display text-xl font-semibold text-[#FAF5E8]">
                    Your cart is empty
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#A9A295]">
                    Explore vet-approved dog and cat nutrition, treats, and grooming essentials.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onBrowseStore();
                    }}
                    className="mt-5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
                  >
                    Open Store
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {items.map(({ product, quantity }) => (
                    <div
                      key={product.id}
                      className="flex gap-3.5 rounded-xl border border-[#D4AF37]/25 bg-[#18181E] p-3.5"
                    >
                      <div className="h-20 w-20 shrink-0 rounded-lg border border-[#D4AF37]/25 bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F6F2E8_74%,#ECE4D2_100%)] p-1.5 flex items-center justify-center overflow-hidden">
                        <img
                          src={product.image}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-contain mix-blend-multiply"
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-[#E5B84B] capitalize">
                              {product.brand} · {product.petCategory}
                            </p>
                            <h3 className="text-sm font-semibold text-[#FAF5E8] truncate">
                              {product.name}
                            </h3>
                            <p className="text-[11px] text-[#A9A295]">{product.unit}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(product.id)}
                            aria-label={`Remove ${product.name}`}
                            className="text-[#8E8779] hover:text-rose-400 cursor-pointer p-1"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-full border border-[#D4AF37]/35 bg-[#111115]">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(product.id, -1)}
                              aria-label={`Decrease quantity of ${product.name}`}
                              className="flex h-7 w-7 items-center justify-center text-[#F4D57B] hover:bg-[#D4AF37]/15 rounded-l-full cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2.5 text-xs font-semibold text-[#FAF5E8] tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(product.id, 1)}
                              aria-label={`Increase quantity of ${product.name}`}
                              className="flex h-7 w-7 items-center justify-center text-[#F4D57B] hover:bg-[#D4AF37]/15 rounded-r-full cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <span className="text-sm font-semibold text-[#F4D57B] tabular-nums">
                            {formatInr(product.price * quantity)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        onClearCart();
                        handleRemoveCoupon();
                      }}
                      className="text-xs font-medium text-[#A9A295] underline hover:text-[#F4D57B] cursor-pointer"
                    >
                      Clear Cart
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Summary + Store Pickup Reservation */}
            {items.length > 0 && (
              <div className="border-t border-[#D4AF37]/25 bg-[#0A0A0D] px-5 py-4">
                <p className="mb-3 rounded-lg border border-[#3C8D57]/40 bg-[#122619] px-3 py-2 text-[11px] font-medium text-[#A7E6BA]">
                  Complimentary store pickup at our Santoshpur clinic counter — no pickup fee.
                </p>

                {/* Promo Coupon Section */}
                <div className="mb-3">
                  {!activeCoupon ? (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => {
                          setPromoInput(e.target.value);
                          setPromoErrorMsg('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyCoupon();
                          }
                        }}
                        aria-label="Coupon code"
                        placeholder={
                          activeCouponList[0]
                            ? `Enter coupon (e.g. ${activeCouponList[0].code})`
                            : 'Enter coupon code'
                        }
                        className="flex-1 rounded-lg border border-[#D4AF37]/30 bg-[#16161B] px-3 py-1.5 text-xs text-[#FAF5E8] placeholder-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="rounded-lg bg-[#22222B] border border-[#D4AF37]/40 px-3 py-1.5 text-xs font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer whitespace-nowrap"
                      >
                        Apply
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-lg border border-[#3C8D57]/40 bg-[#122619] px-3 py-2 text-xs text-[#A7E6BA]">
                      <span className="font-medium truncate">
                        Applied:{' '}
                        <strong className="text-[#FAF5E8]">
                          {totals.appliedPromo || activeCoupon}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="text-xs font-semibold text-[#F4D57B] hover:underline cursor-pointer ml-2"
                      >
                        Remove
                      </button>
                    </div>
                  )}

                  {!activeCoupon && activeCouponList.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-[#8E8779]">
                        Active Codes:
                      </span>
                      {activeCouponList.slice(0, 4).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => applyCode(c.code)}
                          className="rounded border border-[#D4AF37]/35 bg-[#17171E] px-2 py-0.5 text-[10.5px] font-mono font-semibold text-[#F4D57B] hover:border-[#E5B84B] cursor-pointer whitespace-nowrap"
                        >
                          {c.code}
                        </button>
                      ))}
                    </div>
                  )}

                  {promoErrorMsg && (
                    <p role="alert" className="mt-1.5 text-[11px] text-rose-400">
                      {promoErrorMsg}
                    </p>
                  )}
                </div>

                <dl className="space-y-1.5 text-xs text-[#B5AFA2]">
                  <div className="flex justify-between">
                    <dt>Subtotal</dt>
                    <dd className="font-medium text-[#FAF5E8] tabular-nums">
                      {formatInr(totals.subtotal)}
                    </dd>
                  </div>

                  {totals.discountAmount > 0 && (
                    <div className="flex justify-between text-[#A7E6BA]">
                      <dt>Discount ({activeCoupon})</dt>
                      <dd className="font-medium tabular-nums">
                        -{formatInr(totals.discountAmount)}
                      </dd>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <dt>Store Pickup</dt>
                    <dd className="font-medium text-[#A7E6BA] tabular-nums">Free</dd>
                  </div>
                  <div className="flex justify-between border-t border-[#D4AF37]/20 pt-2 text-sm font-semibold text-[#F4D57B]">
                    <dt>Total Payable at Store</dt>
                    <dd className="tabular-nums">{formatInr(totals.total)}</dd>
                  </div>
                </dl>

                {/* Customer Details for Store Pickup */}
                <form onSubmit={handleReservePickup} noValidate className="mt-4 space-y-3">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#E5B84B] uppercase tracking-wide">
                      Store Pickup Reservation Details
                    </p>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => {
                        setCustomerName(e.target.value);
                        setPickupFormError('');
                      }}
                      placeholder="Your Full Name *"
                      aria-label="Full Name for store pickup"
                      className="w-full rounded-lg border border-[#D4AF37]/30 bg-[#16161B] px-3 py-2 text-xs text-[#FAF5E8] placeholder-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
                    />
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={customerPhone}
                      onChange={(e) => {
                        setCustomerPhone(sanitizePhoneInput(e.target.value));
                        setPickupFormError('');
                      }}
                      placeholder="10-Digit Mobile Number *"
                      aria-label="10-Digit Mobile Number"
                      maxLength={10}
                      className="w-full rounded-lg border border-[#D4AF37]/30 bg-[#16161B] px-3 py-2 text-xs text-[#FAF5E8] placeholder-[#8E8779] focus:border-[#E5B84B] focus:outline-none tabular-nums"
                    />
                  </div>

                  {pickupFormError && (
                    <p role="alert" className="text-[11px] text-rose-400 font-medium">
                      {pickupFormError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-3 text-xs md:text-sm font-bold text-[#09090B] transition-all hover:brightness-110 cursor-pointer shadow-lg"
                  >
                    Reserve Store Pickup Order
                  </button>
                </form>

                <p className="mt-2.5 text-center text-[10.5px] text-[#8E8779]">
                  No online payment needed. Pay &amp; collect at our Santoshpur store front desk.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <OrderConfirmationModal
        isOpen={confirmationModalOpen}
        order={confirmedOrder}
        onClose={() => {
          setConfirmationModalOpen(false);
          setConfirmedOrder(null);
        }}
      />
    </>
  );
};
