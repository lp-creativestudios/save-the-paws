import React, { useEffect, useState } from 'react';
import { Clock, Copy, Check, ShoppingBag, Tag, X } from 'lucide-react';
import type { CouponCode, PromoOffer } from '../data/promotions';
import type { StoreProduct } from '../data/storeData';
import { formatInr } from '../utils/cart';
import {
  getOfferCountdownTarget,
  getOfferPhase,
  resolveProductWithLiveOffers,
} from '../utils/promotions';

interface HomepageOfferModalProps {
  offer: PromoOffer | null;
  products: StoreProduct[];
  coupons: CouponCode[];
  onClose: () => void;
  onShopOffer: (productIds: string[], singleProductId?: string) => void;
}

export const HomepageOfferModal: React.FC<HomepageOfferModalProps> = ({
  offer,
  products,
  coupons,
  onClose,
  onShopOffer,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!offer) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [offer]);

  if (!offer) return null;

  const phase = getOfferPhase(offer, nowMs);
  if (phase === 'expired' || phase === 'inactive') return null;

  const countdown = getOfferCountdownTarget(offer, nowMs);
  const matchingProducts = products
    .filter((p) => offer.productIds.includes(p.id))
    .map((p) => resolveProductWithLiveOffers(p, [offer], nowMs));

  const linkedCoupon = offer.couponCode
    ? coupons.find(
        (c) =>
          c.active &&
          c.code.trim().toUpperCase() === offer.couponCode?.trim().toUpperCase()
      )
    : undefined;

  const handleCopyCoupon = () => {
    if (!linkedCoupon) return;
    try {
      navigator.clipboard.writeText(linkedCoupon.code);
    } catch {
      // ignore clipboard errors in restricted environments
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const hasImage = Boolean(offer.image && offer.image.trim().length > 0);
  const pad2 = (n: number) => String(n).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 md:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Special Offer: ${offer.name}`}
      onClick={onClose}
    >
      <div
        data-testid="homepage-offer-modal"
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full overflow-hidden rounded-2xl sm:rounded-3xl border border-[#D4AF37]/50 bg-[#121217] text-[#FAF5E8] shadow-[0_28px_70px_rgba(0,0,0,0.85)] max-h-[94vh] overflow-y-auto ${
          hasImage ? 'max-w-sm sm:max-w-lg md:max-w-3xl' : 'max-w-sm sm:max-w-md md:max-w-lg'
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close promotional offer"
          className="absolute right-3 top-3 z-20 flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#09090B]/90 text-[#F4D57B] hover:bg-[#1E1E26] cursor-pointer transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <div className={hasImage ? 'grid grid-cols-1 md:grid-cols-12' : 'flex flex-col'}>
          {/* Offer Visual Banner (Mobile top strip / Tablet & PC framed left showcase) */}
          {hasImage && (
            <div className="relative md:col-span-5 bg-[#0D0D12] border-b md:border-b-0 md:border-r border-[#D4AF37]/25 overflow-hidden flex items-center justify-center p-3 sm:p-4 md:p-5">
              {/* Soft ambient backdrop from same image */}
              <img
                src={offer.image}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25 blur-xl scale-110"
              />
              <div className="relative z-10 w-full h-36 sm:h-44 md:h-64 flex items-center justify-center rounded-xl overflow-hidden border border-[#D4AF37]/30 bg-[#09090B]/60 shadow-xl">
                <img
                  src={offer.image}
                  alt={offer.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain p-1"
                />
              </div>
              <div className="absolute left-4 top-4 sm:left-5 sm:top-5 z-20 rounded-xl border border-[#E5B84B] bg-[#09090B]/95 px-2.5 py-1 shadow-lg">
                <span className="font-serif-display text-base sm:text-lg font-bold text-[#F4D57B] tabular-nums">
                  {offer.discountPercent}% OFF
                </span>
              </div>
            </div>
          )}

          {/* Offer Details & Real-Time Countdown */}
          <div className={`${hasImage ? 'md:col-span-7' : 'w-full'} p-4 sm:p-6 md:p-7 flex flex-col justify-between gap-3 sm:gap-4`}>
            <div className="space-y-2.5 sm:space-y-3.5">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/45 bg-[#D4AF37]/15 px-2.5 py-0.5 text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-wider text-[#F4D57B]">
                  <Tag className="h-3 w-3" />
                  <span>{phase === 'upcoming' ? 'Upcoming Deal' : 'Limited Time Offer'}</span>
                </span>
                {!hasImage && (
                  <span className="inline-flex items-center rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-3 py-0.5 text-[11px] font-bold text-[#09090B] tabular-nums">
                    {offer.discountPercent}% OFF
                  </span>
                )}
              </div>

              <div>
                <h2 className="font-serif-display text-lg sm:text-2xl font-semibold text-[#FAF5E8] leading-snug">
                  {offer.name}
                </h2>
                <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#CFC9BD] line-clamp-2 sm:line-clamp-none">
                  {offer.details}
                </p>
              </div>

              {/* Real-Time Offer Countdown */}
              {countdown.mode && countdown.parts && (
                <div
                  data-testid="offer-countdown-box"
                  className="rounded-2xl border border-[#D4AF37]/30 bg-[#18181F] p-2.5 sm:p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#E5B84B] mb-1.5 sm:mb-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {countdown.mode === 'starts' ? 'Offer Starts In' : 'Offer Ends In'}
                      </span>
                    </span>
                    <span className="text-[10px] font-medium text-[#A9A295]">
                      Live Timer
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-center">
                    {[
                      { label: 'Days', value: pad2(countdown.parts.days) },
                      { label: 'Hrs', value: pad2(countdown.parts.hours) },
                      { label: 'Min', value: pad2(countdown.parts.minutes) },
                      { label: 'Sec', value: pad2(countdown.parts.seconds) },
                    ].map((unit) => (
                      <div
                        key={unit.label}
                        className="rounded-xl border border-[#D4AF37]/25 bg-[#101015] py-1 sm:py-1.5 px-1"
                      >
                        <div className="font-mono text-sm sm:text-lg font-bold text-[#FAF5E8] tabular-nums leading-tight">
                          {unit.value}
                        </div>
                        <div className="text-[9px] sm:text-[9.5px] uppercase tracking-wider text-[#A9A295]">
                          {unit.label}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Covered Specific Products */}
              {matchingProducts.length > 0 && (
                <div className="space-y-1.5 sm:space-y-2">
                  <p className="text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#A9A295]">
                    Eligible Offer Products ({matchingProducts.length})
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 max-h-28 sm:max-h-36 overflow-y-auto pr-0.5">
                    {matchingProducts.slice(0, 4).map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => onShopOffer(offer.productIds, prod.id)}
                        className="flex items-center gap-2 rounded-xl border border-[#D4AF37]/25 bg-[#17171E] p-1.5 sm:p-2 text-left hover:border-[#E5B84B] transition-colors cursor-pointer"
                      >
                        <div className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-lg bg-[#F7F4EC] p-1 flex items-center justify-center overflow-hidden">
                          <img
                            src={prod.image}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain mix-blend-multiply"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold text-[#FAF5E8] truncate">
                            {prod.name}
                          </p>
                          <div className="flex items-baseline gap-1.5 text-[10.5px]">
                            <span className="font-bold text-[#F4D57B] tabular-nums">
                              {formatInr(prod.price)}
                            </span>
                            {prod.originalPrice && prod.originalPrice > prod.price && (
                              <span className="text-[#8E8779] line-through tabular-nums">
                                {formatInr(prod.originalPrice)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Active Coupon Banner */}
              {linkedCoupon && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#3C8D57]/45 bg-[#122619] px-3 py-1.5 sm:py-2 text-xs">
                  <div className="min-w-0">
                    <span className="text-[10px] sm:text-[10.5px] uppercase tracking-wider text-[#A7E6BA] block">
                      Extra Promo Coupon Code
                    </span>
                    <span className="font-mono font-bold text-[#FAF5E8] tracking-wider">
                      {linkedCoupon.code}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyCoupon}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#3C8D57]/60 bg-[#0E1E14] px-2.5 py-1 text-[11px] font-semibold text-[#A7E6BA] hover:brightness-110 cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Footer Action Buttons */}
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2 sm:py-2.5 text-xs font-medium text-[#C7C1B5] hover:text-[#FAF5E8] hover:border-[#D4AF37]/60 cursor-pointer transition-colors whitespace-nowrap"
              >
                Continue Browsing
              </button>
              <button
                type="button"
                onClick={() => onShopOffer(offer.productIds)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2.5 text-xs sm:text-sm font-bold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer transition-all whitespace-nowrap"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>
                  {phase === 'upcoming' ? 'Preview Offer Products' : `Claim ${offer.discountPercent}% Off Deal`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
