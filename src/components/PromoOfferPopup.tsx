import React, { useEffect, useState } from 'react';
import { Clock, Sparkles, Tag, X } from 'lucide-react';
import type { StoreProduct } from '../data/storeData';
import { formatInr } from '../utils/cart';
import {
  getCountdownParts,
  getOfferPhase,
  type DiscountOffer,
} from '../utils/offers';

interface PromoOfferPopupProps {
  offer: DiscountOffer | null;
  products: StoreProduct[];
  isOpen: boolean;
  onClose: () => void;
  onShopOffer: (offer: DiscountOffer) => void;
}

export const PromoOfferPopup: React.FC<PromoOfferPopupProps> = ({
  offer,
  products,
  isOpen,
  onClose,
  onShopOffer,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isOpen || !offer) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, [isOpen, offer?.id, offer?.validFrom, offer?.validTo]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !offer) return null;

  const phase = getOfferPhase(offer, nowMs);
  if (phase === 'expired' || phase === 'inactive') return null;

  const isUpcoming = phase === 'upcoming';
  const targetMs = isUpcoming
    ? Date.parse(offer.validFrom)
    : Date.parse(offer.validTo);
  const hasValidTimer = Number.isFinite(targetMs);
  const countdown = hasValidTimer
    ? getCountdownParts(targetMs, nowMs)
    : { days: 0, hours: 0, minutes: 0, seconds: 0, totalMs: 0 };

  const matchedProducts = products.filter((p) =>
    offer.productIds.includes(p.id)
  );
  const previewProducts = matchedProducts.slice(0, 3);
  const extraCount = Math.max(0, matchedProducts.length - previewProducts.length);
  const hasImage = Boolean(offer.image?.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 md:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={offer.name}
      data-testid="promo-offer-popup"
      onClick={onClose}
    >
      <div
        className={`relative w-full overflow-hidden rounded-2xl sm:rounded-3xl border border-[#D4AF37]/50 bg-[#121217] text-[#FAF5E8] shadow-[0_28px_80px_rgba(0,0,0,0.88)] max-h-[92vh] overflow-y-auto ${
          hasImage ? 'max-w-[360px] sm:max-w-xl lg:max-w-2xl' : 'max-w-[360px] sm:max-w-lg'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close special offer popup"
          className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#09090B]/85 text-[#FAF5E8] hover:border-[#F4D57B] hover:text-[#F4D57B] cursor-pointer transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <div className={hasImage ? 'grid grid-cols-1 sm:grid-cols-12' : 'block'}>
          {/* Offer Visual Banner */}
          {hasImage && (
            <div className="relative h-36 sm:h-auto sm:min-h-[320px] sm:col-span-5 overflow-hidden border-b sm:border-b-0 sm:border-r border-[#D4AF37]/25 bg-[#09090B]">
              <img
                src={offer.image}
                alt={offer.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-[#09090B]/20 to-transparent sm:bg-gradient-to-t sm:from-[#09090B]/85 sm:via-transparent" />
              <div className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 inline-flex items-center gap-1.5 rounded-lg border border-[#F4D57B]/70 bg-[#09090B]/90 px-3 py-1.5 shadow-lg">
                <Tag className="h-3.5 w-3.5 text-[#E5B84B]" />
                <span className="font-serif-display text-sm sm:text-base font-bold text-[#F4D57B] tabular-nums">
                  {offer.discountPercent}% OFF
                </span>
              </div>
            </div>
          )}

          {/* Offer Copy, Countdown & Targeted Products */}
          <div
            className={`${
              hasImage ? 'sm:col-span-7' : ''
            } p-4 sm:p-6 md:p-7 flex flex-col justify-between gap-3.5 sm:gap-4`}
          >
            <div className="space-y-2.5 sm:space-y-3">
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span className="inline-flex items-center gap-1 rounded bg-[#E5B84B]/15 border border-[#D4AF37]/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F4D57B]">
                  <Sparkles className="h-3 w-3" />
                  <span>{isUpcoming ? 'Upcoming Special Offer' : 'Limited Time Offer'}</span>
                </span>
                {!hasImage && (
                  <span className="rounded bg-[#E5B84B] px-2 py-0.5 text-[11px] font-bold text-[#09090B] tabular-nums">
                    {offer.discountPercent}% OFF
                  </span>
                )}
              </div>

              <h2
                className="font-serif-display text-lg sm:text-xl md:text-2xl font-semibold text-[#FAF5E8] leading-snug pr-6"
                style={{ textWrap: 'balance' }}
              >
                {offer.name}
              </h2>

              {offer.description && (
                <p className="text-xs sm:text-[13px] leading-relaxed text-[#C7C1B5]">
                  {offer.description}
                </p>
              )}

              {/* Real-time Countdown Timer */}
              {hasValidTimer && (
                <div className="rounded-xl border border-[#D4AF37]/30 bg-[#17171E] p-3">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#E5B84B]">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{isUpcoming ? 'Offer Starts In' : 'Offer Ends In'}</span>
                    </span>
                    <span className="text-[10px] text-[#A9A295] tabular-nums">
                      {isUpcoming ? 'Starts soon' : 'Live now'}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-4 gap-1.5 sm:gap-2"
                    data-testid="offer-countdown"
                  >
                    {[
                      { label: 'Days', value: countdown.days },
                      { label: 'Hours', value: countdown.hours },
                      { label: 'Mins', value: countdown.minutes },
                      { label: 'Secs', value: countdown.seconds },
                    ].map((unit) => (
                      <div
                        key={unit.label}
                        className="rounded-lg border border-[#D4AF37]/25 bg-[#0D0D12] py-1.5 px-1 text-center"
                      >
                        <p className="font-mono text-base sm:text-lg font-bold text-[#F4D57B] tabular-nums leading-tight">
                          {String(unit.value).padStart(2, '0')}
                        </p>
                        <p className="text-[9px] uppercase tracking-wider text-[#9A9386]">
                          {unit.label}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Specific Products Covered by Offer */}
              {matchedProducts.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#A9A295]">
                    {offer.discountPercent}% Off On Specific Products ({matchedProducts.length})
                  </p>
                  <div className="space-y-1.5">
                    {previewProducts.map((item) => {
                      const discountedPrice = Math.max(
                        1,
                        Math.round(item.price * (1 - offer.discountPercent / 100))
                      );
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2.5 rounded-lg border border-[#D4AF37]/20 bg-[#17171E]/85 px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="h-9 w-9 rounded-md border border-[#D4AF37]/30 bg-[#F7F4EC] overflow-hidden flex items-center justify-center shrink-0">
                              <img
                                src={item.image}
                                alt={item.name}
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-contain p-0.5 mix-blend-multiply"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-medium text-[#FAF5E8] truncate">
                                {item.brand} · {item.name}
                              </p>
                              <p className="text-[10px] text-[#A9A295] truncate">
                                {item.unit}
                              </p>
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            {isUpcoming ? (
                              <span className="text-xs font-semibold text-[#F4D57B]">
                                {formatInr(item.price)}
                              </span>
                            ) : (
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-xs font-bold text-[#F4D57B]">
                                  {formatInr(discountedPrice)}
                                </span>
                                <span className="text-[10px] text-[#8E8779] line-through">
                                  {formatInr(item.price)}
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                    {extraCount > 0 && (
                      <p className="text-[10.5px] text-[#E5B84B] font-medium pl-1">
                        +{extraCount} more selected pet {extraCount === 1 ? 'product' : 'products'} included
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => onShopOffer(offer)}
                className="flex-1 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer whitespace-nowrap"
              >
                {isUpcoming ? 'Preview Offer Products' : `Shop ${offer.discountPercent}% Off Deals`}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-[#D4AF37]/35 bg-[#191921] px-4 py-2.5 text-xs font-medium text-[#DCD6CA] hover:border-[#E5B84B] hover:text-[#FAF5E8] cursor-pointer whitespace-nowrap"
              >
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
