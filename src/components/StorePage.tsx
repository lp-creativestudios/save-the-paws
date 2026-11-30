import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Filter,
  Grid,
  List,
  Search,
  ShoppingBag,
  Star,
  X,
} from 'lucide-react';
import {
  STORE_PRODUCTS,
  SUB_CATEGORIES,
  type LifeStage,
  type PetCategory,
  type ProductVariant,
  type StoreProduct,
  type SubCategory,
} from '../data/storeData';
import { getAvailableAdminBrands } from '../utils/adminProducts';
import {
  filterProducts,
  formatInr,
  resolveProductForVariant,
  type SortOrder,
} from '../utils/cart';
import {
  applyActiveOfferToResolvedProduct,
  type DiscountOffer,
} from '../utils/offers';
import {
  applyDocumentSeo,
  buildCatalogJsonLd,
  buildProductJsonLd,
  resolveProductSeo,
  STORE_CATALOG_SEO,
} from '../utils/seo';
import { ProductImageLightbox } from './ProductImageViewer';
import { Product3DMockup } from './Product3DMockup';

interface StorePageProps {
  products?: StoreProduct[];
  offers?: DiscountOffer[];
  activeOfferFilterId?: string | null;
  onClearOfferFilter?: () => void;
  initialProductId?: string | null;
  onClearInitialProduct?: () => void;
  onBackHome: () => void;
  onAddToCart: (product: StoreProduct) => void;
  cartCount: number;
  onOpenCart: () => void;
}

