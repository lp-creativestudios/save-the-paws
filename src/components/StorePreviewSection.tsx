import React, { useState } from 'react';
import { STORE_PRODUCTS, type ProductVariant, type StoreProduct } from '../data/storeData';
import { formatInr, resolveProductForVariant } from '../utils/cart';
import {
  applyActiveOfferToResolvedProduct,
  type DiscountOffer,
} from '../utils/offers';
import { isProduct3dMockupEnabled, resolveProductFrontBackImages } from '../utils/product3d';
import { PeekingKittenButton } from './PeekingKittenButton';
import { ProductImageLightbox } from './ProductImageViewer';
import { Product3DMockup } from './Product3DMockup';

interface StorePreviewSectionProps {
  products?: StoreProduct[];
  offers?: DiscountOffer[];
  nowMs?: number;
  onAddToCart: (product: StoreProduct) => boolean | void;
  onOpenStore: (productId?: string) => void;
}

export const StorePreviewSection: React.FC<StorePreviewSectionProps> = ({
  products = STORE_PRODUCTS,
  offers = [],
  nowMs,
  onAddToCart,
  onOpenStore,
}) => {
  // Display 6 dog & cat bestsellers simultaneously
  const bestsellerProducts = products.filter((p) => p.featured).slice(0, 6);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    initialIndex: number;
    title: string;
    subtitle: string;
    brand: string;
    unit: string;
    subCategory: string;
    enable3d: boolean;
  } | null>(null);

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
      offers,
      nowMs
    );
    const added = onAddToCart(resolved);
    if (added === false) return;
    setAddedId(resolved.id);
    window.setTimeout(() => {
      setAddedId((curr) => (curr === resolved.id ? null : curr));
    }, 1200);
  };

  return (
    <section
      id="store"
      className="relative overflow-hidden border-t border-[#D4AF37]/20 bg-[#09090B] md:min-h-0 flex flex-col justify-start md:justify-center pt-5 pb-12 md:py-20 max-md:snap-start max-md:scroll-mt-[48px]"
    >
      {/* Store Front Background Image & Ambient Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden flex items-center justify-center" aria-hidden="true">
        <img
          src="/assets/aistudio/Store_front_8e2f20e2.webp"
          alt="Save The Paws Store Front"
          loading="lazy"
          decoding="async"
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

        {/* 6 Bestsellers: Seamless floating 3D products (3-col mobile, 6-col desktop) */}
        <div className="mt-4 md:mt-10 grid grid-cols-3 md:grid-cols-3 lg:grid-cols-6 gap-x-2.5 gap-y-5 md:gap-x-5 md:gap-y-7">
          {bestsellerProducts.map((product) => {
            const activeVariant = getActiveVariant(product);
            const variantResolved = resolveProductForVariant(product, activeVariant?.id);
            const { product: resolvedProduct, appliedOffer } = applyActiveOfferToResolvedProduct(
              variantResolved,
              product.id,
              offers,
              nowMs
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
                className="group relative flex flex-col bg-transparent transition-transform duration-300 hover:-translate-y-1.5"
              >
                {/* Seamless Floating 3D Packaging Mockup — Hover to Magnify, Click/Touch to Open Full-Screen */}
                <Product3DMockup
                  src={resolvedProduct.image}
                  backSrc={resolveProductFrontBackImages(resolvedProduct.image, product.images).backImage}
                  alt={`${product.brand} ${product.name}`}
                  brand={product.brand}
                  unit={resolvedProduct.unit}
                  subCategory={product.subCategory}
                  fallbackLabel={product.brand}
                  broken={imgBroken}
                  soldOut={isSoldOut}
                  enable3d={isProduct3dMockupEnabled(product)}
                  zoomScale={1.75}
                  variant="floating"
                  showHintBadge={false}
                  containerClassName="aspect-[4/4.2] w-full shrink-0"
                  onImageError={() =>
                    setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                  }
                  onOpenLightbox={() => {
                    const gallery = Array.from(
                      new Set([
                        ...(product.images && product.images.length > 0
                          ? product.images
                          : [product.image]),
                        resolvedProduct.image,
                      ])
                    ).filter(Boolean);
                    setLightboxState({
                      images: gallery,
                      initialIndex: Math.max(0, gallery.indexOf(resolvedProduct.image)),
                      title: product.name,
                      subtitle: `${product.brand} · ${resolvedProduct.unit}`,
                      brand: product.brand,
                      unit: resolvedProduct.unit,
                      subCategory: product.subCategory,
                      enable3d: isProduct3dMockupEnabled(product),
                    });
                  }}
                />

                <div className="mt-1.5 md:mt-2 flex flex-1 min-h-0 flex-col justify-between px-0.5 text-center md:text-left">
                  <div className="min-w-0">
                    <div className="hidden md:flex items-center gap-1 text-[10.5px] font-medium text-[#E5B84B] leading-tight">
                      <span className="truncate font-semibold uppercase tracking-wider">{product.brand}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#A9A295] truncate">{resolvedProduct.unit}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenStore(product.id)}
                      className="text-center md:text-left cursor-pointer focus-visible:outline-none w-full"
                    >
                      <h3 className="md:mt-1 font-serif-display text-[10.5px] sm:text-xs md:text-sm font-semibold leading-[1.2] md:leading-snug text-[#FAF5E8] group-hover:text-[#F4D57B] transition-colors line-clamp-2">
                        {product.name}
                      </h3>
                    </button>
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
                                  : 'bg-white/[0.04] text-[#CFC9BD] border border-[#D4AF37]/25 hover:border-[#E5B84B]/60'
                              }`}
                            >
                              {variant.unit}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="mt-2 md:mt-2.5 flex items-center justify-between gap-1 border-t border-[#D4AF37]/15 pt-2">
                    <div className="flex items-baseline gap-1 min-w-0">
                      <span className="text-[10px] sm:text-xs md:text-sm font-semibold text-[#F4D57B] tabular-nums shrink-0">
                        {formatInr(resolvedProduct.price)}
                      </span>
                      {appliedOffer &&
                        resolvedProduct.originalPrice &&
                        resolvedProduct.originalPrice > resolvedProduct.price && (
                          <span className="hidden md:inline text-[10px] text-[#8E8779] line-through tabular-nums truncate">
                            {formatInr(resolvedProduct.originalPrice)}
                          </span>
                        )}
                    </div>
                    <button
                      type="button"
                      disabled={isSoldOut}
                      onClick={() => handleAdd(product, activeVariant?.id)}
                      className={`rounded-full px-2 py-0.5 sm:px-2.5 md:px-3 md:py-1 text-[8px] sm:text-[10px] md:text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                        isSoldOut
                          ? 'bg-white/[0.05] text-[#8E8779] border border-[#D4AF37]/20 cursor-not-allowed'
                          : isAdded
                            ? 'bg-[#2E7D4A] text-white cursor-pointer'
                            : 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B] hover:brightness-110 cursor-pointer'
                      }`}
                    >
                      {isSoldOut ? 'Sold Out' : isAdded ? 'Added' : 'Add'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <ProductImageLightbox
        isOpen={Boolean(lightboxState)}
        images={lightboxState?.images ?? []}
        initialIndex={lightboxState?.initialIndex ?? 0}
        title={lightboxState?.title ?? ''}
        subtitle={lightboxState?.subtitle}
        brand={lightboxState?.brand}
        unit={lightboxState?.unit}
        subCategory={lightboxState?.subCategory}
        enable3d={lightboxState?.enable3d ?? true}
        onClose={() => setLightboxState(null)}
      />
    </section>
  );
};
