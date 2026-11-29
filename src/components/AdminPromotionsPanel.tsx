import React, { useState } from 'react';
import {
  Check,
  Clock,
  Edit,
  Plus,
  Save,
  Search,
  Tag,
  Ticket,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CouponCode,
  CouponDiscountType,
  PromoOffer,
} from '../data/promotions';
import type { StoreProduct } from '../data/storeData';
import { formatInr } from '../utils/cart';
import { getOfferCountdownTarget, getOfferPhase } from '../utils/promotions';

interface AdminPromotionsPanelProps {
  mode: 'offers' | 'coupons';
  products: StoreProduct[];
  offers: PromoOffer[];
  onUpdateOffers: (offers: PromoOffer[]) => void;
  coupons: CouponCode[];
  onUpdateCoupons: (coupons: CouponCode[]) => void;
}

function toInputDateTime(isoOrLocal: string | undefined, offsetHours = 0): string {
  const parsed = isoOrLocal ? Date.parse(isoOrLocal) : NaN;
  const date = new Date(
    Number.isFinite(parsed) ? parsed : Date.now() + offsetHours * 3600 * 1000
  );
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const AdminPromotionsPanel: React.FC<AdminPromotionsPanelProps> = ({
  mode,
  products,
  offers,
  onUpdateOffers,
  coupons,
  onUpdateCoupons,
}) => {
  // --- Offer Editor State ---
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<PromoOffer | null>(null);
  const [productPickerQuery, setProductPickerQuery] = useState('');
  const [offerForm, setOfferForm] = useState<{
    name: string;
    discountPercent: number;
    details: string;
    image: string;
    productIds: string[];
    validFrom: string;
    validTo: string;
    couponCode: string;
    active: boolean;
  }>({
    name: '',
    discountPercent: 15,
    details: '',
    image: '',
    productIds: [],
    validFrom: toInputDateTime(undefined, 0),
    validTo: toInputDateTime(undefined, 72),
    couponCode: '',
    active: true,
  });

  // --- Coupon Editor State ---
  const [couponModalOpen, setCouponModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponCode | null>(null);
  const [couponForm, setCouponForm] = useState<{
    code: string;
    discountType: CouponDiscountType;
    value: number;
    minSubtotal: number;
    description: string;
    active: boolean;
  }>({
    code: '',
    discountType: 'percent',
    value: 15,
    minSubtotal: 0,
    description: '',
    active: true,
  });

  // --- Offer Handlers ---
  const handleOpenAddOffer = () => {
    setEditingOffer(null);
    setProductPickerQuery('');
    setOfferForm({
      name: '',
      discountPercent: 20,
      details: '',
      image: '/assets/aistudio/Store_front_8e2f20e2.png',
      productIds: products.slice(0, 3).map((p) => p.id),
      validFrom: toInputDateTime(undefined, 0),
      validTo: toInputDateTime(undefined, 72),
      couponCode: '',
      active: true,
    });
    setOfferModalOpen(true);
  };

  const handleOpenEditOffer = (offer: PromoOffer) => {
    setEditingOffer(offer);
    setProductPickerQuery('');
    setOfferForm({
      name: offer.name,
      discountPercent: offer.discountPercent,
      details: offer.details,
      image: offer.image || '',
      productIds: [...offer.productIds],
      validFrom: toInputDateTime(offer.validFrom),
      validTo: toInputDateTime(offer.validTo),
      couponCode: offer.couponCode || '',
      active: offer.active,
    });
    setOfferModalOpen(true);
  };

  const handleOfferImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      if (result) {
        setOfferForm((prev) => ({ ...prev, image: result }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleToggleOfferProduct = (productId: string) => {
    setOfferForm((prev) => ({
      ...prev,
      productIds: prev.productIds.includes(productId)
        ? prev.productIds.filter((id) => id !== productId)
        : [...prev.productIds, productId],
    }));
  };

  const handleSaveOffer = (e: React.FormEvent) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    const nextOffer: PromoOffer = {
      id: editingOffer ? editingOffer.id : `offer-${Date.now()}`,
      name: offerForm.name.trim(),
      discountPercent: Math.max(1, Math.min(90, Number(offerForm.discountPercent) || 10)),
      details: offerForm.details.trim(),
      image: offerForm.image.trim() || undefined,
      productIds: offerForm.productIds,
      validFrom: offerForm.validFrom,
      validTo: offerForm.validTo,
      couponCode: offerForm.couponCode.trim() || undefined,
      active: offerForm.active,
      updatedAt: nowIso,
    };

    if (editingOffer) {
      onUpdateOffers(offers.map((o) => (o.id === editingOffer.id ? nextOffer : o)));
    } else {
      onUpdateOffers([nextOffer, ...offers]);
    }
    setOfferModalOpen(false);
  };

  const handleToggleOfferActive = (offerId: string) => {
    onUpdateOffers(
      offers.map((o) =>
        o.id === offerId
          ? { ...o, active: !o.active, updatedAt: new Date().toISOString() }
          : o
      )
    );
  };

  const handleDeleteOffer = (offerId: string) => {
    if (window.confirm('Are you sure you want to delete this promotional offer?')) {
      onUpdateOffers(offers.filter((o) => o.id !== offerId));
    }
  };

  // --- Coupon Handlers ---
  const handleOpenAddCoupon = () => {
    setEditingCoupon(null);
    setCouponForm({
      code: '',
      discountType: 'percent',
      value: 15,
      minSubtotal: 0,
      description: '',
      active: true,
    });
    setCouponModalOpen(true);
  };

  const handleOpenEditCoupon = (coupon: CouponCode) => {
    setEditingCoupon(coupon);
    setCouponForm({
      code: coupon.code,
      discountType: coupon.discountType,
      value: coupon.value,
      minSubtotal: coupon.minSubtotal,
      description: coupon.description || '',
      active: coupon.active,
    });
    setCouponModalOpen(true);
  };

  const handleSaveCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedCode = couponForm.code.trim().toUpperCase().replace(/\s+/g, '');
    if (!normalizedCode) return;

    const nextCoupon: CouponCode = {
      id: editingCoupon ? editingCoupon.id : `coupon-${Date.now()}`,
      code: normalizedCode,
      discountType: couponForm.discountType,
      value:
        couponForm.discountType === 'free-delivery'
          ? 0
          : Math.max(1, Number(couponForm.value) || 0),
      minSubtotal: Math.max(0, Number(couponForm.minSubtotal) || 0),
      description: couponForm.description.trim() || undefined,
      active: couponForm.active,
    };

    if (editingCoupon) {
      onUpdateCoupons(
        coupons.map((c) => (c.id === editingCoupon.id ? nextCoupon : c))
      );
    } else {
      onUpdateCoupons([nextCoupon, ...coupons]);
    }
    setCouponModalOpen(false);
  };

  const handleToggleCouponActive = (couponId: string) => {
    onUpdateCoupons(
      coupons.map((c) => (c.id === couponId ? { ...c, active: !c.active } : c))
    );
  };

  const handleDeleteCoupon = (couponId: string) => {
    if (window.confirm('Are you sure you want to delete this coupon code?')) {
      onUpdateCoupons(coupons.filter((c) => c.id !== couponId));
    }
  };

  const pickerFilteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(productPickerQuery.toLowerCase()) ||
      p.brand.toLowerCase().includes(productPickerQuery.toLowerCase())
  );

  if (mode === 'offers') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
              Homepage Popup Offers &amp; Flash Deals
            </h2>
            <p className="text-xs text-[#A9A295]">
              Configure discount offers, banner images, targeted products, and scheduled countdown timers.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAddOffer}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            <span>Add New Offer</span>
          </button>
        </div>

        {offers.length === 0 ? (
          <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-10 text-center text-xs text-[#A9A295]">
            No homepage popup offers configured yet. Click &ldquo;Add New Offer&rdquo; to launch a deal.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {offers.map((offer) => {
              const phase = getOfferPhase(offer);
              const countdown = getOfferCountdownTarget(offer);
              const coveredNames = products
                .filter((p) => offer.productIds.includes(p.id))
                .map((p) => p.name);

              const phaseBadgeStyle =
                phase === 'live'
                  ? 'bg-[#2E7D4A]/20 text-[#4ADE80] border-[#2E7D4A]/45'
                  : phase === 'upcoming'
                    ? 'bg-[#E5B84B]/20 text-[#F4D57B] border-[#E5B84B]/45'
                    : phase === 'expired'
                      ? 'bg-zinc-800/70 text-zinc-400 border-zinc-600/40'
                      : 'bg-red-950/60 text-red-300 border-red-500/40';

              return (
                <div
                  key={offer.id}
                  data-testid={`admin-offer-${offer.id}`}
                  className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden flex flex-col justify-between shadow-xl"
                >
                  <div>
                    {offer.image && (
                      <div className="relative h-40 w-full bg-[#0D0D12] border-b border-[#D4AF37]/20 overflow-hidden">
                        <img
                          src={offer.image}
                          alt={offer.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-3 top-3 rounded-lg bg-[#09090B]/90 border border-[#E5B84B]/50 px-2.5 py-1 text-xs font-bold text-[#F4D57B] tabular-nums">
                          {offer.discountPercent}% OFF
                        </span>
                      </div>
                    )}

                    <div className="p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider ${phaseBadgeStyle}`}
                        >
                          {phase === 'live'
                            ? 'Live Now'
                            : phase === 'upcoming'
                              ? 'Upcoming'
                              : phase === 'expired'
                                ? 'Expired'
                                : 'Paused'}
                        </span>
                        {!offer.image && (
                          <span className="rounded bg-[#D4AF37]/15 px-2 py-0.5 text-[11px] font-bold text-[#F4D57B] border border-[#D4AF37]/30 tabular-nums">
                            {offer.discountPercent}% OFF
                          </span>
                        )}
                      </div>

                      <div>
                        <h3 className="font-serif-display text-lg font-semibold text-[#FAF5E8]">
                          {offer.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#C2BCB0] line-clamp-2">
                          {offer.details}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[#D4AF37]/20 bg-[#17171E] p-3 text-[11px] space-y-1 text-[#CFC9BD]">
                        <p className="flex items-center gap-1.5 text-[#E5B84B] font-medium">
                          <Clock className="h-3.5 w-3.5" />
                          <span>
                            {countdown.mode === 'starts' && countdown.parts
                              ? `Starts in ${countdown.parts.days}d ${countdown.parts.hours}h ${countdown.parts.minutes}m`
                              : countdown.mode === 'ends' && countdown.parts
                                ? `Ends in ${countdown.parts.days}d ${countdown.parts.hours}h ${countdown.parts.minutes}m`
                                : 'Schedule inactive or ended'}
                          </span>
                        </p>
                        <p className="text-[#A9A295] tabular-nums">
                          Window: {offer.validFrom.replace('T', ' ')} → {offer.validTo.replace('T', ' ')}
                        </p>
                        <p className="text-[#A9A295]">
                          Products ({coveredNames.length}):{' '}
                          <span className="text-[#FAF5E8]">
                            {coveredNames.length > 0
                              ? coveredNames.slice(0, 3).join(', ') +
                                (coveredNames.length > 3
                                  ? ` +${coveredNames.length - 3} more`
                                  : '')
                              : 'None selected'}
                          </span>
                        </p>
                        {offer.couponCode && (
                          <p className="text-[#A9A295]">
                            Coupon: <span className="font-mono text-[#F4D57B]">{offer.couponCode}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-3 border-t border-[#D4AF37]/15 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleOfferActive(offer.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer border ${
                        offer.active
                          ? 'bg-[#2E7D4A]/20 text-[#4ADE80] border-[#2E7D4A]/40'
                          : 'bg-[#1A1A22] text-[#A9A295] border-[#D4AF37]/25'
                      }`}
                    >
                      {offer.active ? 'Active' : 'Activate'}
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenEditOffer(offer)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                      >
                        <Edit className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteOffer(offer.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-950/40 border border-red-500/30 px-3 py-1.5 text-xs text-red-300 hover:bg-red-900/60 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Offer Editor Modal */}
        {offerModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-black/85 backdrop-blur-sm"
              onClick={() => setOfferModalOpen(false)}
            />
            <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-[#14141A] p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
                <h3 className="font-serif-display text-lg font-semibold text-[#F4D57B]">
                  {editingOffer ? 'Edit Homepage Discount Offer' : 'Create Homepage Discount Offer'}
                </h3>
                <button
                  type="button"
                  onClick={() => setOfferModalOpen(false)}
                  aria-label="Close offer modal"
                  className="rounded-full bg-[#1E1E26] p-1.5 text-[#FAF5E8] hover:bg-[#2A2A36] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveOffer} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="offer-name"
                      className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                    >
                      Offer Name *
                    </label>
                    <input
                      id="offer-name"
                      type="text"
                      required
                      value={offerForm.name}
                      onChange={(e) => setOfferForm({ ...offerForm, name: e.target.value })}
                      placeholder="e.g. Winter Paws Mega Sale"
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="offer-discount"
                      className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                    >
                      Discount (% Off) *
                    </label>
                    <input
                      id="offer-discount"
                      type="number"
                      required
                      min={1}
                      max={90}
                      value={offerForm.discountPercent}
                      onChange={(e) =>
                        setOfferForm({
                          ...offerForm,
                          discountPercent: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="offer-details"
                    className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    Offer Details *
                  </label>
                  <textarea
                    id="offer-details"
                    rows={2}
                    required
                    value={offerForm.details}
                    onChange={(e) => setOfferForm({ ...offerForm, details: e.target.value })}
                    placeholder="Highlight which brands, food packs, or life stages are covered in this offer..."
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  />
                </div>

                {/* Offer Banner Image Upload / Remove */}
                <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase text-[#FAF5E8]">
                      Offer Popup Image (Optional)
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#1A1A22] px-3 py-1.5 text-[11px] font-semibold text-[#E5B84B] hover:border-[#E5B84B] cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{offerForm.image ? 'Update Image' : 'Upload Image'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleOfferImageUpload}
                          className="hidden"
                        />
                      </label>
                      {offerForm.image && (
                        <button
                          type="button"
                          onClick={() => setOfferForm({ ...offerForm, image: '' })}
                          className="inline-flex items-center gap-1 rounded-full bg-red-950/50 border border-red-500/35 px-3 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-900/60 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove Image</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {offerForm.image ? (
                    <div className="h-32 w-full rounded-xl overflow-hidden border border-[#D4AF37]/25 bg-[#0D0D12]">
                      <img
                        src={offerForm.image}
                        alt="Offer banner preview"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#8E8779]">
                      No offer image attached — popup will display a sleek typography-focused card.
                    </p>
                  )}
                </div>

                {/* Validity Schedule */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="offer-valid-from"
                      className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                    >
                      Valid From *
                    </label>
                    <input
                      id="offer-valid-from"
                      type="datetime-local"
                      required
                      value={offerForm.validFrom}
                      onChange={(e) => setOfferForm({ ...offerForm, validFrom: e.target.value })}
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="offer-valid-to"
                      className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                    >
                      Valid To *
                    </label>
                    <input
                      id="offer-valid-to"
                      type="datetime-local"
                      required
                      value={offerForm.validTo}
                      onChange={(e) => setOfferForm({ ...offerForm, validTo: e.target.value })}
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="offer-coupon-select"
                      className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                    >
                      Linked Coupon
                    </label>
                    <select
                      id="offer-coupon-select"
                      value={offerForm.couponCode}
                      onChange={(e) => setOfferForm({ ...offerForm, couponCode: e.target.value })}
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8]"
                    >
                      <option value="">None</option>
                      {coupons.map((c) => (
                        <option key={c.id} value={c.code}>
                          {c.code} {c.active ? '' : '(Inactive)'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Specific Products Selector */}
                <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold uppercase text-[#FAF5E8]">
                        Specific Products Included ({offerForm.productIds.length} selected)
                      </h4>
                      <p className="text-[10.5px] text-[#A9A295]">
                        Selected products automatically display {offerForm.discountPercent || 0}% off while the offer is live.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOfferForm({ ...offerForm, productIds: [] })}
                      className="text-[11px] font-medium text-[#E5B84B] hover:underline cursor-pointer"
                    >
                      Clear Selection
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#E5B84B]" />
                    <input
                      type="search"
                      value={productPickerQuery}
                      onChange={(e) => setProductPickerQuery(e.target.value)}
                      placeholder="Filter products to include in this offer..."
                      className="w-full rounded-lg border border-[#D4AF37]/25 bg-[#17171E] py-1.5 pl-8 pr-3 text-xs text-[#FAF5E8] placeholder:text-[#8E8779]"
                    />
                  </div>

                  <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
                    {pickerFilteredProducts.map((p) => {
                      const checked = offerForm.productIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#E5B84B] bg-[#E5B84B]/10 text-[#FAF5E8]'
                              : 'border-[#D4AF37]/15 bg-[#16161C] text-[#C7C1B5] hover:border-[#D4AF37]/40'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleOfferProduct(p.id)}
                            className="h-3.5 w-3.5 accent-[#E5B84B] shrink-0"
                          />
                          <span className="truncate flex-1">
                            <strong className="text-[#E5B84B]">{p.brand}</strong> · {p.name}
                          </span>
                          <span className="text-[10.5px] text-[#A9A295] tabular-nums shrink-0">
                            {formatInr(p.price)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs text-[#FAF5E8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={offerForm.active}
                    onChange={(e) => setOfferForm({ ...offerForm, active: e.target.checked })}
                    className="h-4 w-4 rounded accent-[#E5B84B]"
                  />
                  <span>Activate Offer Popup on Homepage</span>
                </label>

                <div className="pt-2 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setOfferModalOpen(false)}
                    className="rounded-full border border-[#D4AF37]/40 px-5 py-2 text-xs font-semibold text-[#FAF5E8] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    <span>Save Offer</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
            Custom Cart Coupon Codes
          </h2>
          <p className="text-xs text-[#A9A295]">
            Create custom promo codes, set percentage or flat discounts, and activate or pause codes instantly.
          </p>
        </div>
        <button
          type="button"
          onClick={handleOpenAddCoupon}
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add Custom Coupon</span>
        </button>
      </div>

      <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-[#FAF5E8]">
            <thead className="bg-[#1A1A22] text-[#F4D57B] uppercase tracking-wider border-b border-[#D4AF37]/25">
              <tr>
                <th className="p-4">Coupon Code</th>
                <th className="p-4">Reward</th>
                <th className="p-4">Min Order</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4AF37]/15">
              {coupons.map((c) => (
                <tr key={c.id} data-testid={`admin-coupon-${c.code}`} className="hover:bg-[#16161C]">
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <Ticket className="h-4 w-4 text-[#E5B84B] shrink-0" />
                      <div>
                        <span className="font-mono font-bold text-sm text-[#FAF5E8]">
                          {c.code}
                        </span>
                        {c.description && (
                          <p className="text-[11px] text-[#A9A295]">{c.description}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-4 font-semibold text-[#F4D57B] tabular-nums">
                    {c.discountType === 'percent'
                      ? `${c.value}% Off`
                      : c.discountType === 'flat'
                        ? `${formatInr(c.value)} Off`
                        : 'Free Local Delivery'}
                  </td>
                  <td className="p-4 tabular-nums text-[#CFC9BD]">
                    {c.minSubtotal > 0 ? formatInr(c.minSubtotal) : 'No minimum'}
                  </td>
                  <td className="p-4">
                    <button
                      type="button"
                      onClick={() => handleToggleCouponActive(c.id)}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer border ${
                        c.active
                          ? 'bg-[#2E7D4A]/20 text-[#4ADE80] border-[#2E7D4A]/40'
                          : 'bg-[#1A1A22] text-[#A9A295] border-[#D4AF37]/25'
                      }`}
                    >
                      {c.active && <Check className="h-3 w-3" />}
                      <span>{c.active ? 'Active' : 'Inactive (Activate)'}</span>
                    </button>
                  </td>
                  <td className="p-4 text-right space-x-2 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleOpenEditCoupon(c)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                    >
                      <Edit className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCoupon(c.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-950/40 border border-red-500/30 px-3 py-1.5 text-xs text-red-300 hover:bg-red-900/60 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Coupon Editor Modal */}
      {couponModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/85 backdrop-blur-sm"
            onClick={() => setCouponModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-[#14141A] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
              <h3 className="font-serif-display text-lg font-semibold text-[#F4D57B] flex items-center gap-2">
                <Tag className="h-4 w-4" />
                <span>{editingCoupon ? 'Edit Coupon Code' : 'Add Custom Coupon Code'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCouponModalOpen(false)}
                aria-label="Close coupon modal"
                className="rounded-full bg-[#1E1E26] p-1.5 text-[#FAF5E8] hover:bg-[#2A2A36] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="coupon-code"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
                  Coupon Code *
                </label>
                <input
                  id="coupon-code"
                  type="text"
                  required
                  value={couponForm.code}
                  onChange={(e) =>
                    setCouponForm({
                      ...couponForm,
                      code: e.target.value.toUpperCase(),
                    })
                  }
                  placeholder="e.g. PAWS25"
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs font-mono uppercase text-[#FAF5E8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="coupon-type"
                    className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    Discount Type
                  </label>
                  <select
                    id="coupon-type"
                    value={couponForm.discountType}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        discountType: e.target.value as CouponDiscountType,
                      })
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8]"
                  >
                    <option value="percent">Percentage (% Off)</option>
                    <option value="flat">Flat Amount (₹ Off)</option>
                    <option value="free-delivery">Free Delivery</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="coupon-value"
                    className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    {couponForm.discountType === 'percent' ? 'Percent (%)' : 'Value (₹)'}
                  </label>
                  <input
                    id="coupon-value"
                    type="number"
                    min={0}
                    max={couponForm.discountType === 'percent' ? 90 : undefined}
                    disabled={couponForm.discountType === 'free-delivery'}
                    value={couponForm.discountType === 'free-delivery' ? 0 : couponForm.value}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, value: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] tabular-nums disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="coupon-min-subtotal"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
                  Minimum Order Subtotal (₹)
                </label>
                <input
                  id="coupon-min-subtotal"
                  type="number"
                  min={0}
                  value={couponForm.minSubtotal}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, minSubtotal: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor="coupon-description"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
                  Short Description
                </label>
                <input
                  id="coupon-description"
                  type="text"
                  value={couponForm.description}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, description: e.target.value })
                  }
                  placeholder="e.g. Festive 25% savings for members"
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#FAF5E8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={couponForm.active}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, active: e.target.checked })
                  }
                  className="h-4 w-4 rounded accent-[#E5B84B]"
                />
                <span>Activate Coupon Code Now</span>
              </label>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setCouponModalOpen(false)}
                  className="rounded-full border border-[#D4AF37]/40 px-5 py-2 text-xs font-semibold text-[#FAF5E8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Coupon</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
