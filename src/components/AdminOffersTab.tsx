import React from 'react';
import { Clock, Edit, Plus, Trash2 } from 'lucide-react';
import type { StoreProduct } from '../data/storeData';
import { getCountdownParts, getOfferPhase, type DiscountOffer } from '../utils/offers';

interface AdminOffersTabProps {
  offers: DiscountOffer[];
  products: StoreProduct[];
  adminNowMs: number;
  pendingDeleteKey: string | null;
  onSetPendingDeleteKey: (key: string | null) => void;
  onAddOffer: () => void;
  onEditOffer: (offer: DiscountOffer) => void;
  onToggleOfferActive: (id: string) => void;
  onConfirmDeleteOffer: (id: string) => void;
}

export const AdminOffersTab: React.FC<AdminOffersTabProps> = ({
  offers,
  products,
  adminNowMs,
  pendingDeleteKey,
  onSetPendingDeleteKey,
  onAddOffer,
  onEditOffer,
  onToggleOfferActive,
  onConfirmDeleteOffer,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
            Homepage Popup &amp; Store Discount Offers
          </h2>
          <p className="text-xs text-[#A9A295]">
            Schedule %-off offers on specific products with real-time start/end countdowns.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddOffer}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add Discount Offer</span>
        </button>
      </div>

      {offers.length === 0 ? (
        <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-10 text-center space-y-3">
          <p className="font-serif-display text-lg text-[#FAF5E8]">
            No discount offers configured yet
          </p>
          <p className="text-xs text-[#A9A295]">
            Create a promotional offer to show a live countdown popup on the homepage and discount
            selected store products.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {offers.map((offer) => {
            const phase = getOfferPhase(offer, adminNowMs);
            const targetMs =
              phase === 'upcoming' ? Date.parse(offer.validFrom) : Date.parse(offer.validTo);
            const parts = Number.isFinite(targetMs)
              ? getCountdownParts(targetMs, adminNowMs)
              : null;
            const affectedProducts = products.filter((p) => offer.productIds.includes(p.id));
            const deleteKey = `offer:${offer.id}`;
            const confirmingDelete = pendingDeleteKey === deleteKey;

            return (
              <div
                key={offer.id}
                data-testid={`admin-offer-card-${offer.id}`}
                className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden shadow-xl flex flex-col justify-between"
              >
                <div>
                  {offer.image ? (
                    <div className="relative h-40 w-full overflow-hidden bg-[#0D0D12] border-b border-[#D4AF37]/20">
                      <img
                        src={offer.image}
                        alt={offer.name}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute left-3 top-3 rounded bg-[#E5B84B] px-2.5 py-1 text-xs font-bold text-[#09090B] tabular-nums">
                        {offer.discountPercent}% OFF
                      </span>
                    </div>
                  ) : (
                    <div className="px-5 pt-5">
                      <span className="inline-block rounded bg-[#E5B84B] px-2.5 py-1 text-xs font-bold text-[#09090B] tabular-nums">
                        {offer.discountPercent}% OFF
                      </span>
                    </div>
                  )}

                  <div className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border ${
                          phase === 'active'
                            ? 'bg-[#2E7D4A]/20 text-[#4ADE80] border-[#2E7D4A]/45'
                            : phase === 'upcoming'
                              ? 'bg-amber-950/60 text-[#F4D57B] border-[#D4AF37]/45'
                              : 'bg-zinc-900 text-[#9A9386] border-zinc-700'
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        <span>
                          {phase === 'active' && parts
                            ? `Active · Ends in ${parts.days}d ${String(parts.hours).padStart(2, '0')}h ${String(parts.minutes).padStart(2, '0')}m ${String(parts.seconds).padStart(2, '0')}s`
                            : phase === 'upcoming' && parts
                              ? `Upcoming · Starts in ${parts.days}d ${String(parts.hours).padStart(2, '0')}h ${String(parts.minutes).padStart(2, '0')}m ${String(parts.seconds).padStart(2, '0')}s`
                              : phase === 'expired'
                                ? 'Expired'
                                : 'Paused'}
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={() => onToggleOfferActive(offer.id)}
                        className="text-[11px] font-medium text-[#E5B84B] hover:underline cursor-pointer"
                      >
                        {offer.isActive ? 'Pause Offer' : 'Enable Offer'}
                      </button>
                    </div>

                    <div>
                      <h3 className="font-serif-display text-lg font-semibold text-[#FAF5E8]">
                        {offer.name}
                      </h3>
                      {offer.description && (
                        <p className="mt-1 text-xs text-[#C2BCB0] line-clamp-2">
                          {offer.description}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#D4AF37]/20 bg-[#17171E] p-3 text-[11px] text-[#CFC9BD] space-y-1">
                      <p>
                        <span className="text-[#8E8779]">Valid From:</span>{' '}
                        <span className="tabular-nums font-medium">
                          {(offer.validFrom ?? '').replace('T', ' ')}
                        </span>
                      </p>
                      <p>
                        <span className="text-[#8E8779]">Valid To:</span>{' '}
                        <span className="tabular-nums font-medium">
                          {(offer.validTo ?? '').replace('T', ' ')}
                        </span>
                      </p>
                      <p>
                        <span className="text-[#8E8779]">
                          Specific Products ({affectedProducts.length}):
                        </span>{' '}
                        <span className="text-[#F4D57B]">
                          {affectedProducts.length > 0
                            ? affectedProducts.map((p) => p.name).join(', ')
                            : 'None selected'}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2 flex items-center justify-end gap-2 border-t border-[#D4AF37]/15">
                  <button
                    type="button"
                    onClick={() => onEditOffer(offer)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-3.5 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    <span>Edit Offer</span>
                  </button>
                  {confirmingDelete ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onConfirmDeleteOffer(offer.id)}
                        className="inline-flex items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetPendingDeleteKey(null)}
                        className="inline-flex items-center rounded-lg border border-[#D4AF37]/30 bg-[#1A1A22] px-2.5 py-1.5 text-xs text-[#CFC9BD] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSetPendingDeleteKey(deleteKey)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-950/40 border border-red-500/30 px-3.5 py-1.5 text-xs text-red-300 hover:bg-red-900/60 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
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
