import React, { useEffect, useState } from 'react';
import { Loader2, MessageCircle, Minus, Plus, ReceiptText, ShoppingBag, Trash2, X } from 'lucide-react';
import { DEFAULT_COUPONS, type CouponCode } from '../data/promotions';
import { sanitizePhoneInput } from '../utils/booking';
import { calculateCartTotals, formatInr, type CartItem } from '../utils/cart';
import { createFirestorePickupOrder } from '../utils/firebaseStoreSync';
import {
  buildOrderWhatsAppUrl,
  generateUniqueOrderId,
  getSavedPickupOrders,
  savePickupOrder,
  type PickupOrder,
} from '../utils/orders';
import { OrderConfirmationModal } from './OrderConfirmationModal';
import type { CustomerSessionUser } from '../utils/customerAuth';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  coupons?: CouponCode[];
  customerUser?: CustomerSessionUser | null;
  onProfileDetailsUsed?: (name: string, phone: string) => void;
  onRequireSignIn?: () => void;
  onClose: () => void;
  onUpdateQuantity: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onBrowseStore: () => void;
}

function formatReceiptDate(iso: string): string {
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

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  items,
  coupons = DEFAULT_COUPONS,
  customerUser = null,
  onProfileDetailsUsed,
  onRequireSignIn,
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<PickupOrder | null>(null);
  const [confirmSyncState, setConfirmSyncState] = useState<'synced' | 'offline-fallback' | 'saved'>('saved');
  const [confirmationModalOpen, setConfirmationModalOpen] = useState(false);
  const [openedFromCheckout, setOpenedFromCheckout] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'cart' | 'receipts'>('cart');
  const [savedOrders, setSavedOrders] = useState<PickupOrder[]>(() => getSavedPickupOrders());

  // Refresh saved local orders and auto-fill signed-in customer details whenever the drawer opens
  useEffect(() => {
    if (isOpen) {
      setSavedOrders(getSavedPickupOrders());
      if (items.length > 0) {
        setDrawerTab('cart');
      }
      if (customerUser) {
        setCustomerName((prev) => prev || customerUser.displayName || '');
        setCustomerPhone((prev) => prev || customerUser.phone || '');
      }
    }
  }, [isOpen, items.length, customerUser]);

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

  const handleReservePickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!customerUser) {
      onRequireSignIn?.();
      return;
    }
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

    setIsSubmitting(true);
    const finalTotals = calculateCartTotals(items, activeCoupon, coupons, 'pickup');
    const orderId = generateUniqueOrderId();
    const newOrder: PickupOrder = {
      orderId,
      userId: customerUser.uid,
      createdAt: new Date().toISOString(),
      customerName: nameTrim,
      customerPhone: phoneDigits,
      customerEmail: customerUser.email,
      items: [...items],
      totals: finalTotals,
      status: 'Pending',
    };

    const updatedLocal = savePickupOrder(newOrder);
    setSavedOrders(updatedLocal);
    onProfileDetailsUsed?.(nameTrim, phoneDigits);

    let nextSyncState: 'synced' | 'offline-fallback' = 'synced';
    try {
      await createFirestorePickupOrder(newOrder, customerUser.uid);
    } catch {
      nextSyncState = 'offline-fallback';
    } finally {
      setIsSubmitting(false);
    }

    setConfirmSyncState(nextSyncState);
    setConfirmedOrder(newOrder);
    setOpenedFromCheckout(true);
    setConfirmationModalOpen(true);
    onClearCart();
    setActiveCoupon('');
    setPromoInput('');
    setPromoErrorMsg('');
    setCustomerName(customerUser.displayName || '');
    setCustomerPhone(phoneDigits);
    setPickupFormError('');
  };

  const handleOpenSavedReceipt = (order: PickupOrder) => {
    setConfirmSyncState('saved');
    setConfirmedOrder(order);
    setOpenedFromCheckout(false);
    setConfirmationModalOpen(true);
  };

  return (
    <>
      {isOpen && !confirmationModalOpen && (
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
            <div className="border-b border-[#D4AF37]/25 px-5 py-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="h-5 w-5 text-[#E5B84B]" />
                  <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
                    {drawerTab === 'receipts' ? 'My Pickup Receipts' : 'Your Cart'}{' '}
                    <span className="text-sm font-normal text-[#A9A295] tabular-nums">
                      ({drawerTab === 'receipts' ? savedOrders.length : totals.itemCount})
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

              {savedOrders.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#17171E] p-1">
                  <button
                    type="button"
                    onClick={() => setDrawerTab('cart')}
                    className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      drawerTab === 'cart'
                        ? 'bg-[#D4AF37]/20 text-[#F4D57B]'
                        : 'text-[#A9A295] hover:text-[#FAF5E8]'
                    }`}
                  >
                    Cart ({totals.itemCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerTab('receipts')}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      drawerTab === 'receipts'
                        ? 'bg-[#D4AF37]/20 text-[#F4D57B]'
                        : 'text-[#A9A295] hover:text-[#FAF5E8]'
                    }`}
                  >
                    <ReceiptText className="h-3.5 w-3.5" />
                    <span>My Receipts ({savedOrders.length})</span>
                  </button>
                </div>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {drawerTab === 'receipts' ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#A9A295]">
                    Tap any reservation below to re-open your Order ID receipt or send it to our store on WhatsApp.
                  </p>
                  {savedOrders.map((order) => (
                    <div
                      key={order.orderId}
                      className="rounded-xl border border-[#D4AF37]/25 bg-[#18181E] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono text-sm font-bold text-[#F4D57B]">
                            {order.orderId}
                          </p>
                          <p className="text-[11px] text-[#A9A295]">
                            {formatReceiptDate(order.createdAt)} · {order.totals.itemCount}{' '}
                            {order.totals.itemCount === 1 ? 'item' : 'items'}
                          </p>
                        </div>
                        <span className="text-sm font-semibold text-[#FAF5E8] tabular-nums">
                          {formatInr(order.totals.total)}
                        </span>
                      </div>

                      <p className="text-xs text-[#CFC9BD] truncate">
                        {order.items.map((i) => `${i.quantity}x ${i.product.name}`).join(', ')}
                      </p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleOpenSavedReceipt(order)}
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
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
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

                  {!customerUser && onRequireSignIn && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRequireSignIn();
                      }}
                      className="mt-2.5 rounded-full border border-[#D4AF37]/45 bg-[#18181E] px-5 py-2 text-xs font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer"
                    >
                      Sign in with Google
                    </button>
                  )}

                  {savedOrders.length > 0 && (
                    <div className="mt-8 w-full border-t border-[#D4AF37]/20 pt-5 text-left">
                      <div className="flex items-center justify-between mb-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-[#E5B84B]">
                          Recent Pickup Receipts
                        </p>
                        <button
                          type="button"
                          onClick={() => setDrawerTab('receipts')}
                          className="text-[11px] font-semibold text-[#F4D57B] hover:underline cursor-pointer"
                        >
                          View all ({savedOrders.length})
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {savedOrders.slice(0, 3).map((order) => (
                          <button
                            key={order.orderId}
                            type="button"
                            onClick={() => handleOpenSavedReceipt(order)}
                            className="w-full rounded-xl border border-[#D4AF37]/25 bg-[#18181E] p-3 text-left transition-colors hover:border-[#E5B84B]/60 cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-bold text-[#F4D57B]">
                                {order.orderId}
                              </span>
                              <span className="text-xs font-semibold text-[#FAF5E8] tabular-nums">
                                {formatInr(order.totals.total)}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-[#A9A295]">
                              {order.totals.itemCount}{' '}
                              {order.totals.itemCount === 1 ? 'item' : 'items'} · Tap to view
                              receipt
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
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
            {drawerTab === 'cart' && items.length > 0 && (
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
                <form onSubmit={(e) => void handleReservePickup(e)} noValidate className="mt-4 space-y-3">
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
                    disabled={isSubmitting}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-3 text-xs md:text-sm font-bold text-[#09090B] transition-all hover:brightness-110 disabled:opacity-65 cursor-pointer shadow-lg"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Reserving Order…</span>
                      </>
                    ) : (
                      'Reserve Store Pickup Order'
                    )}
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
        syncState={confirmSyncState}
        onClose={() => {
          setConfirmationModalOpen(false);
          setConfirmedOrder(null);
          if (openedFromCheckout) {
            setOpenedFromCheckout(false);
            onClose();
          }
        }}
        onViewAllOrders={
          savedOrders.length > 0
            ? () => {
                setConfirmationModalOpen(false);
                setConfirmedOrder(null);
                setOpenedFromCheckout(false);
                setDrawerTab('receipts');
              }
            : undefined
        }
      />
    </>
  );
};
