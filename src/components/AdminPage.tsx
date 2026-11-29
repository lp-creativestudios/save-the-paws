import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Edit,
  Lock,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { BRANDS, SUB_CATEGORIES, type LifeStage, type PetCategory, type ProductVariant, type StoreProduct, type SubCategory } from '../data/storeData';
import { CLINIC_SERVICES, type ClinicService, type ServiceId } from '../data/clinicData';
import { formatInr } from '../utils/cart';
import {
  getCountdownParts,
  getOfferPhase,
  toDatetimeLocalString,
  type DiscountOffer,
} from '../utils/offers';

interface AdminPageProps {
  products: StoreProduct[];
  onUpdateProducts: (products: StoreProduct[]) => void;
  services: ClinicService[];
  onUpdateServices: (services: ClinicService[]) => void;
  offers: DiscountOffer[];
  onUpdateOffers: (offers: DiscountOffer[]) => void;
  onBackHome: () => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  products,
  onUpdateProducts,
  services,
  onUpdateServices,
  offers,
  onUpdateOffers,
  onBackHome,
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('stp_admin_auth') === 'true';
    } catch {
      return false;
    }
  });

  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<'products' | 'services' | 'offers'>('products');
  const [searchQuery, setSearchQuery] = useState('');
  const [adminNowMs, setAdminNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (activeTab !== 'offers') return;
    setAdminNowMs(Date.now());
    const timer = window.setInterval(() => setAdminNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeTab]);

  // Product Editor Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [prodForm, setProdForm] = useState({
    name: '',
    brand: 'Drools' as string,
    petCategory: 'dog' as PetCategory,
    subCategory: 'Dry & Wet Food' as SubCategory,
    lifeStage: 'adult dog' as LifeStage,
    price: 999,
    originalPrice: 1199,
    unit: '3 kg Pack',
    description: '',
    image: '',
    images: [] as string[],
    variants: [] as ProductVariant[],
    featured: false,
    badge: '',
    rating: 4.8,
    reviewsCount: 150,
    seoMetaTitle: '',
    seoMetaDescription: '',
  });

  // Service Editor Modal State
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ClinicService | null>(null);
  const [servForm, setServForm] = useState({
    name: '',
    shortDescription: '',
    fullDescription: '',
    duration: '30 mins',
    suitability: 'Dogs & Cats',
    includedText: 'Full physical check\nDiet advice',
    image: '',
  });

  // Discount Offer Editor Modal State
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<DiscountOffer | null>(null);
  const [offerProductSearch, setOfferProductSearch] = useState('');
  const [offerForm, setOfferForm] = useState({
    name: '',
    description: '',
    discountPercent: 15,
    productIds: [] as string[],
    image: '',
    validFrom: toDatetimeLocalString(new Date()),
    validTo: toDatetimeLocalString(new Date(Date.now() + 7 * 86400000)),
    isActive: true,
  });

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (usernameInput.trim() === 'admin' && passwordInput === 'paws2026') {
      setIsAuthenticated(true);
      setLoginError('');
      try {
        window.sessionStorage.setItem('stp_admin_auth', 'true');
      } catch {
        // ignore
      }
    } else {
      setLoginError('Invalid username or password. Access restricted.');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    try {
      window.sessionStorage.removeItem('stp_admin_auth');
    } catch {
      // ignore
    }
  };

  // --- Product Management Handlers ---
  const handleOpenAddProduct = () => {
    const defaultImg = '/assets/products/dog-drools-focus-puppy.png';
    setEditingProduct(null);
    setProdForm({
      name: '',
      brand: 'Drools',
      petCategory: 'dog',
      subCategory: 'Dry & Wet Food',
      lifeStage: 'adult dog',
      price: 999,
      originalPrice: 1199,
      unit: '3 kg Pack',
      description: '',
      image: defaultImg,
      images: [defaultImg],
      variants: [
        {
          id: `pack-${Date.now()}-1`,
          unit: '3 kg Pack',
          price: 999,
          originalPrice: 1199,
          image: defaultImg,
        },
      ],
      featured: false,
      badge: '',
      rating: 4.8,
      reviewsCount: 150,
      seoMetaTitle: '',
      seoMetaDescription: '',
    });
    setProductModalOpen(true);
  };

  const handleOpenEditProduct = (product: StoreProduct) => {
    setEditingProduct(product);
    const baseImages = product.images && product.images.length > 0 ? [...product.images] : [product.image];
    const variantImgs = (product.variants || [])
      .map((v) => v.image)
      .filter((img): img is string => Boolean(img));
    const mergedImages = Array.from(new Set([...baseImages, ...variantImgs])).slice(0, 10);

    const existingVariants: ProductVariant[] =
      product.variants && product.variants.length > 0
        ? product.variants.map((v) => ({
            ...v,
            image: v.image || product.image,
          }))
        : [
            {
              id: `pack-${Date.now()}-1`,
              unit: product.unit,
              price: product.price,
              originalPrice: product.originalPrice,
              image: product.image,
            },
          ];

    setProdForm({
      name: product.name,
      brand: product.brand,
      petCategory: product.petCategory,
      subCategory: product.subCategory,
      lifeStage: product.lifeStage,
      price: existingVariants[0].price,
      originalPrice: existingVariants[0].originalPrice || existingVariants[0].price + 200,
      unit: existingVariants[0].unit,
      description: product.description,
      image: product.image,
      images: mergedImages,
      variants: existingVariants,
      featured: product.featured,
      badge: product.badge || '',
      rating: product.rating,
      reviewsCount: product.reviewsCount,
      seoMetaTitle: product.seoMetaTitle || '',
      seoMetaDescription: product.seoMetaDescription || '',
    });
    setProductModalOpen(true);
  };

  const handleImageFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const currentImages = prodForm.images || [];
    const remainingSlots = 10 - currentImages.length;
    if (remainingSlots <= 0) {
      return;
    }
    const filesToProcess = Array.from(files).slice(0, remainingSlots);

    filesToProcess.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (result) {
          setProdForm((prev) => {
            const updatedImages = [...(prev.images || []), result].slice(0, 10);
            return {
              ...prev,
              images: updatedImages,
              image: updatedImages[0] || prev.image,
            };
          });
        }
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleVariantImageUpload = (
    variantId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (!result) return;
      setProdForm((prev) => {
        const exists = prev.images.includes(result);
        const updatedImages = exists
          ? prev.images
          : prev.images.length < 10
            ? [...prev.images, result]
            : prev.images;
        const updatedVariants = prev.variants.map((v) =>
          v.id === variantId ? { ...v, image: result } : v
        );
        return {
          ...prev,
          images: updatedImages,
          image: updatedVariants[0]?.image || updatedImages[0] || prev.image,
          variants: updatedVariants,
        };
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddVariantRow = () => {
    setProdForm((prev) => {
      const nextIdx = prev.variants.length;
      const fallbackImg =
        prev.images[nextIdx] || prev.images[0] || prev.image;
      const lastPrice = prev.variants[nextIdx - 1]?.price || prev.price || 499;
      return {
        ...prev,
        variants: [
          ...prev.variants,
          {
            id: `pack-${Date.now()}-${nextIdx + 1}`,
            unit: '',
            price: lastPrice,
            originalPrice: Math.round(lastPrice * 1.15),
            image: fallbackImg,
          },
        ],
      };
    });
  };

  const handleUpdateVariantRow = (
    variantId: string,
    patch: Partial<ProductVariant>
  ) => {
    setProdForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) =>
        v.id === variantId ? { ...v, ...patch } : v
      ),
    }));
  };

  const handleRemoveVariantRow = (variantId: string) => {
    setProdForm((prev) => {
      if (prev.variants.length <= 1) return prev;
      return {
        ...prev,
        variants: prev.variants.filter((v) => v.id !== variantId),
      };
    });
  };

  const handleRemoveProductImage = (index: number) => {
    setProdForm((prev) => {
      const removedUrl = prev.images[index];
      const updatedImages = (prev.images || []).filter((_, idx) => idx !== index);
      const nextFallback = updatedImages[0] || prev.image;
      const updatedVariants = prev.variants.map((v) =>
        v.image === removedUrl ? { ...v, image: nextFallback } : v
      );
      return {
        ...prev,
        images: updatedImages,
        image: nextFallback,
        variants: updatedVariants,
      };
    });
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedVariants: ProductVariant[] = (prodForm.variants || [])
      .map((v, idx) => ({
        id: v.id || `pack-${Date.now()}-${idx + 1}`,
        unit: (v.unit ?? '').trim(),
        price: Math.max(1, Number(v.price) || 0),
        originalPrice:
          v.originalPrice && Number(v.originalPrice) > 0
            ? Number(v.originalPrice)
            : undefined,
        image: v.image || prodForm.images[0] || prodForm.image,
      }))
      .filter((v) => v.unit.length > 0);

    const activeVariants: ProductVariant[] =
      cleanedVariants.length > 0
        ? cleanedVariants
        : [
            {
              id: `pack-${Date.now()}-1`,
              unit: (prodForm.unit ?? '').trim() || 'Standard Pack',
              price: Math.max(1, Number(prodForm.price) || 1),
              originalPrice: prodForm.originalPrice || undefined,
              image: prodForm.images[0] || prodForm.image,
            },
          ];

    const variantImgs = activeVariants
      .map((v) => v.image)
      .filter((img): img is string => Boolean(img));
    const finalImages = Array.from(
      new Set([...(prodForm.images || []), ...variantImgs])
    ).slice(0, 10);

    const leadVariant = activeVariants[0];
    const primaryImage = leadVariant.image || finalImages[0] || prodForm.image;

    if (editingProduct) {
      const updated = products.map((p) =>
        p.id === editingProduct.id
          ? {
              ...p,
              name: prodForm.name,
              brand: prodForm.brand,
              petCategory: prodForm.petCategory,
              subCategory: prodForm.subCategory,
              lifeStage: prodForm.lifeStage,
              description: prodForm.description,
              featured: prodForm.featured,
              badge: prodForm.badge,
              rating: prodForm.rating,
              reviewsCount: prodForm.reviewsCount,
              unit: leadVariant.unit,
              price: leadVariant.price,
              originalPrice: leadVariant.originalPrice,
              image: primaryImage,
              images: finalImages,
              variants: activeVariants,
              seoMetaTitle: (prodForm.seoMetaTitle ?? '').trim() || undefined,
              seoMetaDescription: (prodForm.seoMetaDescription ?? '').trim() || undefined,
            }
          : p
      );
      onUpdateProducts(updated);
    } else {
      const newProd: StoreProduct = {
        id: `custom-prod-${Date.now()}`,
        name: prodForm.name,
        brand: prodForm.brand,
        petCategory: prodForm.petCategory,
        subCategory: prodForm.subCategory,
        lifeStage: prodForm.lifeStage,
        description: prodForm.description,
        featured: prodForm.featured,
        badge: prodForm.badge,
        rating: prodForm.rating,
        reviewsCount: prodForm.reviewsCount,
        unit: leadVariant.unit,
        price: leadVariant.price,
        originalPrice: leadVariant.originalPrice,
        image: primaryImage,
        images: finalImages,
        variants: activeVariants,
        seoMetaTitle: (prodForm.seoMetaTitle ?? '').trim() || undefined,
        seoMetaDescription: (prodForm.seoMetaDescription ?? '').trim() || undefined,
      };
      onUpdateProducts([newProd, ...products]);
    }
    setProductModalOpen(false);
  };

  const handleDeleteProduct = (id: string) => {
    if (window.confirm('Are you sure you want to delete this product?')) {
      onUpdateProducts(products.filter((p) => p.id !== id));
    }
  };

  const handleToggleSoldOut = (product: StoreProduct) => {
    const isSoldOut = product.badge === 'Sold Out';
    const updated = products.map((p) =>
      p.id === product.id
        ? {
            ...p,
            badge: isSoldOut ? '' : 'Sold Out',
          }
        : p
    );
    onUpdateProducts(updated);
  };

  // --- Service Management Handlers ---
  const handleOpenEditService = (service: ClinicService) => {
    setEditingService(service);
    setServForm({
      name: service.name,
      shortDescription: service.shortDescription,
      fullDescription: service.fullDescription,
      duration: service.duration,
      suitability: service.suitability,
      includedText: service.included.join('\n'),
      image: service.image,
    });
    setServiceModalOpen(true);
  };

  const handleSaveService = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingService) {
      const updated = services.map((s) =>
        s.id === editingService.id
          ? {
              ...s,
              name: servForm.name,
              shortDescription: servForm.shortDescription,
              fullDescription: servForm.fullDescription,
              duration: servForm.duration,
              suitability: servForm.suitability,
              included: servForm.includedText.split('\n').filter(Boolean),
              image: servForm.image,
            }
          : s
      );
      onUpdateServices(updated);
    }
    setServiceModalOpen(false);
  };

  const handleDeleteService = (id: ServiceId) => {
    if (window.confirm('Are you sure you want to delete this service?')) {
      onUpdateServices(services.filter((s) => s.id !== id));
    }
  };

  // --- Discount Offer Management Handlers ---
  const handleOpenAddOffer = () => {
    const now = Date.now();
    setEditingOffer(null);
    setOfferProductSearch('');
    setOfferForm({
      name: '',
      description: '',
      discountPercent: 15,
      productIds: products.slice(0, 2).map((p) => p.id),
      image: '/assets/aistudio/Grooming_73e02d94.png',
      validFrom: toDatetimeLocalString(new Date(now)),
      validTo: toDatetimeLocalString(new Date(now + 7 * 86400000)),
      isActive: true,
    });
    setOfferModalOpen(true);
  };

  const handleOpenEditOffer = (offer: DiscountOffer) => {
    const now = Date.now();
    setEditingOffer(offer);
    setOfferProductSearch('');
    setOfferForm({
      name: offer.name ?? '',
      description: offer.description ?? '',
      discountPercent: Number.isFinite(offer.discountPercent) ? offer.discountPercent : 15,
      productIds: Array.isArray(offer.productIds) ? [...offer.productIds] : [],
      image: offer.image ?? '',
      validFrom: offer.validFrom ?? toDatetimeLocalString(new Date(now)),
      validTo: offer.validTo ?? toDatetimeLocalString(new Date(now + 7 * 86400000)),
      isActive: offer.isActive ?? true,
    });
    setOfferModalOpen(true);
  };

  const handleOfferImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setOfferForm((prev) => ({ ...prev, image: result }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleToggleOfferProduct = (productId: string) => {
    setOfferForm((prev) => {
      const existing = Array.isArray(prev.productIds) ? prev.productIds : [];
      return {
        ...prev,
        productIds: existing.includes(productId)
          ? existing.filter((id) => id !== productId)
          : [...existing, productId],
      };
    });
  };

  const handleSaveOffer = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = (offerForm.name ?? '').trim();
    const safeDescription = (offerForm.description ?? '').trim();
    const safeProductIds = Array.isArray(offerForm.productIds) ? offerForm.productIds : [];
    const safeImage = offerForm.image ?? '';
    const clampedPct = Math.min(90, Math.max(1, Number(offerForm.discountPercent) || 1));

    if (editingOffer) {
      onUpdateOffers(
        offers.map((o) =>
          o.id === editingOffer.id
            ? {
                ...o,
                name: safeName || 'Special Offer',
                description: safeDescription,
                discountPercent: clampedPct,
                productIds: safeProductIds,
                image: safeImage,
                validFrom: offerForm.validFrom,
                validTo: offerForm.validTo,
                isActive: offerForm.isActive,
              }
            : o
        )
      );
    } else {
      const created: DiscountOffer = {
        id: `offer-${Date.now()}`,
        name: safeName || 'Special Offer',
        description: safeDescription,
        discountPercent: clampedPct,
        productIds: safeProductIds,
        image: safeImage,
        validFrom: offerForm.validFrom,
        validTo: offerForm.validTo,
        isActive: offerForm.isActive,
      };
      onUpdateOffers([created, ...offers]);
    }
    setOfferModalOpen(false);
  };

  const handleDeleteOffer = (offerId: string) => {
    onUpdateOffers(offers.filter((o) => o.id !== offerId));
  };

  const handleToggleOfferActive = (offerId: string) => {
    onUpdateOffers(
      offers.map((o) => (o.id === offerId ? { ...o, isActive: !o.isActive } : o))
    );
  };

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.brand.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.subCategory.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!isAuthenticated) {
    return (
      <main className="min-h-screen bg-[#070709] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#D4AF37]/40 bg-[#121217] p-8 shadow-2xl backdrop-blur-xl">
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F4D57B]">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-serif-display text-2xl font-semibold uppercase tracking-wider text-[#FAF5E8]">
              Restricted Admin Portal
            </h1>
            <p className="mt-1.5 text-xs text-[#A9A295]">
              Save The Paws Secure Management System. Authorized personnel only.
            </p>
          </div>

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#FAF5E8] mb-1.5">
                Admin Username
              </label>
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Enter username"
                required
                className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#FAF5E8] mb-1.5">
                Admin Password
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              />
            </div>

            {loginError && (
              <p className="text-xs font-medium text-red-400 bg-red-950/40 border border-red-500/30 rounded-lg p-2.5">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              className="w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] py-3 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer transition-all"
            >
              Sign In to Admin Portal
            </button>
          </form>

          <div className="mt-6 border-t border-[#D4AF37]/20 pt-4 text-center">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5B84B] hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Return to Public Website</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#09090B] text-[#FAF5E8]">
      {/* Admin Header */}
      <div className="border-b border-[#D4AF37]/30 bg-[#121217] px-4 md:px-8 py-5">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2E7D4A]/20 border border-[#2E7D4A]/40 text-[#4ADE80]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-serif-display text-xl font-semibold uppercase text-[#FAF5E8]">
                Save The Paws Admin Dashboard
              </h1>
              <p className="text-xs text-[#A9A295]">Manage megastore products, inventory, and clinic services</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="rounded-full border border-[#D4AF37]/40 bg-[#1A1A22] px-4 py-2 text-xs font-semibold text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
            >
              Back to Website
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full bg-red-950/60 border border-red-500/40 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/60 cursor-pointer"
            >
              Logout Admin
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="mx-auto max-w-7xl mt-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('products')}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'products'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            Manage Megastore Products ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('offers')}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'offers'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            Manage Discount Offers ({offers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('services')}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'services'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            Manage Clinic Services ({services.length})
          </button>
        </div>
      </div>

      {/* Main Admin Content */}
      <div className="mx-auto max-w-7xl px-4 md:px-8 py-8">
        {activeTab === 'products' ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E5B84B]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products by name or brand..."
                  className="w-full rounded-full border border-[#D4AF37]/40 bg-[#121217] py-2.5 pl-10 pr-4 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleOpenAddProduct}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add New Product</span>
              </button>
            </div>

            {/* Products Table */}
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden shadow-xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-[#FAF5E8]">
                  <thead className="bg-[#1A1A22] text-[#F4D57B] uppercase tracking-wider border-b border-[#D4AF37]/25">
                    <tr>
                      <th className="p-4">Product</th>
                      <th className="p-4">Brand</th>
                      <th className="p-4">Category</th>
                      <th className="p-4">Price</th>
                      <th className="p-4">Status / Badge</th>
                      <th className="p-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4AF37]/15">
                    {filteredProducts.map((p) => {
                      const isSoldOut = p.badge === 'Sold Out';
                      return (
                        <tr key={p.id} className="hover:bg-[#16161C] transition-colors">
                          <td className="p-4">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 rounded-lg border border-[#D4AF37]/25 bg-[#F7F4EC] overflow-hidden flex items-center justify-center shrink-0">
                                <img
                                  src={p.image}
                                  alt={p.name}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-contain p-1 mix-blend-multiply"
                                />
                              </div>
                              <div>
                                <p className="font-semibold text-[#FAF5E8]">{p.name}</p>
                                <p className="text-[11px] text-[#A9A295]">
                                  {p.variants && p.variants.length > 1
                                    ? `${p.variants.length} packs: ${p.variants.map((v) => v.unit).join(', ')}`
                                    : p.unit}
                                  {p.images && p.images.length > 1 ? ` · ${p.images.length} images` : ''}
                                  {(p.seoMetaTitle || p.seoMetaDescription) ? ' · Custom SEO' : ''}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="p-4 font-medium text-[#E5B84B]">{p.brand}</td>
                          <td className="p-4 capitalize">
                            {p.petCategory} · {p.subCategory}
                          </td>
                          <td className="p-4 font-semibold text-[#F4D57B] tabular-nums">{formatInr(p.price)}</td>
                          <td className="p-4">
                            <button
                              type="button"
                              onClick={() => handleToggleSoldOut(p)}
                              className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                                isSoldOut
                                  ? 'bg-red-950/80 text-red-300 border border-red-500/50'
                                  : 'bg-[#2E7D4A]/20 text-[#4ADE80] border border-[#2E7D4A]/40'
                              }`}
                            >
                              {isSoldOut ? 'Sold Out (Toggle In Stock)' : p.badge || 'In Stock'}
                            </button>
                          </td>
                          <td className="p-4 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => handleOpenEditProduct(p)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                            >
                              <Edit className="h-3.5 w-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-red-950/40 border border-red-500/30 px-3 py-1.5 text-xs text-red-300 hover:bg-red-900/60 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : activeTab === 'services' ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">Clinic &amp; Care Services</h2>
                <p className="text-xs text-[#A9A295]">Edit consultation, grooming, and surgery service offerings</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {services.map((s) => (
                <div
                  key={s.id}
                  className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-5 flex flex-col justify-between shadow-xl"
                >
                  <div>
                    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#0D0D12] mb-4">
                      <img
                        src={s.image}
                        alt={s.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="rounded bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-semibold text-[#F4D57B] border border-[#D4AF37]/30 uppercase">
                      {s.duration}
                    </span>
                    <h3 className="mt-2 font-serif-display text-lg font-semibold text-[#FAF5E8]">{s.name}</h3>
                    <p className="mt-1 text-xs text-[#C2BCB0] line-clamp-3">{s.shortDescription}</p>
                  </div>

                  <div className="mt-5 border-t border-[#D4AF37]/20 pt-4 flex items-center justify-between">
                    <span className="text-xs text-[#A9A295]">{s.suitability}</span>
                    <button
                      type="button"
                      onClick={() => handleOpenEditService(s)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/40 px-4 py-2 text-xs font-semibold text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                    >
                      <Edit className="h-3.5 w-3.5 text-[#E5B84B]" />
                      <span>Edit Details</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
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
                onClick={handleOpenAddOffer}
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
                  Create a promotional offer to show a live countdown popup on the homepage and discount selected store products.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {offers.map((offer) => {
                  const phase = getOfferPhase(offer, adminNowMs);
                  const targetMs =
                    phase === 'upcoming'
                      ? Date.parse(offer.validFrom)
                      : Date.parse(offer.validTo);
                  const parts = Number.isFinite(targetMs)
                    ? getCountdownParts(targetMs, adminNowMs)
                    : null;
                  const affectedProducts = products.filter((p) =>
                    offer.productIds.includes(p.id)
                  );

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
                              onClick={() => handleToggleOfferActive(offer.id)}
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
                              <span className="tabular-nums font-medium">{(offer.validFrom ?? '').replace('T', ' ')}</span>
                            </p>
                            <p>
                              <span className="text-[#8E8779]">Valid To:</span>{' '}
                              <span className="tabular-nums font-medium">{(offer.validTo ?? '').replace('T', ' ')}</span>
                            </p>
                            <p>
                              <span className="text-[#8E8779]">Specific Products ({affectedProducts.length}):</span>{' '}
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
                          onClick={() => handleOpenEditOffer(offer)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-3.5 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          <span>Edit Offer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOffer(offer.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-950/40 border border-red-500/30 px-3.5 py-1.5 text-xs text-red-300 hover:bg-red-900/60 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Product Editor Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/85 backdrop-blur-sm" onClick={() => setProductModalOpen(false)} />
          <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-[#14141A] p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
              <h3 className="font-serif-display text-lg font-semibold text-[#F4D57B]">
                {editingProduct ? 'Edit Store Product' : 'Add New Megastore Product'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-full bg-[#1E1E26] p-1.5 text-[#FAF5E8] hover:bg-[#2A2A36]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">Product Name</label>
                  <input
                    type="text"
                    required
                    value={prodForm.name}
                    onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">Brand Name</label>
                  <select
                    value={prodForm.brand}
                    onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  >
                    {BRANDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">Pet Type</label>
                  <select
                    value={prodForm.petCategory}
                    onChange={(e) => setProdForm({ ...prodForm, petCategory: e.target.value as PetCategory })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  >
                    <option value="dog">Dog</option>
                    <option value="cat">Cat</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">Subcategory</label>
                  <select
                    value={prodForm.subCategory}
                    onChange={(e) => setProdForm({ ...prodForm, subCategory: e.target.value as SubCategory })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  >
                    {SUB_CATEGORIES.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">Life Stage</label>
                  <select
                    value={prodForm.lifeStage}
                    onChange={(e) => setProdForm({ ...prodForm, lifeStage: e.target.value as LifeStage })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  >
                    <option value="all">All Stages</option>
                    <option value="puppy">Puppy</option>
                    <option value="adult dog">Adult Dog</option>
                    <option value="kitten">Kitten</option>
                    <option value="adult cat">Adult Cat</option>
                  </select>
                </div>
              </div>

              {/* Product Images Gallery Upload (Up to 10 images) */}
              <div className="space-y-2 rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8]">
                    Product Image Pool ({prodForm.images.length}/10 uploaded)
                  </label>
                  <span className="text-[10px] text-[#A9A295]">
                    Upload up to 10 photos, then assign them to weight packs below
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {prodForm.images.map((imgUrl, idx) => (
                    <div key={idx} className="relative h-18 w-18 rounded-xl bg-[#F7F4EC] border border-[#D4AF37]/30 overflow-hidden group">
                      <img src={imgUrl} alt={`Uploaded photo ${idx + 1}`} className="h-full w-full object-contain p-1 mix-blend-multiply" />
                      <button
                        type="button"
                        onClick={() => handleRemoveProductImage(idx)}
                        className="absolute inset-0 bg-black/70 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[11px] font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                      <span className="absolute bottom-0 left-0 bg-[#E5B84B] text-[#09090B] text-[9px] px-1.5 font-semibold">
                        #{idx + 1}
                      </span>
                    </div>
                  ))}

                  {prodForm.images.length < 10 && (
                    <label className="flex h-18 w-18 flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D4AF37]/40 bg-[#1A1A22] text-[#E5B84B] hover:border-[#E5B84B] cursor-pointer">
                      <Upload className="h-4 w-4 mb-1" />
                      <span className="text-[10px] font-medium">Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleImageFilesChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Custom Multiple Weight / Package Units + Pack Image Mapping */}
              <div className="space-y-3 rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase text-[#FAF5E8]">
                      Package Units &amp; Weight Packs ({prodForm.variants.length})
                    </h4>
                    <p className="text-[10.5px] text-[#A9A295]">
                      Add multiple weight options and select or upload a dedicated image for each pack.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVariantRow}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-[#1A1A22] px-3 py-1.5 text-[11px] font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Weight Pack</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {prodForm.variants.map((variant, idx) => (
                    <div
                      key={variant.id}
                      data-testid={`variant-row-${idx}`}
                      className="rounded-xl border border-[#D4AF37]/25 bg-[#17171E] p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E5B84B]">
                          Pack #{idx + 1} {idx === 0 ? '· Default' : ''}
                        </span>
                        {prodForm.variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveVariantRow(variant.id)}
                            aria-label={`Remove weight pack ${idx + 1}`}
                            className="inline-flex items-center gap-1 text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove Pack</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label
                            htmlFor={`variant-unit-${variant.id}`}
                            className="block text-[11px] font-medium text-[#CFC9BD] mb-1"
                          >
                            Weight / Package Unit *
                          </label>
                          <input
                            id={`variant-unit-${variant.id}`}
                            type="text"
                            required
                            value={variant.unit}
                            onChange={(e) =>
                              handleUpdateVariantRow(variant.id, { unit: e.target.value })
                            }
                            placeholder="e.g. 400 g Pack, 3 kg Bag"
                            className="w-full rounded-lg border border-[#D4AF37]/30 bg-[#121217] px-3 py-1.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`variant-price-${variant.id}`}
                            className="block text-[11px] font-medium text-[#CFC9BD] mb-1"
                          >
                            Price (₹) *
                          </label>
                          <input
                            id={`variant-price-${variant.id}`}
                            type="number"
                            required
                            min={1}
                            value={variant.price}
                            onChange={(e) =>
                              handleUpdateVariantRow(variant.id, {
                                price: Number(e.target.value),
                              })
                            }
                            className="w-full rounded-lg border border-[#D4AF37]/30 bg-[#121217] px-3 py-1.5 text-xs text-[#FAF5E8] tabular-nums focus:border-[#E5B84B] focus:outline-none"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`variant-mrp-${variant.id}`}
                            className="block text-[11px] font-medium text-[#CFC9BD] mb-1"
                          >
                            Original Price (₹)
                          </label>
                          <input
                            id={`variant-mrp-${variant.id}`}
                            type="number"
                            min={0}
                            value={variant.originalPrice ?? ''}
                            onChange={(e) =>
                              handleUpdateVariantRow(variant.id, {
                                originalPrice: e.target.value
                                  ? Number(e.target.value)
                                  : undefined,
                              })
                            }
                            className="w-full rounded-lg border border-[#D4AF37]/30 bg-[#121217] px-3 py-1.5 text-xs text-[#FAF5E8] tabular-nums focus:border-[#E5B84B] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Assign Uploaded Image to This Weight Pack */}
                      <div className="pt-1 border-t border-[#D4AF37]/15">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <span className="text-[11px] font-medium text-[#CFC9BD]">
                            Image for {variant.unit || `Pack #${idx + 1}`}:
                          </span>
                          {prodForm.images.length < 10 && (
                            <label className="inline-flex items-center gap-1 rounded-full border border-[#D4AF37]/35 bg-[#121217] px-2.5 py-1 text-[10.5px] font-semibold text-[#E5B84B] hover:border-[#E5B84B] cursor-pointer">
                              <Upload className="h-3 w-3" />
                              <span>Upload Photo for Pack</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleVariantImageUpload(variant.id, e)}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {prodForm.images.map((imgUrl, imgIdx) => {
                            const isAssigned = variant.image === imgUrl;
                            return (
                              <button
                                key={imgIdx}
                                type="button"
                                onClick={() =>
                                  handleUpdateVariantRow(variant.id, { image: imgUrl })
                                }
                                aria-label={`Assign image ${imgIdx + 1} to ${variant.unit || `Pack ${idx + 1}`}`}
                                aria-pressed={isAssigned}
                                className={`relative h-12 w-12 rounded-lg overflow-hidden bg-[#F7F4EC] border-2 transition-all cursor-pointer ${
                                  isAssigned
                                    ? 'border-[#E5B84B] ring-2 ring-[#E5B84B]/40 scale-105'
                                    : 'border-[#D4AF37]/25 opacity-70 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={imgUrl}
                                  alt=""
                                  className="h-full w-full object-contain p-0.5 mix-blend-multiply"
                                />
                                <span
                                  className={`absolute bottom-0 right-0 px-1 text-[8.5px] font-bold ${
                                    isAssigned
                                      ? 'bg-[#E5B84B] text-[#09090B]'
                                      : 'bg-black/70 text-white'
                                  }`}
                                >
                                  #{imgIdx + 1}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">Description</label>
                <textarea
                  rows={3}
                  required
                  value={prodForm.description}
                  onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                />
              </div>

              {/* Search Engine Optimization (SEO) Meta Fields */}
              <div className="space-y-3 rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase text-[#FAF5E8]">
                      Search Engine Optimization (SEO)
                    </h4>
                    <p className="text-[10.5px] text-[#A9A295]">
                      Applied to document title, meta tags, social cards, and Schema.org product data when viewed.
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="prod-seo-title" className="block text-[11px] font-medium text-[#CFC9BD]">
                      SEO Meta Title
                    </label>
                    <span
                      className={`text-[10px] tabular-nums ${
                        prodForm.seoMetaTitle.length > 60 ? 'text-amber-400' : 'text-[#A9A295]'
                      }`}
                    >
                      {prodForm.seoMetaTitle.length}/60 chars recommended
                    </span>
                  </div>
                  <input
                    id="prod-seo-title"
                    type="text"
                    value={prodForm.seoMetaTitle}
                    onChange={(e) => setProdForm({ ...prodForm, seoMetaTitle: e.target.value })}
                    placeholder={`${prodForm.brand || 'Brand'} ${prodForm.name || 'Product Name'} | Save The Paws`}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#17171E] px-3.5 py-2 text-xs text-[#FAF5E8] placeholder:text-[#6E685D] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="prod-seo-description" className="block text-[11px] font-medium text-[#CFC9BD]">
                      SEO Meta Description
                    </label>
                    <span
                      className={`text-[10px] tabular-nums ${
                        prodForm.seoMetaDescription.length > 160 ? 'text-amber-400' : 'text-[#A9A295]'
                      }`}
                    >
                      {prodForm.seoMetaDescription.length}/160 chars recommended
                    </span>
                  </div>
                  <textarea
                    id="prod-seo-description"
                    rows={2}
                    value={prodForm.seoMetaDescription}
                    onChange={(e) => setProdForm({ ...prodForm, seoMetaDescription: e.target.value })}
                    placeholder="Concise summary for search results and social previews (120–160 characters)..."
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#17171E] px-3.5 py-2 text-xs text-[#FAF5E8] placeholder:text-[#6E685D] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                {/* Live Search Snippet Preview */}
                <div className="rounded-xl border border-[#D4AF37]/20 bg-[#14141A] p-3 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider text-[#8E8779]">
                    Live Search Result Preview
                  </p>
                  <p className="text-sm font-medium text-[#93C5FD] truncate">
                    {(prodForm.seoMetaTitle ?? '').trim() ||
                      `${prodForm.brand || 'Save The Paws'} ${prodForm.name || 'Product Title'} | Save The Paws`}
                  </p>
                  <p className="text-[11px] text-[#4ADE80] truncate">
                    savethepaws.in/?product={editingProduct?.id || 'new-product'}
                  </p>
                  <p className="text-[11px] text-[#C7C1B5] line-clamp-2">
                    {(prodForm.seoMetaDescription ?? '').trim() ||
                      (prodForm.description ?? '').trim() ||
                      'Product description will appear here in search results.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">Badge / Status</label>
                  <input
                    type="text"
                    value={prodForm.badge}
                    onChange={(e) => setProdForm({ ...prodForm, badge: e.target.value })}
                    placeholder="e.g. Best Seller, Sold Out"
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  />
                </div>
                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 text-xs text-[#FAF5E8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodForm.featured}
                      onChange={(e) => setProdForm({ ...prodForm, featured: e.target.checked })}
                      className="h-4 w-4 rounded accent-[#E5B84B]"
                    />
                    <span>Featured on Storefront</span>
                  </label>
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-full border border-[#D4AF37]/40 px-5 py-2 text-xs font-semibold text-[#FAF5E8]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Product</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Discount Offer Editor Modal */}
      {offerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/85 backdrop-blur-sm"
            onClick={() => setOfferModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-[#14141A] p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
              <div className="flex items-center gap-2">
                <Tag className="h-5 w-5 text-[#E5B84B]" />
                <h3 className="font-serif-display text-lg font-semibold text-[#F4D57B]">
                  {editingOffer ? 'Edit Discount Offer' : 'Create New Discount Offer'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOfferModalOpen(false)}
                aria-label="Close offer editor"
                className="rounded-full bg-[#1E1E26] p-1.5 text-[#FAF5E8] hover:bg-[#2A2A36] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveOffer} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="offer-name" className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Offer Name *
                  </label>
                  <input
                    id="offer-name"
                    type="text"
                    required
                    value={offerForm.name}
                    onChange={(e) => setOfferForm({ ...offerForm, name: e.target.value })}
                    placeholder="e.g. Winter Pet Care Flash Sale"
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="offer-discount" className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Discount (% OFF) *
                  </label>
                  <input
                    id="offer-discount"
                    type="number"
                    required
                    min={1}
                    max={90}
                    value={offerForm.discountPercent}
                    onChange={(e) =>
                      setOfferForm({ ...offerForm, discountPercent: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] tabular-nums focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="offer-description" className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                  Offer Details / Description
                </label>
                <textarea
                  id="offer-description"
                  rows={2}
                  value={offerForm.description}
                  onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })}
                  placeholder="Describe the offer highlights shown inside the homepage popup..."
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                />
              </div>

              {/* Offer Image Upload / Remove */}
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-[#FAF5E8]">
                    Offer Popup Image
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/45 bg-[#1A1A22] px-3 py-1.5 text-[11px] font-semibold text-[#F4D57B] hover:border-[#E5B84B] cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{offerForm.image ? 'Replace Image' : 'Upload Image'}</span>
                      <input
                        id="offer-image-upload"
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
                        className="inline-flex items-center gap-1 rounded-full border border-red-500/35 bg-red-950/40 px-3 py-1.5 text-[11px] font-semibold text-red-300 hover:bg-red-900/50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove Image</span>
                      </button>
                    )}
                  </div>
                </div>

                {offerForm.image ? (
                  <div className="relative h-36 w-full overflow-hidden rounded-xl border border-[#D4AF37]/25 bg-[#09090B]">
                    <img
                      src={offerForm.image}
                      alt="Offer popup preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <p className="text-[11px] text-[#8E8779]">
                    No banner image attached (popup will display a clean text &amp; countdown card).
                  </p>
                )}
              </div>

              {/* Valid From & Valid To Schedule + Countdown Preview */}
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4 space-y-3">
                <h4 className="text-xs font-semibold uppercase text-[#FAF5E8]">
                  Validity Window &amp; Real-Time Countdown Schedule
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="offer-valid-from" className="block text-[11px] font-medium text-[#CFC9BD] mb-1">
                      Valid From *
                    </label>
                    <input
                      id="offer-valid-from"
                      type="datetime-local"
                      required
                      value={offerForm.validFrom}
                      onChange={(e) => setOfferForm({ ...offerForm, validFrom: e.target.value })}
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#17171E] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="offer-valid-to" className="block text-[11px] font-medium text-[#CFC9BD] mb-1">
                      Valid To *
                    </label>
                    <input
                      id="offer-valid-to"
                      type="datetime-local"
                      required
                      value={offerForm.validTo}
                      onChange={(e) => setOfferForm({ ...offerForm, validTo: e.target.value })}
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#17171E] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-[#A9A295]">
                  {(() => {
                    const previewPhase = getOfferPhase(
                      {
                        id: 'preview',
                        name: offerForm.name,
                        description: offerForm.description,
                        discountPercent: offerForm.discountPercent,
                        productIds: offerForm.productIds,
                        image: offerForm.image,
                        validFrom: offerForm.validFrom,
                        validTo: offerForm.validTo,
                        isActive: offerForm.isActive,
                      },
                      Date.now()
                    );
                    if (previewPhase === 'inactive') return 'Status right now: Paused (hidden on homepage).';
                    if (previewPhase === 'upcoming') return 'Status right now: Upcoming — Homepage popup will show live "Offer Starts In" countdown.';
                    if (previewPhase === 'expired') return 'Status right now: Expired — Valid To is in the past.';
                    return 'Status right now: Active — Homepage popup will show live "Offer Ends In" countdown & discount targeted products.';
                  })()}
                </p>
              </div>

              {/* Specific Products Picker */}
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase text-[#FAF5E8]">
                    Select Specific Products ({offerForm.productIds.length} selected)
                  </h4>
                  <button
                    type="button"
                    onClick={() => setOfferForm({ ...offerForm, productIds: [] })}
                    className="text-[11px] font-medium text-[#E5B84B] hover:underline cursor-pointer"
                  >
                    Clear Selection
                  </button>
                </div>

                <input
                  id="offer-product-search"
                  type="search"
                  value={offerProductSearch}
                  onChange={(e) => setOfferProductSearch(e.target.value)}
                  placeholder="Search products by name or brand to include..."
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#17171E] px-3.5 py-2 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
                />

                <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                  {products
                    .filter(
                      (p) =>
                        p.name.toLowerCase().includes(offerProductSearch.toLowerCase()) ||
                        p.brand.toLowerCase().includes(offerProductSearch.toLowerCase())
                    )
                    .map((p) => {
                      const checked = offerForm.productIds.includes(p.id);
                      const discounted = Math.max(
                        1,
                        Math.round(p.price * (1 - (offerForm.discountPercent || 0) / 100))
                      );
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#E5B84B]/60 bg-[#1B1B24]'
                              : 'border-[#D4AF37]/15 bg-[#16161C] hover:border-[#D4AF37]/40'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleOfferProduct(p.id)}
                              className="h-4 w-4 rounded accent-[#E5B84B] cursor-pointer shrink-0"
                            />
                            <div className="h-9 w-9 rounded-md border border-[#D4AF37]/25 bg-[#F7F4EC] overflow-hidden flex items-center justify-center shrink-0">
                              <img
                                src={p.image}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="h-full w-full object-contain p-0.5 mix-blend-multiply"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-[#FAF5E8] truncate">{p.name}</p>
                              <p className="text-[10.5px] text-[#A9A295] truncate">
                                {p.brand} · {p.unit}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0 tabular-nums">
                            <span className="font-semibold text-[#F4D57B]">
                              {formatInr(discounted)}
                            </span>
                            <span className="block text-[10px] text-[#8E8779] line-through">
                              {formatInr(p.price)}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#FAF5E8] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={offerForm.isActive}
                  onChange={(e) => setOfferForm({ ...offerForm, isActive: e.target.checked })}
                  className="h-4 w-4 rounded accent-[#E5B84B]"
                />
                <span>Offer Active (Display popup &amp; apply discounts during valid dates)</span>
              </label>

              <div className="pt-4 flex justify-end gap-3">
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
    </main>
  );
};
