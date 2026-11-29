import React, { useRef, useState } from 'react';
import { STORE_PRODUCTS, type ProductVariant, type StoreProduct } from '../data/storeData';
import { formatInr, resolveProductForVariant } from '../utils/cart';
import {
  applyActiveOfferToResolvedProduct,
  type DiscountOffer,
} from '../utils/offers';
import { PeekingKittenButton } from './PeekingKittenButton';
import { PersianCatStage } from './PersianCatStage';

interface StorePreviewSectionProps {
  products?: StoreProduct[];
  offers?: DiscountOffer[];
  onAddToCart: (product: StoreProduct) => void;
  onOpenStore: (productId?: string) => void;
}

export const StorePreviewSection: React.FC<StorePreviewSectionProps> = ({
  products = STORE_PRODUCTS,
  offers = [],
  onAddToCart,
  onOpenStore,
}) => {
  const storePreviewRef = useRef<HTMLElement | null>(null);
  // Display 6 dog & cat bestsellers simultaneously
  const bestsellerProducts = products.filter((p) => p.featured).slice(0, 6);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});

  const getActiveVariant = (product: StoreProduct): ProductVariant | undefined => {
    if (!product.variants || product.variants.length === 0) return undefined;
    const chosenId = selectedVariants[product.id];
    return product.variants.find((v) => v.id === chosenId) ?? product.variants[0];
  };

  const handleAdd = (product: StoreProduct, variantId?: string) => {
    const variantResolved = resolveProductForVariant(product, variantId);
    const { product: resolved } = applyActiveOfferToResolvedProduct(
      variantResolved,
      product.id,
      offers
    );
    onAddToCart(resolved);
    setAddedId(resolved.id);
    window.setTimeout(() => {
      setAddedId((curr) => (curr === resolved.id ? null : curr));
    }, 1200);
  };

  return (
    <section
      id="store"
      ref={storePreviewRef}
      className="relative overflow-hidden border-t border-[#D4AF37]/20 bg-[#09090B] md:min-h-0 flex flex-col justify-start md:justify-center pt-5 pb-12 md:py-20 max-md:snap-start max-md:scroll-mt-[48px]"
    >
      {/* Store Front Background Image & Ambient Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden flex items-center justify-center" aria-hidden="true">
        <img
          src="/assets/aistudio/Store_front_8e2f20e2.png"
          alt="Save The Paws Store Front"
          className="h-full w-full object-contain opacity-30 md:opacity-40"
        />
        <div className="absolute inset-0 bg-[#09090B]/82" />
        <div
          className="md:hidden absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 92% 58% at 50% 62%, rgba(229,184,75,0.14) 0%, rgba(212,175,55,0.05) 45%, rgba(9,9,11,0) 80%)',
          }}
        />
        <div
          className="hidden md:block absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 60% at 50% 55%, rgba(229,184,75,0.11) 0%, rgba(9,9,11,0) 75%)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-7xl px-3.5 md:px-8 flex flex-col justify-start md:justify-center">
        <h2
          className="md:hidden font-serif-display text-[22px] sm:text-3xl font-semibold text-[#FAF5E8] uppercase tracking-tight text-center"
          style={{ textWrap: 'balance' }}
        >
          OUR BESTSELLERS
        </h2>

        <div data-testid="store-preview-header" className="mt-1.5 md:mt-0 flex flex-col items-center md:flex-row md:items-end md:justify-between gap-2 md:gap-4">
          <div className="min-w-0">
            <h2
              className="hidden md:block font-serif-display text-3xl md:text-4xl font-semibold text-[#FAF5E8] uppercase tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              OUR BESTSELLERS
            </h2>
            <p className="md:mt-2.5 max-w-2xl text-xs sm:text-sm md:text-base leading-relaxed text-[#C7C1B5] text-center md:text-left">
              Vet recommended Meds, Food, Treats, Toys, Petcare Products, Pet Accessories &amp; more.
            </p>
          </div>

          {/* Open Store Button with Peeking Kitten above pill (matching reference) */}
          <div className="shrink-0 mt-[52px] md:mt-0">
            <PeekingKittenButton label="Open Store" onClick={() => onOpenStore()} />
          </div>
        </div>

        {/* 6 Bestsellers: 2 rows of 3 identical square cubes on mobile placed right under button, single 6-col row on PC */}
        <div className="mt-3 md:mt-10 grid grid-cols-3 md:grid-cols-3 lg:grid-cols-6 gap-2 md:gap-4">
          {bestsellerProducts.map((product) => {
            const activeVariant = getActiveVariant(product);
            const variantResolved = resolveProductForVariant(product, activeVariant?.id);
            const { product: resolvedProduct } = applyActiveOfferToResolvedProduct(
              variantResolved,
              product.id,
              offers
            );
            const isAdded = addedId === resolvedProduct.id;
            const isSoldOut = product.badge === 'Sold Out';
            const imgKey = `${product.id}:${resolvedProduct.image}`;
            const imgBroken = brokenImages[imgKey];
            const hasMultiVariants = Boolean(product.variants && product.variants.length > 1);
            return (
              <article
                key={product.id}
                data-product-id={product.id}
                className="group max-md:aspect-square flex flex-col overflow-hidden rounded-xl md:rounded-2xl border border-[#D4AF37]/30 bg-[#121217] shadow-[0_12px_28px_-14px_rgba(0,0,0,0.85)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F4D57B]/75"
              >
                {/* Warm Ivory Studio Stage */}
                <button
                  type="button"
                  onClick={() => onOpenStore(product.id)}
                  aria-label={`View ${product.brand} ${product.name}`}
                  className="relative h-[48%] sm:h-[125px] md:h-auto md:aspect-[4/3] w-full shrink-0 overflow-hidden border-b border-[#D4AF37]/20 bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F6F2E8_74%,#ECE4D2_100%)] flex items-center justify-center cursor-pointer"
                >
                  {!imgBroken ? (
                    <img
                      src={resolvedProduct.image}
                      alt={`${product.brand} ${product.name}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                      }
                      className={`h-full w-full object-contain p-1.5 sm:p-2 md:p-3 mix-blend-multiply transition-transform duration-300 group-hover:scale-[1.04] ${
                        isSoldOut ? 'opacity-55' : ''
                      }`}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center px-2 md:px-4 text-center">
                      <span className="font-serif-display text-xs md:text-base font-medium text-[#7A5E1B]">
                        {product.brand}
                      </span>
                    </div>
                  )}
                </button>

                <div className="flex flex-1 min-h-0 flex-col justify-between p-1.5 sm:p-2.5 md:p-3.5">
                  <div className="min-w-0">
                    <div className="hidden md:flex items-center gap-1 text-[11px] font-medium text-[#E5B84B] leading-tight">
                      <span className="truncate font-semibold uppercase tracking-wider">{product.brand}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#A9A295] truncate">{resolvedProduct.unit}</span>
                    </div>
                    <h3 className="md:mt-1 font-serif-display text-[9.5px] sm:text-xs md:text-sm font-semibold leading-[1.15] md:leading-snug text-[#FAF5E8] line-clamp-2">
                      {product.name}
                    </h3>
                    <p className="mt-1 hidden md:line-clamp-2 text-[11px] leading-relaxed text-[#B5AFA2]">
                      {product.description}
                    </p>
                    {hasMultiVariants && product.variants && (
                      <div className="mt-2 hidden md:flex flex-wrap gap-1">
                        {product.variants.map((variant) => {
                          const isSelected = activeVariant?.id === variant.id;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() =>
                                setSelectedVariants((prev) => ({
                                  ...prev,
                                  [product.id]: variant.id,
                                }))
                              }
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                                  : 'bg-[#1A1A22] text-[#CFC9BD] border border-[#D4AF37]/25 hover:border-[#E5B84B]/60'
                              }`}
                            >
                              {variant.unit}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-1 md:mt-3 flex items-center justify-between gap-1 border-t border-[#D4AF37]/20 pt-1 md:pt-3">
                    <span className="text-[9.5px] sm:text-xs md:text-sm font-semibold text-[#F4D57B] tabular-nums shrink-0">
                      {formatInr(resolvedProduct.price)}
                    </span>
                    <button
                      type="button"
                      disabled={isSoldOut}
                      onClick={() => handleAdd(product, activeVariant?.id)}
                      className={`rounded-full px-1.5 py-0.5 sm:px-2.5 md:px-3 md:py-1.5 text-[7.5px] sm:text-[10px] md:text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                        isSoldOut
                          ? 'bg-[#1D1D24] text-[#8E8779] border border-[#D4AF37]/20 cursor-not-allowed'
                          : isAdded
                            ? 'bg-[#2E7D4A] text-white cursor-pointer'
                            : 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B] hover:brightness-110 cursor-pointer'
                      }`}
                    >
                      {isSoldOut ? 'Sold Out' : isAdded ? 'Added' : 'Add to Cart'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <PersianCatStage sectionRef={storePreviewRef} targetSelector='[data-testid="store-preview-header"]' />
    </section>
  );
};