export const StorePage: React.FC<StorePageProps> = ({
  products = STORE_PRODUCTS,
  offers = [],
  activeOfferFilterId = null,
  onClearOfferFilter,
  initialProductId = null,
  onClearInitialProduct,
  onBackHome,
  onAddToCart,
  cartCount,
  onOpenCart,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [petCategory, setPetCategory] = useState<PetCategory | 'all'>('all');
  const [subCategory, setSubCategory] = useState<SubCategory | 'all'>('all');
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [lifeStage, setLifeStage] = useState<LifeStage | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOrder>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [addedId, setAddedId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [selectedProduct, setSelectedProduct] = useState<StoreProduct | null>(null);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [galleryOverrideUrl, setGalleryOverrideUrl] = useState<string | null>(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    initialIndex: number;
    title: string;
    subtitle: string;
    brand: string;
    unit: string;
    subCategory: string;
  } | null>(null);

  const openImageLightbox = (
    product: StoreProduct,
    activeImageUrl: string,
    activeUnit: string
  ) => {
    const gallery = Array.from(
      new Set([
        ...(product.images && product.images.length > 0 ? product.images : [product.image]),
        activeImageUrl,
      ])
    ).filter(Boolean);
    const initialIndex = Math.max(0, gallery.indexOf(activeImageUrl));
    setLightboxState({
      images: gallery,
      initialIndex,
      title: product.name,
      subtitle: `${product.brand} · ${activeUnit}`,
      brand: product.brand,
      unit: activeUnit,
      subCategory: product.subCategory,
    });
  };

  const getActiveVariant = (product: StoreProduct): ProductVariant | undefined => {
    if (!product.variants || product.variants.length === 0) return undefined;
    const chosenId = selectedVariants[product.id];
    return product.variants.find((v) => v.id === chosenId) ?? product.variants[0];
  };

  const handleSelectVariant = (productId: string, variantId: string) => {
    setSelectedVariants((prev) => ({ ...prev, [productId]: variantId }));
    setGalleryOverrideUrl(null);
  };

  const hasHandledUrlParamRef = useRef(false);

  const openQuickView = (product: StoreProduct) => {
    setSelectedProduct(product);
    setGalleryOverrideUrl(null);
  };

  const closeQuickView = () => {
    if (typeof window !== 'undefined' && window.location.search.includes('product=')) {
      const baseUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState(null, '', baseUrl);
    }
    setSelectedProduct(null);
    setGalleryOverrideUrl(null);
  };

  useEffect(() => {
    if (initialProductId) {
      hasHandledUrlParamRef.current = true;
      const target = products.find((p) => p.id === initialProductId);
      if (target) {
        setSelectedProduct(target);
        setGalleryOverrideUrl(null);
      }
      onClearInitialProduct?.();
      return;
    }

    if (!hasHandledUrlParamRef.current && typeof window !== 'undefined') {
      hasHandledUrlParamRef.current = true;
      const paramId = new URLSearchParams(window.location.search).get('product');
      if (paramId) {
        const target = products.find((p) => p.id === paramId);
        if (target) {
          setSelectedProduct(target);
        }
      }
    }
  }, [initialProductId, products, onClearInitialProduct]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const baseUrl = `${window.location.origin}${window.location.pathname}`;

    if (selectedProduct) {
      const freshProduct =
        products.find((p) => p.id === selectedProduct.id) ?? selectedProduct;
      const chosenId = selectedVariants[freshProduct.id];
      const activeVar =
        freshProduct.variants && freshProduct.variants.length > 0
          ? freshProduct.variants.find((v) => v.id === chosenId) ??
            freshProduct.variants[0]
          : undefined;
      const resolved = resolveProductForVariant(freshProduct, activeVar?.id);
      const seo = resolveProductSeo(freshProduct, resolved.unit);
      const productUrl = `${baseUrl}?product=${encodeURIComponent(freshProduct.id)}`;

      if (window.location.search !== `?product=${encodeURIComponent(freshProduct.id)}`) {
        window.history.replaceState(null, '', productUrl);
      }

      applyDocumentSeo({
        title: seo.title,
        description: seo.description,
        canonicalUrl: productUrl,
        jsonLd: buildProductJsonLd(freshProduct, resolved, productUrl),
      });
    } else {
      if (window.location.search.includes('product=')) {
        window.history.replaceState(null, '', baseUrl);
      }
      applyDocumentSeo({
        title: STORE_CATALOG_SEO.title,
        description: STORE_CATALOG_SEO.description,
        canonicalUrl: baseUrl,
        jsonLd: buildCatalogJsonLd(products, baseUrl),
      });
    }
  }, [selectedProduct, products, selectedVariants]);

  useEffect(() => {
    if (offers.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [offers.length]);

  useEffect(() => {
    if ((!selectedProduct && !mobileFilterOpen) || lightboxState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedProduct) {
          closeQuickView();
        } else if (mobileFilterOpen) {
          setMobileFilterOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedProduct, mobileFilterOpen, lightboxState]);

  const availableBrands = useMemo(
    () => getAvailableAdminBrands(products),
    [products]
  );

  const activeFilterOffer = useMemo(
    () =>
      activeOfferFilterId
        ? offers.find((o) => o.id === activeOfferFilterId) ?? null
        : null,
    [offers, activeOfferFilterId]
  );

  const filteredProducts = useMemo(() => {
    const baseFiltered = filterProducts(products, {
      petCategory,
      subCategory,
      selectedBrands,
      lifeStage,
      searchQuery,
      sortBy,
    });
    if (!activeFilterOffer) return baseFiltered;
    return baseFiltered.filter((p) =>
      activeFilterOffer.productIds.includes(p.id)
    );
  }, [
    products,
    petCategory,
    subCategory,
    selectedBrands,
    lifeStage,
    searchQuery,
    sortBy,
    activeFilterOffer,
  ]);

  const handleBrandToggle = (brand: string) => {
    setSelectedBrands((prev) =>
      prev.includes(brand) ? prev.filter((b) => b !== brand) : [...prev, brand]
    );
  };

  const handleAdd = (
    product: StoreProduct,
    variantId?: string,
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    const variantResolved = resolveProductForVariant(product, variantId);
    const { product: offerResolved } = applyActiveOfferToResolvedProduct(
      variantResolved,
      product.id,
      offers,
      nowMs
    );
    onAddToCart(offerResolved);
    setAddedId(offerResolved.id);
    window.setTimeout(() => {
      setAddedId((curr) => (curr === offerResolved.id ? null : curr));
    }, 1100);
  };

  const clearAllFilters = () => {
    setPetCategory('all');
    setSubCategory('all');
    setSelectedBrands([]);
    setLifeStage('all');
    setSearchQuery('');
    onClearOfferFilter?.();
  };

  return (
    <main className="relative bg-[#09090B] min-h-[85vh] overflow-hidden text-[#FAF5E8]">
      {/* Store Front Background Image */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden flex items-center justify-center" aria-hidden="true">
        <img
          src="/assets/aistudio/Store_front_8e2f20e2.webp"
          alt="Save The Paws Store Front"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain opacity-25 md:opacity-35"
        />
        <div className="absolute inset-0 bg-[#09090B]/88" />
      </div>

      {/* Top Header & Navigation */}
      <div data-testid="store-header-box" className="relative z-10 border-b border-[#D4AF37]/25 bg-[#101014]/94 backdrop-blur-md">
        <div className="mx-auto max-w-[1480px] px-4 md:px-8 py-5 md:py-7">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#E5B84B] hover:text-[#F4D57B] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Home</span>
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileFilterOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#16161B] px-3.5 py-2 text-xs font-medium text-[#FAF5E8] lg:hidden hover:border-[#E5B84B] cursor-pointer"
              >
                <Filter className="h-3.5 w-3.5 text-[#E5B84B]" />
                <span>Filters</span>
                {(selectedBrands.length > 0 ||
                  lifeStage !== 'all' ||
                  subCategory !== 'all' ||
                  petCategory !== 'all' ||
                  Boolean(activeFilterOffer)) && (
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#E5B84B] text-[9px] font-bold text-[#09090B]">
                    !
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenCart}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-4 py-2 md:px-5 md:py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer shadow-lg shadow-[#E5B84B]/10"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Cart</span>
                <span className="tabular-nums">({cartCount})</span>
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h1 className="font-serif-display text-2xl sm:text-3xl md:text-4xl font-semibold uppercase tracking-tight text-[#FAF5E8]">
                Save The Paws Megastore
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-[#C7C1B5] max-w-xl">
                Authorized retailer for Drools, Farmina, Me-O, Pedigree, Purina, Royal Canin, Sheba, Signature, TopTail &amp; Whiskas.
              </p>
            </div>

            {/* Search and Sort */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E5B84B]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search food, treats, brands..."
                  aria-label="Search products"
                  className="w-full rounded-full border border-[#D4AF37]/40 bg-[#16161B] py-2 pl-9 pr-4 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8E8779] hover:text-[#FAF5E8] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOrder)}
                className="rounded-full border border-[#D4AF37]/40 bg-[#16161B] px-3.5 py-2 text-xs font-medium text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="rating">Sort: Highest Rated</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>

              <div className="hidden sm:inline-flex items-center rounded-full border border-[#D4AF37]/40 bg-[#16161B] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`rounded-full p-1.5 ${viewMode === 'grid' ? 'bg-[#E5B84B] text-[#09090B]' : 'text-[#A9A295] hover:text-[#FAF5E8]'}`}
                  aria-label="Grid view"
                >
                  <Grid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`rounded-full p-1.5 ${viewMode === 'list' ? 'bg-[#E5B84B] text-[#09090B]' : 'text-[#A9A295] hover:text-[#FAF5E8]'}`}
                  aria-label="List view"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Layout (Sidebar + Dense Floating Product Grid) */}
      <div className="relative z-10 mx-auto max-w-[1480px] px-4 md:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)] xl:grid-cols-[238px_minmax(0,1fr)] gap-6 xl:gap-8">
          
          {/* Desktop Filter Sidebar */}
          <aside className="hidden lg:block space-y-6">
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217]/90 p-5 backdrop-blur-md shadow-xl">
              <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
                <h3 className="font-serif-display text-sm font-semibold uppercase tracking-wider text-[#F4D57B]">
                  Filters
                </h3>
                {(selectedBrands.length > 0 ||
                  lifeStage !== 'all' ||
                  subCategory !== 'all' ||
                  petCategory !== 'all' ||
                  Boolean(activeFilterOffer) ||
                  searchQuery.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-[11px] font-medium text-[#E5B84B] hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                )}
              </div>

              {/* Pet Category */}
              <div className="mt-5 space-y-2.5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">
                  Pet Type
                </h4>
                <div className="space-y-1">
                  {[
                    { id: 'all', label: 'All Pets' },
                    { id: 'dog', label: 'Dog Store' },
                    { id: 'cat', label: 'Cat Store' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPetCategory(cat.id as any)}
                      className={`w-full text-left rounded-lg px-3 py-1.5 text-xs transition-colors flex items-center justify-between ${
                        petCategory === cat.id
                          ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                          : 'text-[#C7C1B5] hover:bg-[#1A1A22] hover:text-[#FAF5E8]'
                      }`}
                    >
                      <span>{cat.label}</span>
                      {petCategory === cat.id && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Life Stage */}
              <div className="mt-6 space-y-2.5 border-t border-[#D4AF37]/15 pt-5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">
                  Life Stage &amp; Age
                </h4>
                <div className="space-y-1">
                  {[
                    { id: 'all', label: 'All Stages' },
                    { id: 'puppy', label: 'Puppy (0-12m)' },
                    { id: 'adult dog', label: 'Adult Dog' },
                    { id: 'kitten', label: 'Kitten (0-12m)' },
                    { id: 'adult cat', label: 'Adult Cat' },
                  ].map((stage) => (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setLifeStage(stage.id as any)}
                      className={`w-full text-left rounded-lg px-3 py-1.5 text-xs transition-colors flex items-center justify-between ${
                        lifeStage === stage.id
                          ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                          : 'text-[#C7C1B5] hover:bg-[#1A1A22] hover:text-[#FAF5E8]'
                      }`}
                    >
                      <span>{stage.label}</span>
                      {lifeStage === stage.id && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Brands Filter */}
              <div className="mt-6 space-y-2.5 border-t border-[#D4AF37]/15 pt-5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">
                  Filter by Brand
                </h4>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 no-scrollbar">
                  {availableBrands.map((brand) => {
                    const isChecked = selectedBrands.includes(brand);
                    return (
                      <label
                        key={brand}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs text-[#C7C1B5] hover:bg-[#1A1A22] hover:text-[#FAF5E8] cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleBrandToggle(brand)}
                          className="h-3.5 w-3.5 rounded border-[#D4AF37]/40 bg-[#16161B] text-[#E5B84B] focus:ring-0 cursor-pointer accent-[#E5B84B]"
                        />
                        <span className="flex-1">{brand}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Subcategories */}
              <div className="mt-6 space-y-2.5 border-t border-[#D4AF37]/15 pt-5">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">
                  Category Type
                </h4>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setSubCategory('all')}
                    className={`w-full text-left rounded-lg px-3 py-1.5 text-xs transition-colors flex items-center justify-between ${
                      subCategory === 'all'
                        ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                        : 'text-[#C7C1B5] hover:bg-[#1A1A22] hover:text-[#FAF5E8]'
                    }`}
                  >
                    <span>All Products</span>
                    {subCategory === 'all' && <Check className="h-3.5 w-3.5" />}
                  </button>
                  {SUB_CATEGORIES.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSubCategory(sub)}
                      className={`w-full text-left rounded-lg px-3 py-1.5 text-xs transition-colors flex items-center justify-between ${
                        subCategory === sub
                          ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                          : 'text-[#C7C1B5] hover:bg-[#1A1A22] hover:text-[#FAF5E8]'
                      }`}
                    >
                      <span className="truncate">{sub}</span>
                      {subCategory === sub && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Product Grid Area */}
          <div className="min-w-0 space-y-6">
            
            {/* Active Filters Pill Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#A9A295]">
                Showing <strong className="text-[#FAF5E8]">{filteredProducts.length}</strong> products
              </span>
              {selectedBrands.map((b) => (
                <span
                  key={b}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1 text-[11px] text-[#F4D57B]"
                >
                  <span>{b}</span>
                  <button type="button" onClick={() => handleBrandToggle(b)} aria-label={`Remove ${b} filter`} className="hover:text-white cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              {activeFilterOffer && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E5B84B]/15 border border-[#E5B84B]/50 px-3 py-1 text-[11px] font-semibold text-[#F4D57B]">
                  <span>
                    Offer: {activeFilterOffer.name} ({activeFilterOffer.discountPercent}% OFF)
                  </span>
                  <button
                    type="button"
                    onClick={() => onClearOfferFilter?.()}
                    aria-label="Clear offer filter"
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {petCategory !== 'all' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1 text-[11px] text-[#F4D57B]">
                  <span className="capitalize">Pet: {petCategory}</span>
                  <button
                    type="button"
                    onClick={() => setPetCategory('all')}
                    aria-label="Remove pet type filter"
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {subCategory !== 'all' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1 text-[11px] text-[#F4D57B]">
                  <span>{subCategory}</span>
                  <button
                    type="button"
                    onClick={() => setSubCategory('all')}
                    aria-label={`Remove ${subCategory} filter`}
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {lifeStage !== 'all' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1 text-[11px] text-[#F4D57B]">
                  <span className="capitalize">Stage: {lifeStage}</span>
                  <button
                    type="button"
                    onClick={() => setLifeStage('all')}
                    aria-label="Remove life stage filter"
                    className="hover:text-white cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-12 text-center shadow-xl">
                <p className="font-serif-display text-2xl font-semibold text-[#FAF5E8]">
                  No matching pet products found
                </p>
                <p className="mt-2 text-sm text-[#B5AFA2]">
                  Try modifying your brand selections, life stage, or search filters.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-6 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div
                data-testid="store-product-grid"
                className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-x-4 gap-y-8 xl:gap-x-5 xl:gap-y-9"
              >
                {filteredProducts.map((product) => {
                  const activeVariant = getActiveVariant(product);
                  const variantResolved = resolveProductForVariant(product, activeVariant?.id);
                  const { product: resolvedProduct, appliedOffer } =
                    applyActiveOfferToResolvedProduct(
                      variantResolved,
                      product.id,
                      offers,
                      nowMs
                    );
                  const displayImage = resolvedProduct.image;
                  const displayUnit = resolvedProduct.unit;
                  const displayPrice = resolvedProduct.price;
                  const displayOriginalPrice = resolvedProduct.originalPrice;
                  const isAdded = addedId === resolvedProduct.id;
                  const isSoldOut = product.badge === 'Sold Out';
                  const imgKey = `${product.id}:${displayImage}`;
                  const imgBroken = brokenImages[imgKey];
                  const hasMultiVariants = Boolean(product.variants && product.variants.length > 1);

                  return (
                    <article
                      key={product.id}
                      data-product-id={product.id}
                      data-seo-title={product.seoMetaTitle || ''}
                      data-seo-description={product.seoMetaDescription || ''}
                      className="group relative flex flex-col bg-transparent transition-transform duration-300 hover:-translate-y-1.5"
                    >
                      {/* Seamless Floating Auto-Orbiting 3D Packaging Mockup */}
                      <Product3DMockup
                        src={displayImage}
                        alt={`${product.brand} ${product.name} (${displayUnit})`}
                        brand={product.brand}
                        unit={displayUnit}
                        subCategory={product.subCategory}
                        fallbackLabel={product.brand}
                        broken={imgBroken}
                        soldOut={isSoldOut}
                        zoomScale={1.75}
                        variant="floating"
                        showHintBadge={false}
                        containerClassName="aspect-[4/4.2] w-full"
                        onImageError={() =>
                          setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                        }
                        onOpenLightbox={() =>
                          openImageLightbox(product, displayImage, displayUnit)
                        }
                      >
                        {isSoldOut && (
                          <span className="absolute right-1 top-1 z-10 rounded bg-[#09090B]/90 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[#F4D57B] border border-[#D4AF37]/40">
                            Sold Out
                          </span>
                        )}
                      </Product3DMockup>

                      {/* Content — Click to Open Product Quick-View */}
                      <button
                        type="button"
                        onClick={() => openQuickView(product)}
                        className="mt-2 flex flex-1 flex-col px-0.5 pb-2 w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B84B]/70 rounded-lg"
                      >
                        <div className="flex items-center justify-between gap-1.5 text-[10.5px] w-full">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="font-semibold uppercase tracking-wider text-[#E5B84B] truncate">
                              {product.brand}
                            </span>
                            <span className="text-[#787166]" aria-hidden="true">·</span>
                            <span className="text-[#A9A295] truncate">{displayUnit}</span>
                          </div>
                          <div className="flex items-center gap-0.5 text-[#E5B84B] shrink-0 tabular-nums">
                            <Star className="h-2.5 w-2.5 fill-[#E5B84B]" aria-hidden="true" />
                            <span className="font-semibold">{product.rating}</span>
                          </div>
                        </div>

                        <h3 className="mt-1 font-serif-display text-sm font-semibold text-[#FAF5E8] leading-snug group-hover:text-[#F4D57B] transition-colors line-clamp-2">
                          {product.name}
                        </h3>
                      </button>

                      {/* Package Weight Selector */}
                      {hasMultiVariants && product.variants && (
                        <div
                          className="px-0.5 pb-2"
                          role="group"
                          aria-label={`Select weight pack for ${product.name}`}
                        >
                          <div className="flex flex-wrap gap-1">
                            {product.variants.map((variant) => {
                              const isSelected = activeVariant?.id === variant.id;
                              return (
                                <button
                                  key={variant.id}
                                  type="button"
                                  aria-pressed={isSelected}
                                  onClick={() => handleSelectVariant(product.id, variant.id)}
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                                      : 'bg-white/[0.04] text-[#CFC9BD] border border-[#D4AF37]/25 hover:border-[#E5B84B]/65 hover:text-[#FAF5E8]'
                                  }`}
                                >
                                  {variant.unit}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <div className="mt-auto px-0.5 pt-2 flex items-center justify-between gap-2 border-t border-[#D4AF37]/15">
                        <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
                          <span className="text-sm font-bold text-[#F4D57B] tabular-nums">
                            {formatInr(displayPrice)}
                          </span>
                          {displayOriginalPrice && displayOriginalPrice > displayPrice && (
                            <span className="text-[11px] text-[#8E8779] line-through tabular-nums">
                              {formatInr(displayOriginalPrice)}
                            </span>
                          )}
                          {appliedOffer && (
                            <span className="text-[10px] font-semibold text-[#4ADE80] tabular-nums">
                              {appliedOffer.discountPercent}% OFF
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isSoldOut}
                          onClick={(e) => handleAdd(product, activeVariant?.id, e)}
                          className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                            isSoldOut
                              ? 'bg-white/[0.05] text-[#8E8779] border border-[#D4AF37]/20 cursor-not-allowed'
                              : isAdded
                                ? 'bg-[#2E7D4A] text-white cursor-pointer'
                                : 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B] hover:brightness-110 shadow-md cursor-pointer'
                          }`}
                        >
                          {isSoldOut ? 'Sold Out' : isAdded ? 'Added' : 'Add to Cart'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              /* Seamless Floating List View */
              <div className="divide-y divide-[#D4AF37]/15">
                {filteredProducts.map((product) => {
                  const activeVariant = getActiveVariant(product);
                  const variantResolved = resolveProductForVariant(product, activeVariant?.id);
                  const { product: resolvedProduct, appliedOffer } =
                    applyActiveOfferToResolvedProduct(
                      variantResolved,
                      product.id,
                      offers,
                      nowMs
                    );
                  const displayImage = resolvedProduct.image;
                  const displayUnit = resolvedProduct.unit;
                  const displayPrice = resolvedProduct.price;
                  const displayOriginalPrice = resolvedProduct.originalPrice;
                  const isAdded = addedId === resolvedProduct.id;
                  const isSoldOut = product.badge === 'Sold Out';
                  const imgKey = `${product.id}:${displayImage}`;
                  const imgBroken = brokenImages[imgKey];
                  const hasMultiVariants = Boolean(product.variants && product.variants.length > 1);

                  return (
                    <article
                      key={product.id}
                      data-product-id={product.id}
                      data-seo-title={product.seoMetaTitle || ''}
                      data-seo-description={product.seoMetaDescription || ''}
                      className="group flex flex-col sm:flex-row sm:items-center bg-transparent py-5 gap-4 transition-all"
                    >
                      <div className="flex flex-1 flex-col gap-3 min-w-0">
                        <div className="flex flex-1 flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                          <Product3DMockup
                            src={displayImage}
                            alt={`${product.brand} ${product.name} (${displayUnit})`}
                            brand={product.brand}
                            unit={displayUnit}
                            subCategory={product.subCategory}
                            fallbackLabel={product.brand}
                            broken={imgBroken}
                            soldOut={isSoldOut}
                            zoomScale={1.75}
                            variant="floating"
                            showHintBadge={false}
                            containerClassName="h-32 w-full sm:w-32 shrink-0"
                            onImageError={() =>
                              setBrokenImages((prev) => ({ ...prev, [imgKey]: true }))
                            }
                            onOpenLightbox={() =>
                              openImageLightbox(product, displayImage, displayUnit)
                            }
                          >
                            {isSoldOut && (
                              <span className="absolute right-1 top-1 z-10 rounded bg-[#09090B]/90 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#F4D57B] border border-[#D4AF37]/40">
                                Sold Out
                              </span>
                            )}
                          </Product3DMockup>

                          <button
                            type="button"
                            onClick={() => openQuickView(product)}
                            className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold uppercase tracking-wider text-[#E5B84B]">
                                  {product.brand}
                                </span>
                                <span className="text-[#787166]" aria-hidden="true">·</span>
                                <span className="text-[#A9A295]">{displayUnit}</span>
                              </div>
                              <div className="flex items-center gap-1 text-xs text-[#E5B84B] tabular-nums">
                                <Star className="h-3 w-3 fill-[#E5B84B]" aria-hidden="true" />
                                <span className="font-semibold">{product.rating}</span>
                                <span className="text-[#8E8779]">({product.reviewsCount})</span>
                              </div>
                            </div>

                            <h3 className="mt-1 font-serif-display text-lg font-semibold text-[#FAF5E8] group-hover:text-[#F4D57B] transition-colors">
                              {product.name}
                            </h3>
                            <p className="mt-1 text-xs text-[#B5AFA2] line-clamp-2">
                              {product.description}
                            </p>
                          </button>
                        </div>

                        {hasMultiVariants && product.variants && (
                          <div
                            className="flex flex-wrap gap-1.5 sm:pl-36"
                            role="group"
                            aria-label={`Select weight pack for ${product.name}`}
                          >
                            {product.variants.map((variant) => {
                              const isSelected = activeVariant?.id === variant.id;
                              return (
                                <button
                                  key={variant.id}
                                  type="button"
                                  aria-pressed={isSelected}
                                  onClick={() => handleSelectVariant(product.id, variant.id)}
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                                      : 'bg-white/[0.04] text-[#CFC9BD] border border-[#D4AF37]/25 hover:border-[#E5B84B]/65 hover:text-[#FAF5E8]'
                                  }`}
                                >
                                  {variant.unit}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 sm:pl-4 sm:border-l border-[#D4AF37]/15 shrink-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-bold text-[#F4D57B] tabular-nums">
                            {formatInr(displayPrice)}
                          </span>
                          {displayOriginalPrice && displayOriginalPrice > displayPrice && (
                            <span className="text-xs text-[#8E8779] line-through tabular-nums">
                              {formatInr(displayOriginalPrice)}
                            </span>
                          )}
                          {appliedOffer && (
                            <span className="text-[11px] font-semibold text-[#4ADE80] tabular-nums">
                              {appliedOffer.discountPercent}% OFF
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isSoldOut}
                          onClick={(e) => handleAdd(product, activeVariant?.id, e)}
                          className={`rounded-full px-5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                            isSoldOut
                              ? 'bg-white/[0.05] text-[#8E8779] border border-[#D4AF37]/20 cursor-not-allowed'
                              : isAdded
                                ? 'bg-[#2E7D4A] text-white cursor-pointer'
                                : 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B] hover:brightness-110 shadow-md cursor-pointer'
                          }`}
                        >
                          {isSoldOut ? 'Sold Out' : isAdded ? 'Added' : 'Add to Cart'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="relative ml-auto flex h-full w-full max-w-xs flex-col bg-[#121217] p-6 shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
              <h3 className="font-serif-display text-lg font-semibold text-[#F4D57B]">
                Filter Megastore
              </h3>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label="Close filters"
                className="rounded-full bg-[#1A1A22] p-1.5 text-[#FAF5E8] hover:bg-[#252530] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 space-y-6">
              {/* Pet Type */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">Pet Type</h4>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'dog', label: 'Dog' },
                    { id: 'cat', label: 'Cat' },
                  ].map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setPetCategory(cat.id as any)}
                      className={`rounded-lg py-2 text-xs font-semibold ${
                        petCategory === cat.id
                          ? 'bg-[#E5B84B] text-[#09090B]'
                          : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Life Stage */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">Life Stage</h4>
                <div className="space-y-1">
                  {[
                    { id: 'all', label: 'All Stages' },
                    { id: 'puppy', label: 'Puppy (0-12m)' },
                    { id: 'adult dog', label: 'Adult Dog' },
                    { id: 'kitten', label: 'Kitten (0-12m)' },
                    { id: 'adult cat', label: 'Adult Cat' },
                  ].map((stage) => (
                    <button
                      key={stage.id}
                      type="button"
                      onClick={() => setLifeStage(stage.id as any)}
                      className={`w-full text-left rounded-lg px-3 py-2 text-xs ${
                        lifeStage === stage.id
                          ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                          : 'bg-[#1A1A22] text-[#C7C1B5]'
                      }`}
                    >
                      {stage.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Type */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">
                  Category Type
                </h4>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setSubCategory('all')}
                    className={`w-full text-left rounded-lg px-3 py-2 text-xs cursor-pointer ${
                      subCategory === 'all'
                        ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                        : 'bg-[#1A1A22] text-[#C7C1B5]'
                    }`}
                  >
                    All Products
                  </button>
                  {SUB_CATEGORIES.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSubCategory(sub)}
                      className={`w-full text-left rounded-lg px-3 py-2 text-xs truncate cursor-pointer ${
                        subCategory === sub
                          ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                          : 'bg-[#1A1A22] text-[#C7C1B5]'
                      }`}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>

              {/* Brands */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#FAF5E8]">Brands</h4>
                <div className="grid grid-cols-2 gap-2">
                  {availableBrands.map((brand) => {
                    const isChecked = selectedBrands.includes(brand);
                    return (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => handleBrandToggle(brand)}
                        className={`rounded-lg px-3 py-2 text-xs text-left truncate cursor-pointer ${
                          isChecked
                            ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                            : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20'
                        }`}
                      >
                        {brand}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 flex gap-3">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="flex-1 rounded-full border border-[#D4AF37]/40 py-2.5 text-xs font-semibold text-[#FAF5E8] cursor-pointer"
                >
                  Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="flex-1 rounded-full bg-[#E5B84B] py-2.5 text-xs font-semibold text-[#09090B] cursor-pointer"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Product Quick-View Modal */}
      {selectedProduct && (() => {
        const freshProduct =
          products.find((p) => p.id === selectedProduct.id) ?? selectedProduct;
        const modalActiveVariant = getActiveVariant(freshProduct);
        const variantModalResolved = resolveProductForVariant(
          freshProduct,
          modalActiveVariant?.id
        );
        const { product: modalResolved, appliedOffer: modalAppliedOffer } =
          applyActiveOfferToResolvedProduct(
            variantModalResolved,
            freshProduct.id,
            offers,
            nowMs
          );
        const modalMainImage = galleryOverrideUrl || modalResolved.image;
        const modalGalleryImages = Array.from(
          new Set([
            ...(freshProduct.images || [freshProduct.image]),
            ...((freshProduct.variants || [])
              .map((v) => v.image)
              .filter((img): img is string => Boolean(img))),
          ])
        );
        const isSoldOut = freshProduct.badge === 'Sold Out';

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={freshProduct.name}
          >
            <div
              className="fixed inset-0 bg-black/85 backdrop-blur-sm"
              onClick={closeQuickView}
            />
            <div className="relative z-10 w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-[#D4AF37]/40 bg-[#14141A] p-6 md:p-8 shadow-2xl">
              <button
                type="button"
                onClick={closeQuickView}
                aria-label="Close product details"
                className="absolute right-4 top-4 rounded-full bg-[#1E1E26] p-2 text-[#FAF5E8] hover:bg-[#2A2A36] cursor-pointer z-20"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                <div className="space-y-3">
                  <Product3DMockup
                    src={modalMainImage}
                    alt={`${freshProduct.brand} ${freshProduct.name} (${modalResolved.unit})`}
                    brand={freshProduct.brand}
                    unit={modalResolved.unit}
                    subCategory={freshProduct.subCategory}
                    fallbackLabel={freshProduct.brand}
                    soldOut={isSoldOut}
                    zoomScale={1.9}
                    variant="floating"
                    containerClassName="aspect-square w-full"
                    onOpenLightbox={() =>
                      openImageLightbox(freshProduct, modalMainImage, modalResolved.unit)
                    }
                  />

                  {modalGalleryImages.length > 1 && (
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {modalGalleryImages.map((imgUrl, idx) => {
                        const isActiveThumb = modalMainImage === imgUrl;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setGalleryOverrideUrl(imgUrl)}
                            aria-label={`View image ${idx + 1} of ${freshProduct.name}`}
                            className={`h-14 w-14 rounded-xl overflow-hidden border-2 transition-all bg-[#F7F4EC] cursor-pointer ${
                              isActiveThumb ? 'border-[#E5B84B] scale-105' : 'border-[#D4AF37]/30 opacity-75 hover:opacity-100'
                            }`}
                          >
                            <img src={imgUrl} alt="" className="h-full w-full object-contain p-1 mix-blend-multiply" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-semibold uppercase tracking-wider text-[#E5B84B]">
                        {freshProduct.brand}
                      </span>
                      <span className="text-[#787166]" aria-hidden="true">·</span>
                      <span className="text-[#A9A295] capitalize">{freshProduct.petCategory}</span>
                      {isSoldOut && (
                        <>
                          <span className="text-[#787166]" aria-hidden="true">·</span>
                          <span className="font-semibold uppercase text-rose-400">Sold Out</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-2 font-serif-display text-xl md:text-2xl font-semibold text-[#FAF5E8]">
                      {freshProduct.name}
                    </h2>
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-[#E5B84B] tabular-nums">
                      <Star className="h-4 w-4 fill-[#E5B84B]" aria-hidden="true" />
                      <span className="font-semibold">{freshProduct.rating}</span>
                      <span className="text-[#8E8779]">({freshProduct.reviewsCount} verified reviews)</span>
                    </div>
                  </div>

                  <p className="text-xs md:text-sm text-[#C7C1B5] leading-relaxed">
                    {freshProduct.description}
                  </p>

                  {freshProduct.variants && freshProduct.variants.length > 1 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E5B84B]">
                        Choose Weight / Package
                      </p>
                      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose weight pack">
                        {freshProduct.variants.map((variant) => {
                          const isSelected = modalActiveVariant?.id === variant.id;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => handleSelectVariant(freshProduct.id, variant.id)}
                              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                                  : 'bg-[#1A1A22] text-[#CFC9BD] border border-[#D4AF37]/30 hover:border-[#E5B84B] hover:text-[#FAF5E8]'
                              }`}
                            >
                              {variant.unit}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-3 text-xs text-[#A9A295]">
                    <span>Package Unit: <strong className="text-[#FAF5E8]">{modalResolved.unit}</strong></span>
                    <span>·</span>
                    <span className="capitalize">Stage: <strong className="text-[#FAF5E8]">{freshProduct.lifeStage}</strong></span>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#D4AF37]/25 pt-4">
                    <div>
                      <span className="text-xs text-[#8E8779]">Price</span>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-bold text-[#F4D57B] tabular-nums">
                          {formatInr(modalResolved.price)}
                        </span>
                        {modalResolved.originalPrice && modalResolved.originalPrice > modalResolved.price && (
                          <span className="text-xs text-[#8E8779] line-through tabular-nums">
                            {formatInr(modalResolved.originalPrice)}
                          </span>
                        )}
                        {modalAppliedOffer && (
                          <span className="text-xs font-semibold text-[#4ADE80] tabular-nums">
                            {modalAppliedOffer.discountPercent}% OFF
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isSoldOut}
                      onClick={() => {
                        onAddToCart(modalResolved);
                        setAddedId(modalResolved.id);
                        window.setTimeout(() => {
                          setAddedId((curr) => (curr === modalResolved.id ? null : curr));
                        }, 1100);
                        closeQuickView();
                      }}
                      className={`rounded-full px-6 py-2.5 text-xs font-semibold transition-all ${
                        isSoldOut
                          ? 'bg-[#1D1D24] text-[#8E8779] border border-[#D4AF37]/20 cursor-not-allowed'
                          : 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer'
                      }`}
                    >
                      {isSoldOut ? 'Sold Out' : 'Add to Cart'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <ProductImageLightbox
        isOpen={Boolean(lightboxState)}
        images={lightboxState?.images ?? []}
        initialIndex={lightboxState?.initialIndex ?? 0}
        title={lightboxState?.title ?? ''}
        subtitle={lightboxState?.subtitle}
        brand={lightboxState?.brand}
        unit={lightboxState?.unit}
        subCategory={lightboxState?.subCategory}
        onClose={() => setLightboxState(null)}
      />
    </main>
  );
};
