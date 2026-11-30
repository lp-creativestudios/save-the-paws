import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Download,
  Edit,
  History,
  KeyRound,
  LayoutGrid,
  List,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Tag,
  Ticket,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ClinicService } from '../data/clinicData';
import type { CouponCode } from '../data/promotions';
import {
  BRANDS,
  SUB_CATEGORIES,
  type LifeStage,
  type PetCategory,
  type ProductVariant,
  type StoreProduct,
  type SubCategory,
} from '../data/storeData';
import { formatInr } from '../utils/cart';
import {
  getCountdownParts,
  getOfferPhase,
  toDatetimeLocalString,
  validateOfferDates,
  type DiscountOffer,
} from '../utils/offers';
import { isSafeImageUrl } from '../utils/storage';
import { optimizeUploadedImageDataUrl } from '../utils/productStorage';
import { Product3DMockup } from './Product3DMockup';
import {
  countActiveAdminProductFilters,
  createDefaultNewProductForm,
  DEFAULT_ADMIN_PRODUCT_FILTERS,
  filterAndSortAdminProducts,
  getAvailableAdminBrands,
  type AdminLifeStageFilter,
  type AdminProductFilterState,
  type AdminProductFormState,
  type AdminProductSort,
} from '../utils/adminProducts';
import {
  appendAdminLog,
  buildOfferChangeSummary,
  buildProductChangeSummary,
  buildServiceChangeSummary,
  createAdminLogEntry,
  exportAdminLogsToCsv,
  filterAdminLogs,
  formatAdminLogTimestamp,
  mergeAdminLogs,
  sanitizeStoredAdminLogs,
  type AdminActivityLog,
  type AdminLogCategory,
  type AdminLogSeverity,
} from '../utils/adminLogs';

const ADMIN_LOGS_STORAGE_KEY = 'save_the_paws_admin_logs_v1';

interface AdminPageProps {
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  products: StoreProduct[];
  onUpdateProducts: (products: StoreProduct[]) => void;
  services: ClinicService[];
  onUpdateServices: (services: ClinicService[]) => void;
  offers: DiscountOffer[];
  onUpdateOffers: (offers: DiscountOffer[]) => void;
  coupons: CouponCode[];
  onUpdateCoupons: (coupons: CouponCode[]) => void;
  onBackHome: () => void;
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

function readSafeImageFile(
  file: File,
  onSuccess: (dataUrl: string) => void,
  onError: (msg: string) => void
) {
  if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
    onError('Unsupported image format. Please upload PNG, JPG, WebP, GIF, or AVIF.');
    return;
  }
  const reader = new FileReader();
  reader.onload = (event) => {
    const result = typeof event.target?.result === 'string' ? event.target.result : '';
    if (result && isSafeImageUrl(result)) {
      void optimizeUploadedImageDataUrl(result).then((optimized) => {
        if (optimized && isSafeImageUrl(optimized)) {
          onSuccess(optimized);
        } else {
          onSuccess(result);
        }
      });
    } else {
      onError('Unable to read image safely. Please choose another image file.');
    }
  };
  reader.onerror = () => {
    onError('Failed to read the selected image file.');
  };
  reader.readAsDataURL(file);
}

export const AdminPage: React.FC<AdminPageProps> = ({
  adminToken,
  onAdminTokenChange,
  products,
  onUpdateProducts,
  services,
  onUpdateServices,
  offers,
  onUpdateOffers,
  coupons,
  onUpdateCoupons,
  onBackHome,
}) => {
  const [authStatus, setAuthStatus] = useState<'loading' | 'setup' | 'login' | 'authenticated'>(
    adminToken ? 'loading' : 'loading'
  );
  const [adminUsername, setAdminUsername] = useState('admin');
  const [usernameInput, setUsernameInput] = useState('admin');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [activeTab, setActiveTab] = useState<
    'products' | 'offers' | 'coupons' | 'services' | 'logs'
  >('products');
  const [productFilters, setProductFilters] = useState<AdminProductFilterState>(
    DEFAULT_ADMIN_PRODUCT_FILTERS
  );
  const [productViewMode, setProductViewMode] = useState<'table' | 'grid'>('table');
  const [adminNowMs, setAdminNowMs] = useState(() => Date.now());
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);

  // Admin Activity Logs State (persisted locally + synced with protected /api/admin/logs)
  const [activityLogs, setActivityLogs] = useState<AdminActivityLog[]>(() => {
    try {
      const saved = window.localStorage.getItem(ADMIN_LOGS_STORAGE_KEY);
      return saved ? sanitizeStoredAdminLogs(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });
  const [logSearchQuery, setLogSearchQuery] = useState('');
  const [logCategoryFilter, setLogCategoryFilter] = useState<AdminLogCategory | 'all'>('all');
  const [logSeverityFilter, setLogSeverityFilter] = useState<AdminLogSeverity | 'all'>('all');
  const [logsRefreshing, setLogsRefreshing] = useState(false);

  const persistLocalLogs = useCallback((nextLogs: AdminActivityLog[]) => {
    try {
      window.localStorage.setItem(ADMIN_LOGS_STORAGE_KEY, JSON.stringify(nextLogs));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const syncLogsFromServer = useCallback(
    async (token: string) => {
      setLogsRefreshing(true);
      try {
        const res = await fetch('/api/admin/logs', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { logs?: unknown };
        const serverLogs = sanitizeStoredAdminLogs(data.logs);
        setActivityLogs((prev) => {
          const merged = mergeAdminLogs(serverLogs, prev);
          persistLocalLogs(merged);
          return merged;
        });
      } catch {
        // Keep local logs when offline
      } finally {
        setLogsRefreshing(false);
      }
    },
    [persistLocalLogs]
  );

  const recordActivity = useCallback(
    (
      input: {
        category: AdminLogCategory;
        action: string;
        severity?: AdminLogSeverity;
        target: string;
        details: string;
      },
      actorOverride?: string,
      tokenOverride?: string | null
    ) => {
      const entry = createAdminLogEntry({
        actor: actorOverride || adminUsername || 'admin',
        category: input.category,
        action: input.action,
        severity: input.severity ?? 'info',
        target: input.target,
        details: input.details,
      });
      setActivityLogs((prev) => {
        const next = appendAdminLog(prev, entry);
        persistLocalLogs(next);
        return next;
      });

      const activeToken = tokenOverride !== undefined ? tokenOverride : adminToken;
      if (activeToken) {
        void fetch('/api/admin/logs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`,
          },
          body: JSON.stringify({
            id: entry.id,
            category: entry.category,
            action: entry.action,
            severity: entry.severity,
            target: entry.target,
            details: entry.details,
          }),
        }).catch(() => {
          // Local log entry already persisted
        });
      }
    },
    [adminUsername, adminToken, persistLocalLogs]
  );

  // Check server admin auth status & verify active in-memory Bearer token
  useEffect(() => {
    let cancelled = false;

    const checkAuth = async () => {
      try {
        if (adminToken) {
          const verifyRes = await fetch('/api/admin/verify', {
            headers: { Authorization: `Bearer ${adminToken}` },
          });
          if (!cancelled && verifyRes.ok) {
            const verifyData = (await verifyRes.json()) as {
              authenticated?: boolean;
              username?: string;
            };
            if (verifyData.authenticated) {
              setAdminUsername(verifyData.username || 'admin');
              setAuthStatus('authenticated');
              return;
            }
          }
          if (!cancelled) {
            onAdminTokenChange(null);
          }
        }

        const statusRes = await fetch('/api/admin/status');
        if (!cancelled && statusRes.ok) {
          const statusData = (await statusRes.json()) as { configured?: boolean };
          setAuthStatus(statusData.configured ? 'login' : 'setup');
          if (statusData.configured) {
            setUsernameInput('');
          } else {
            setUsernameInput('admin');
          }
          return;
        }
        if (!cancelled) {
          setAuthStatus('login');
          setLoginError('Unable to reach the admin authentication server.');
        }
      } catch {
        if (!cancelled) {
          setAuthStatus('login');
          setLoginError('Unable to reach the admin authentication server.');
        }
      }
    };

    void checkAuth();
    return () => {
      cancelled = true;
    };
  }, [adminToken, onAdminTokenChange]);

  useEffect(() => {
    if (authStatus === 'authenticated' && adminToken) {
      void syncLogsFromServer(adminToken);
    }
  }, [authStatus, adminToken, syncLogsFromServer]);

  useEffect(() => {
    if (activeTab !== 'offers') return;
    setAdminNowMs(Date.now());
    const timer = window.setInterval(() => setAdminNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeTab]);

  // Product Editor Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<StoreProduct | null>(null);
  const [productImageError, setProductImageError] = useState('');
  const [prodForm, setProdForm] = useState<AdminProductFormState>(() =>
    createDefaultNewProductForm()
  );

  // Service Editor Modal State
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ClinicService | null>(null);
  const [serviceImageError, setServiceImageError] = useState('');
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
  const [offerFormError, setOfferFormError] = useState('');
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

  // Cart Coupon Creation State
  const [couponCodeInput, setCouponCodeInput] = useState('');
  const [couponTypeInput, setCouponTypeInput] = useState<CouponCode['discountType']>('percent');
  const [couponValueInput, setCouponValueInput] = useState(10);
  const [couponMinSubtotalInput, setCouponMinSubtotalInput] = useState(500);
  const [couponFormError, setCouponFormError] = useState('');

  // Close active modal on Escape key
  useEffect(() => {
    if (!productModalOpen && !serviceModalOpen && !offerModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (productModalOpen) setProductModalOpen(false);
        else if (serviceModalOpen) setServiceModalOpen(false);
        else if (offerModalOpen) setOfferModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [productModalOpen, serviceModalOpen, offerModalOpen]);

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const username = usernameInput.trim();
    if (username.length < 3) {
      setLoginError('Username must be at least 3 characters.');
      return;
    }
    if (passwordInput.length < 8) {
      setLoginError('Password must be at least 8 characters long.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setLoginError('Passwords do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: passwordInput }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'Could not initialize admin credentials.');
        if (res.status === 409) {
          setAuthStatus('login');
        }
        return;
      }
      onAdminTokenChange(data.token);
      setAdminUsername(data.username || username);
      setPasswordInput('');
      setConfirmPasswordInput('');
      setAuthStatus('authenticated');
    } catch {
      setLoginError('Network error while setting up admin credentials.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = (await res.json()) as { token?: string; username?: string; error?: string };
      if (!res.ok || !data.token) {
        setLoginError(data.error || 'Invalid username or password. Access restricted.');
        return;
      }
      onAdminTokenChange(data.token);
      setAdminUsername(data.username || usernameInput.trim());
      setPasswordInput('');
      setAuthStatus('authenticated');
    } catch {
      setLoginError('Network error while signing in. Please try again.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    const actorBeforeLogout = adminUsername || 'admin';
    if (adminToken) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      } catch {
        // Best-effort revocation
      }
    }
    const localLogout = createAdminLogEntry({
      actor: actorBeforeLogout,
      category: 'auth',
      action: 'LOGOUT',
      severity: 'info',
      target: 'Admin Portal',
      details: `Signed out from the Admin Dashboard.`,
    });
    setActivityLogs((prev) => {
      const next = appendAdminLog(prev, localLogout);
      persistLocalLogs(next);
      return next;
    });
    onAdminTokenChange(null);
    setPasswordInput('');
    setConfirmPasswordInput('');
    setAuthStatus('login');
  };

  // --- Product Management Handlers ---
  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setProductImageError('');
    setProdForm(createDefaultNewProductForm());
    setProductModalOpen(true);
  };

  const handleOpenEditProduct = (product: StoreProduct) => {
    setEditingProduct(product);
    setProductImageError('');
    const baseImages =
      product.images && product.images.length > 0 ? [...product.images] : [product.image];
    const variantImgs = (product.variants || [])
      .map((v) => v.image)
      .filter((img): img is string => Boolean(img));
    const mergedImages = Array.from(new Set([...baseImages, ...variantImgs])).slice(0, 10);

    const existingVariants: ProductVariant[] =
      product.variants && product.variants.length > 0
        ? product.variants.map((v) => ({
            id: v.id,
            unit: v.unit,
            price: v.price,
            originalPrice: v.originalPrice,
          }))
        : [
            {
              id: `pack-${Date.now()}-1`,
              unit: product.unit,
              price: product.price,
              originalPrice: product.originalPrice,
            },
          ];

    setProdForm({
      name: product.name,
      brand: product.brand,
      petCategory: product.petCategory,
      subCategory: product.subCategory,
      lifeStage: product.lifeStage,
      price: existingVariants[0].price,
      originalPrice: existingVariants[0].originalPrice,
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
    setProductImageError('');
    const currentImages = prodForm.images || [];
    const remainingSlots = 10 - currentImages.length;
    if (remainingSlots <= 0) return;

    const filesToProcess = Array.from(files).slice(0, remainingSlots);
    filesToProcess.forEach((file) => {
      readSafeImageFile(
        file,
        (result) => {
          setProdForm((prev) => {
            const updatedImages = [...(prev.images || []), result].slice(0, 10);
            return {
              ...prev,
              images: updatedImages,
              image: updatedImages[0] || prev.image,
            };
          });
        },
        (err) => setProductImageError(err)
      );
    });
    e.target.value = '';
  };

  const handleAddVariantRow = () => {
    setProdForm((prev) => {
      const nextIdx = prev.variants.length;
      const lastPrice = prev.variants[nextIdx - 1]?.price || prev.price || 1;
      return {
        ...prev,
        variants: [
          ...prev.variants,
          {
            id: `pack-${Date.now()}-${nextIdx + 1}`,
            unit: '',
            price: lastPrice,
          },
        ],
      };
    });
  };

  const handleUpdateVariantRow = (variantId: string, patch: Partial<ProductVariant>) => {
    setProdForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => (v.id === variantId ? { ...v, ...patch } : v)),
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
      const updatedImages = (prev.images || []).filter((_, idx) => idx !== index);
      const defaultCategoryFallback =
        prev.petCategory === 'cat'
          ? '/assets/products/cat-whiskas-ocean-fish.png'
          : '/assets/products/dog-drools-focus-puppy.png';
      const nextFallback = updatedImages[0] || defaultCategoryFallback;
      return {
        ...prev,
        images: updatedImages,
        image: nextFallback,
      };
    });
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultCategoryFallback =
      prodForm.petCategory === 'cat'
        ? '/assets/products/cat-whiskas-ocean-fish.png'
        : '/assets/products/dog-drools-focus-puppy.png';

    const cleanedVariants: ProductVariant[] = (prodForm.variants || [])
      .map((v, idx) => ({
        id: v.id || `pack-${Date.now()}-${idx + 1}`,
        unit: (v.unit ?? '').trim(),
        price: Math.max(1, Number(v.price) || 0),
        originalPrice:
          v.originalPrice && Number(v.originalPrice) > 0 ? Number(v.originalPrice) : undefined,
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
            },
          ];

    const finalImages = Array.from(new Set(prodForm.images || [])).slice(0, 10);
    const primaryImage = finalImages[0] || prodForm.image || defaultCategoryFallback;
    const normalizedImages = finalImages.length > 0 ? finalImages : [primaryImage];

    const leadVariant = activeVariants[0];

    if (editingProduct) {
      const updatedProduct: StoreProduct = {
        ...editingProduct,
        name: prodForm.name.trim(),
        brand: prodForm.brand,
        petCategory: prodForm.petCategory,
        subCategory: prodForm.subCategory,
        lifeStage: prodForm.lifeStage,
        description: prodForm.description.trim(),
        featured: prodForm.featured,
        badge: prodForm.badge.trim(),
        rating: prodForm.rating,
        reviewsCount: prodForm.reviewsCount,
        unit: leadVariant.unit,
        price: leadVariant.price,
        originalPrice: leadVariant.originalPrice,
        image: primaryImage,
        images: normalizedImages,
        variants: activeVariants,
        seoMetaTitle: (prodForm.seoMetaTitle ?? '').trim() || undefined,
        seoMetaDescription: (prodForm.seoMetaDescription ?? '').trim() || undefined,
      };
      const updated = products.map((p) => (p.id === editingProduct.id ? updatedProduct : p));
      onUpdateProducts(updated);
      recordActivity({
        category: 'product',
        action: 'UPDATED',
        severity: 'info',
        target: updatedProduct.name,
        details: buildProductChangeSummary(editingProduct, updatedProduct),
      });
    } else {
      const newProd: StoreProduct = {
        id: `custom-prod-${Date.now()}`,
        name: prodForm.name.trim(),
        brand: prodForm.brand,
        petCategory: prodForm.petCategory,
        subCategory: prodForm.subCategory,
        lifeStage: prodForm.lifeStage,
        description: prodForm.description.trim(),
        featured: prodForm.featured,
        badge: prodForm.badge.trim(),
        rating: prodForm.rating,
        reviewsCount: prodForm.reviewsCount,
        unit: leadVariant.unit,
        price: leadVariant.price,
        originalPrice: leadVariant.originalPrice,
        image: primaryImage,
        images: normalizedImages,
        variants: activeVariants,
        seoMetaTitle: (prodForm.seoMetaTitle ?? '').trim() || undefined,
        seoMetaDescription: (prodForm.seoMetaDescription ?? '').trim() || undefined,
      };
      onUpdateProducts([newProd, ...products]);
      recordActivity({
        category: 'product',
        action: 'CREATED',
        severity: 'success',
        target: newProd.name,
        details: `Added ${newProd.brand} (${newProd.unit}) at ${formatInr(newProd.price)} with ${activeVariants.length} pack variant(s).`,
      });
    }
    setProductModalOpen(false);
  };

  const handleConfirmDeleteProduct = (id: string) => {
    const target = products.find((p) => p.id === id);
    onUpdateProducts(products.filter((p) => p.id !== id));
    setPendingDeleteKey(null);
    if (target) {
      recordActivity({
        category: 'product',
        action: 'DELETED',
        severity: 'danger',
        target: target.name,
        details: `Removed ${target.brand} (${target.unit}, ${formatInr(target.price)}) from Megastore catalog.`,
      });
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
    recordActivity({
      category: 'product',
      action: 'STOCK_TOGGLED',
      severity: 'warning',
      target: product.name,
      details: `Marked "${product.name}" as ${isSoldOut ? 'In Stock' : 'Sold Out'}.`,
    });
  };

  // --- Service Management Handlers ---
  const handleOpenEditService = (service: ClinicService) => {
    setEditingService(service);
    setServiceImageError('');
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

  const handleServiceImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setServiceImageError('');
    readSafeImageFile(
      file,
      (result) => setServForm((prev) => ({ ...prev, image: result })),
      (err) => setServiceImageError(err)
    );
    e.target.value = '';
  };

  const handleSaveService = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingService) {
      const cleanedIncluded = servForm.includedText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const updatedService: ClinicService = {
        ...editingService,
        name: servForm.name.trim() || editingService.name,
        shortDescription: servForm.shortDescription.trim() || editingService.shortDescription,
        fullDescription: servForm.fullDescription.trim() || editingService.fullDescription,
        duration: servForm.duration.trim() || editingService.duration,
        suitability: servForm.suitability.trim() || editingService.suitability,
        included: cleanedIncluded.length > 0 ? cleanedIncluded : editingService.included,
        image: isSafeImageUrl(servForm.image) ? servForm.image : editingService.image,
      };
      const updated = services.map((s) => (s.id === editingService.id ? updatedService : s));
      onUpdateServices(updated);
      recordActivity({
        category: 'service',
        action: 'UPDATED',
        severity: 'info',
        target: updatedService.name,
        details: buildServiceChangeSummary(editingService, updatedService),
      });
    }
    setServiceModalOpen(false);
  };

  // --- Discount Offer Management Handlers ---
  const handleOpenAddOffer = () => {
    const now = Date.now();
    setEditingOffer(null);
    setOfferProductSearch('');
    setOfferFormError('');
    setOfferForm({
      name: '',
      description: '',
      discountPercent: 15,
      productIds: products.slice(0, 2).map((p) => p.id),
      image: '/assets/aistudio/Grooming_73e02d94.webp',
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
    setOfferFormError('');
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
    setOfferFormError('');
    readSafeImageFile(
      file,
      (result) => setOfferForm((prev) => ({ ...prev, image: result })),
      (err) => setOfferFormError(err)
    );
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
    const dateError = validateOfferDates(offerForm.validFrom, offerForm.validTo);
    if (dateError) {
      setOfferFormError(dateError);
      return;
    }

    setOfferFormError('');
    const safeName = (offerForm.name ?? '').trim();
    const safeDescription = (offerForm.description ?? '').trim();
    const safeProductIds = Array.isArray(offerForm.productIds) ? offerForm.productIds : [];
    const safeImage = isSafeImageUrl(offerForm.image) ? offerForm.image : '';
    const clampedPct = Math.min(90, Math.max(1, Number(offerForm.discountPercent) || 1));

    if (editingOffer) {
      const updatedOffer: DiscountOffer = {
        ...editingOffer,
        name: safeName || 'Special Offer',
        description: safeDescription,
        discountPercent: clampedPct,
        productIds: safeProductIds,
        image: safeImage,
        validFrom: offerForm.validFrom,
        validTo: offerForm.validTo,
        isActive: offerForm.isActive,
      };
      onUpdateOffers(offers.map((o) => (o.id === editingOffer.id ? updatedOffer : o)));
      recordActivity({
        category: 'offer',
        action: 'UPDATED',
        severity: 'info',
        target: updatedOffer.name,
        details: buildOfferChangeSummary(editingOffer, updatedOffer),
      });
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
      recordActivity({
        category: 'offer',
        action: 'CREATED',
        severity: 'success',
        target: created.name,
        details: `Created ${created.discountPercent}% off campaign across ${created.productIds.length} product(s) (${created.validFrom.replace('T', ' ')} → ${created.validTo.replace('T', ' ')}).`,
      });
    }
    setOfferModalOpen(false);
  };

  const handleConfirmDeleteOffer = (offerId: string) => {
    const target = offers.find((o) => o.id === offerId);
    onUpdateOffers(offers.filter((o) => o.id !== offerId));
    setPendingDeleteKey(null);
    if (target) {
      recordActivity({
        category: 'offer',
        action: 'DELETED',
        severity: 'danger',
        target: target.name,
        details: `Deleted discount offer "${target.name}" (${target.discountPercent}% off).`,
      });
    }
  };

  const handleToggleOfferActive = (offerId: string) => {
    const target = offers.find((o) => o.id === offerId);
    onUpdateOffers(
      offers.map((o) => (o.id === offerId ? { ...o, isActive: !o.isActive } : o))
    );
    if (target) {
      recordActivity({
        category: 'offer',
        action: 'STATUS_TOGGLED',
        severity: 'warning',
        target: target.name,
        details: `Changed offer "${target.name}" from ${target.isActive ? 'Active → Paused' : 'Paused → Active'}.`,
      });
    }
  };

  // --- Cart Coupon Management Handlers ---
  const handleAddCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedCode = couponCodeInput.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (normalizedCode.length < 3) {
      setCouponFormError('Coupon code must be at least 3 alphanumeric characters.');
      return;
    }
    if (coupons.some((c) => c.code.toUpperCase() === normalizedCode)) {
      setCouponFormError(`Coupon code "${normalizedCode}" already exists.`);
      return;
    }

    const value =
      couponTypeInput === 'free-delivery'
        ? 0
        : couponTypeInput === 'percent'
          ? Math.min(90, Math.max(1, Math.round(couponValueInput)))
          : Math.max(1, Math.round(couponValueInput));

    const minSubtotal = Math.max(0, Math.round(couponMinSubtotalInput) || 0);

    const nextCoupon: CouponCode = {
      id: `coupon-${Date.now()}`,
      code: normalizedCode,
      discountType: couponTypeInput,
      value,
      minSubtotal,
      active: true,
    };

    onUpdateCoupons([nextCoupon, ...coupons]);
    const ruleSummary =
      nextCoupon.discountType === 'percent'
        ? `${nextCoupon.value}% off`
        : nextCoupon.discountType === 'flat'
          ? `${formatInr(nextCoupon.value)} flat off`
          : 'Free delivery';
    recordActivity({
      category: 'coupon',
      action: 'CREATED',
      severity: 'success',
      target: nextCoupon.code,
      details: `Created coupon ${nextCoupon.code} (${ruleSummary}, min subtotal ${formatInr(nextCoupon.minSubtotal)}).`,
    });
    setCouponCodeInput('');
    setCouponValueInput(10);
    setCouponMinSubtotalInput(500);
    setCouponFormError('');
  };

  const handleToggleCouponActive = (id: string) => {
    const target = coupons.find((c) => c.id === id);
    onUpdateCoupons(coupons.map((c) => (c.id === id ? { ...c, active: !c.active } : c)));
    if (target) {
      recordActivity({
        category: 'coupon',
        action: 'STATUS_TOGGLED',
        severity: 'warning',
        target: target.code,
        details: `Changed coupon ${target.code} from ${target.active ? 'Active → Paused' : 'Paused → Active'}.`,
      });
    }
  };

  const handleConfirmDeleteCoupon = (id: string) => {
    const target = coupons.find((c) => c.id === id);
    onUpdateCoupons(coupons.filter((c) => c.id !== id));
    setPendingDeleteKey(null);
    if (target) {
      recordActivity({
        category: 'coupon',
        action: 'DELETED',
        severity: 'danger',
        target: target.code,
        details: `Deleted cart coupon code ${target.code}.`,
      });
    }
  };

  // --- Activity Logs Export & Clear Handlers ---
  const filteredActivityLogs = useMemo(
    () =>
      filterAdminLogs(activityLogs, {
        category: logCategoryFilter,
        severity: logSeverityFilter,
        query: logSearchQuery,
      }),
    [activityLogs, logCategoryFilter, logSeverityFilter, logSearchQuery]
  );

  const handleExportLogsCsv = () => {
    const csv = exportAdminLogsToCsv(filteredActivityLogs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `save-the-paws-admin-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    recordActivity({
      category: 'system',
      action: 'EXPORTED',
      severity: 'info',
      target: 'Activity Logs',
      details: `Exported ${filteredActivityLogs.length} activity log entries to CSV.`,
    });
  };

  const handleConfirmClearLogs = async () => {
    const clearedCount = activityLogs.length;
    setPendingDeleteKey(null);
    if (adminToken) {
      try {
        const res = await fetch('/api/admin/logs', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (res.ok) {
          const data = (await res.json()) as { logs?: unknown };
          const serverReset = sanitizeStoredAdminLogs(data.logs);
          setActivityLogs(serverReset);
          persistLocalLogs(serverReset);
          return;
        }
      } catch {
        // Fallback to local clear below
      }
    }
    const marker = createAdminLogEntry({
      actor: adminUsername || 'admin',
      category: 'system',
      action: 'LOGS_CLEARED',
      severity: 'warning',
      target: 'Activity Logs',
      details: `Cleared ${clearedCount} previous admin activity log entries.`,
    });
    setActivityLogs([marker]);
    persistLocalLogs([marker]);
  };

  const availableAdminBrands = useMemo(
    () => getAvailableAdminBrands(products),
    [products]
  );

  const filteredProducts = useMemo(
    () => filterAndSortAdminProducts(products, productFilters),
    [products, productFilters]
  );

  const activeAdminProductFilterCount = useMemo(
    () => countActiveAdminProductFilters(productFilters),
    [productFilters]
  );

  if (authStatus === 'loading') {
    return (
      <main className="min-h-screen bg-[#070709] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#D4AF37]/40 bg-[#121217] p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F4D57B]">
            <Lock className="h-5 w-5" />
          </div>
          <p className="mt-4 text-sm font-medium text-[#FAF5E8]">
            Verifying admin access…
          </p>
        </div>
      </main>
    );
  }

  if (authStatus === 'setup') {
    return (
      <main className="min-h-screen bg-[#070709] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#D4AF37]/40 bg-[#121217] p-8 shadow-2xl backdrop-blur-xl">
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F4D57B]">
              <KeyRound className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-serif-display text-2xl font-semibold uppercase tracking-wider text-[#FAF5E8]">
              First-Time Admin Setup
            </h1>
            <p className="mt-1.5 text-xs text-[#A9A295]">
              Create your private administrator credentials to unlock the Save The Paws portal.
            </p>
          </div>

          <form onSubmit={handleSetupAdmin} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="admin-setup-username"
                className="block text-xs font-semibold uppercase tracking-wider text-[#FAF5E8] mb-1.5"
              >
                Admin Username
              </label>
              <input
                id="admin-setup-username"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Choose username (e.g. admin)"
                required
                minLength={3}
                autoComplete="username"
                className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-setup-password"
                className="block text-xs font-semibold uppercase tracking-wider text-[#FAF5E8] mb-1.5"
              >
                New Admin Password (min. 8 chars)
              </label>
              <input
                id="admin-setup-password"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter a strong password"
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-setup-confirm"
                className="block text-xs font-semibold uppercase tracking-wider text-[#FAF5E8] mb-1.5"
              >
                Confirm Password
              </label>
              <input
                id="admin-setup-confirm"
                type="password"
                value={confirmPasswordInput}
                onChange={(e) => setConfirmPasswordInput(e.target.value)}
                placeholder="Re-enter password"
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              />
            </div>

            {loginError && (
              <p
                role="alert"
                className="text-xs font-medium text-red-400 bg-red-950/40 border border-red-500/30 rounded-lg p-2.5"
              >
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] py-3 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer transition-all disabled:opacity-60"
            >
              {authSubmitting ? 'Saving Credentials…' : 'Set Password & Enter Portal'}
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

  if (authStatus !== 'authenticated') {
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
              <label
                htmlFor="admin-login-username"
                className="block text-xs font-semibold uppercase tracking-wider text-[#FAF5E8] mb-1.5"
              >
                Admin Username
              </label>
              <input
                id="admin-login-username"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Enter username"
                required
                autoComplete="username"
                className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-login-password"
                className="block text-xs font-semibold uppercase tracking-wider text-[#FAF5E8] mb-1.5"
              >
                Admin Password
              </label>
              <input
                id="admin-login-password"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter password"
                required
                autoComplete="current-password"
                className="w-full rounded-xl border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2.5 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
              />
            </div>

            {loginError && (
              <p
                role="alert"
                className="text-xs font-medium text-red-400 bg-red-950/40 border border-red-500/30 rounded-lg p-2.5"
              >
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] py-3 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer transition-all disabled:opacity-60"
            >
              {authSubmitting ? 'Signing In…' : 'Sign In to Admin Portal'}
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
              <p className="text-xs text-[#A9A295]">
                Signed in as <strong className="text-[#F4D57B]">{adminUsername}</strong> · Manage products, offers, coupons, and clinic services
              </p>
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
            onClick={() => {
              setActiveTab('products');
              setPendingDeleteKey(null);
            }}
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
            onClick={() => {
              setActiveTab('offers');
              setPendingDeleteKey(null);
            }}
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
            onClick={() => {
              setActiveTab('coupons');
              setPendingDeleteKey(null);
            }}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'coupons'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            Manage Cart Coupons ({coupons.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('services');
              setPendingDeleteKey(null);
            }}
            className={`rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'services'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            Manage Clinic Services ({services.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('logs');
              setPendingDeleteKey(null);
              if (adminToken) {
                void syncLogsFromServer(adminToken);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'logs'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Activity Logs ({activityLogs.length})</span>
          </button>
        </div>
      </div>

      {/* Main Admin Content */}
      <div className="mx-auto max-w-7xl px-4 md:px-8 py-8">
        {activeTab === 'products' ? (
          <div className="space-y-5">
            {/* Top Search, View Toggle & Add Product Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 sm:max-w-md">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E5B84B]" />
                <input
                  type="search"
                  value={productFilters.searchQuery}
                  onChange={(e) =>
                    setProductFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                  }
                  placeholder="Search products by name, brand, stage, or unit..."
                  aria-label="Search admin products"
                  className="w-full rounded-full border border-[#D4AF37]/40 bg-[#121217] py-2.5 pl-10 pr-4 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2.5 flex-wrap">
                <div
                  className="inline-flex items-center rounded-full border border-[#D4AF37]/35 bg-[#121217] p-0.5"
                  role="group"
                  aria-label="Product view layout"
                >
                  <button
                    type="button"
                    onClick={() => setProductViewMode('table')}
                    aria-pressed={productViewMode === 'table'}
                    aria-label="Table view"
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      productViewMode === 'table'
                        ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                        : 'text-[#CFC9BD] hover:text-[#FAF5E8]'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>Table</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductViewMode('grid')}
                    aria-pressed={productViewMode === 'grid'}
                    aria-label="Grid view"
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      productViewMode === 'grid'
                        ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                        : 'text-[#CFC9BD] hover:text-[#FAF5E8]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>Grid</span>
                  </button>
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
            </div>

            {/* Filter & Sort Controls Bar */}
            <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div>
                  <label
                    htmlFor="admin-filter-brand"
                    className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#A9A295] mb-1"
                  >
                    Brand
                  </label>
                  <select
                    id="admin-filter-brand"
                    value={productFilters.brand}
                    onChange={(e) =>
                      setProductFilters((prev) => ({ ...prev, brand: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="all">All Brands</option>
                    {availableAdminBrands.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-filter-category"
                    className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#A9A295] mb-1"
                  >
                    Dry / Wet / Type
                  </label>
                  <select
                    id="admin-filter-category"
                    value={productFilters.subCategory}
                    onChange={(e) =>
                      setProductFilters((prev) => ({
                        ...prev,
                        subCategory: e.target.value as SubCategory | 'all',
                      }))
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {SUB_CATEGORIES.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-filter-pet"
                    className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#A9A295] mb-1"
                  >
                    Dog / Cat
                  </label>
                  <select
                    id="admin-filter-pet"
                    value={productFilters.petCategory}
                    onChange={(e) =>
                      setProductFilters((prev) => ({
                        ...prev,
                        petCategory: e.target.value as PetCategory | 'all',
                      }))
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="all">All Pets</option>
                    <option value="dog">Dog</option>
                    <option value="cat">Cat</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-filter-stage"
                    className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#A9A295] mb-1"
                  >
                    Life Stage
                  </label>
                  <select
                    id="admin-filter-stage"
                    value={productFilters.lifeStage}
                    onChange={(e) =>
                      setProductFilters((prev) => ({
                        ...prev,
                        lifeStage: e.target.value as AdminLifeStageFilter,
                      }))
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="any">All Stages</option>
                    <option value="puppy">Puppy</option>
                    <option value="adult dog">Adult Dog</option>
                    <option value="kitten">Kitten</option>
                    <option value="adult cat">Adult Cat</option>
                    <option value="all">Universal (All)</option>
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label
                    htmlFor="admin-sort-products"
                    className="block text-[10.5px] font-semibold uppercase tracking-wider text-[#A9A295] mb-1"
                  >
                    Sort By
                  </label>
                  <select
                    id="admin-sort-products"
                    value={productFilters.sortBy}
                    onChange={(e) =>
                      setProductFilters((prev) => ({
                        ...prev,
                        sortBy: e.target.value as AdminProductSort,
                      }))
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="default">Default Order</option>
                    <option value="name-asc">Name (A–Z)</option>
                    <option value="name-desc">Name (Z–A)</option>
                    <option value="brand-asc">Brand (A–Z)</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="rating-desc">Highest Rated</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#D4AF37]/15">
                <p className="text-xs text-[#A9A295]" data-testid="admin-products-count">
                  Showing <strong className="text-[#FAF5E8]">{filteredProducts.length}</strong> of{' '}
                  <strong className="text-[#FAF5E8]">{products.length}</strong> products
                </p>

                {activeAdminProductFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setProductFilters(DEFAULT_ADMIN_PRODUCT_FILTERS)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] px-3 py-1 text-[11px] font-medium text-[#F4D57B] hover:border-[#E5B84B] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Filters ({activeAdminProductFilterCount})</span>
                  </button>
                )}
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-10 text-center">
                <p className="font-serif-display text-lg font-semibold text-[#FAF5E8]">
                  No products match these filters
                </p>
                <p className="mt-1 text-xs text-[#A9A295]">
                  Adjust brand, pet type, dry/wet category, or life stage filters to view matching items.
                </p>
                <button
                  type="button"
                  onClick={() => setProductFilters(DEFAULT_ADMIN_PRODUCT_FILTERS)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-5 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Filters</span>
                </button>
              </div>
            ) : productViewMode === 'table' ? (
              /* Products Table */
              <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden shadow-xl">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-[#FAF5E8]">
                    <thead className="bg-[#1A1A22] text-[#F4D57B] uppercase tracking-wider border-b border-[#D4AF37]/25">
                      <tr>
                        <th className="p-4">Product</th>
                        <th className="p-4">Brand</th>
                        <th className="p-4">Category &amp; Stage</th>
                        <th className="p-4">Price</th>
                        <th className="p-4">Status / Badge</th>
                        <th className="p-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D4AF37]/15">
                      {filteredProducts.map((p) => {
                        const isSoldOut = p.badge === 'Sold Out';
                        const deleteKey = `prod:${p.id}`;
                        const confirmingDelete = pendingDeleteKey === deleteKey;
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
                                    {p.seoMetaTitle || p.seoMetaDescription ? ' · Custom SEO' : ''}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="p-4 font-medium text-[#E5B84B]">{p.brand}</td>
                            <td className="p-4 capitalize">
                              <p className="text-[#FAF5E8]">
                                {p.petCategory} · {p.subCategory}
                              </p>
                              <p className="text-[11px] text-[#A9A295]">{p.lifeStage}</p>
                            </td>
                            <td className="p-4 font-semibold text-[#F4D57B] tabular-nums">
                              {formatInr(p.price)}
                            </td>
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
                            <td className="p-4 text-right whitespace-nowrap space-x-2">
                              <button
                                type="button"
                                onClick={() => handleOpenEditProduct(p)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-3 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                              >
                                <Edit className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                              {confirmingDelete ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmDeleteProduct(p.id)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                                  >
                                    Confirm Delete
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteKey(null)}
                                    className="inline-flex items-center rounded-lg border border-[#D4AF37]/30 bg-[#1A1A22] px-2.5 py-1.5 text-xs text-[#CFC9BD] hover:text-white cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteKey(deleteKey)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-red-950/40 border border-red-500/30 px-3 py-1.5 text-xs text-red-300 hover:bg-red-900/60 cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Delete</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              /* Products Grid View */
              <div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                data-testid="admin-products-grid"
              >
                {filteredProducts.map((p) => {
                  const isSoldOut = p.badge === 'Sold Out';
                  const deleteKey = `prod:${p.id}`;
                  const confirmingDelete = pendingDeleteKey === deleteKey;
                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <div className="h-16 w-16 rounded-xl border border-[#D4AF37]/25 bg-[#F7F4EC] overflow-hidden flex items-center justify-center shrink-0">
                          <img
                            src={p.image}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-contain p-1.5 mix-blend-multiply"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E5B84B]">
                            {p.brand}
                          </p>
                          <p className="font-semibold text-sm text-[#FAF5E8] line-clamp-2">
                            {p.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#A9A295] capitalize">
                            {p.petCategory} · {p.subCategory} · {p.lifeStage}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#8E8779]">
                            {p.variants && p.variants.length > 1
                              ? `${p.variants.length} packs: ${p.variants.map((v) => v.unit).join(', ')}`
                              : p.unit}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-[#D4AF37]/15 pt-3">
                        <div>
                          <span className="text-base font-bold text-[#F4D57B] tabular-nums">
                            {formatInr(p.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleSoldOut(p)}
                            className={`ml-2 rounded-full px-2.5 py-0.5 text-[10px] font-semibold cursor-pointer ${
                              isSoldOut
                                ? 'bg-red-950/80 text-red-300 border border-red-500/50'
                                : 'bg-[#2E7D4A]/20 text-[#4ADE80] border border-[#2E7D4A]/40'
                            }`}
                          >
                            {isSoldOut ? 'Sold Out' : p.badge || 'In Stock'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenEditProduct(p)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-2.5 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                          >
                            <Edit className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          {confirmingDelete ? (
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteProduct(p.id)}
                              className="inline-flex items-center rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                            >
                              Confirm
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteKey(deleteKey)}
                              aria-label={`Delete ${p.name}`}
                              className="inline-flex items-center rounded-lg bg-red-950/40 border border-red-500/30 p-1.5 text-red-300 hover:bg-red-900/60 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : activeTab === 'services' ? (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
                  Clinic &amp; Care Services
                </h2>
                <p className="text-xs text-[#A9A295]">
                  Edit consultation, grooming, vaccination, and surgery service details synced across the website and booking dialog.
                </p>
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
                    <h3 className="mt-2 font-serif-display text-lg font-semibold text-[#FAF5E8]">
                      {s.name}
                    </h3>
                    <p className="mt-1 text-xs text-[#C2BCB0] line-clamp-3">
                      {s.shortDescription}
                    </p>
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
        ) : activeTab === 'coupons' ? (
          <div className="space-y-6">
            <div>
              <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
                Store Cart Promo Coupons
              </h2>
              <p className="text-xs text-[#A9A295]">
                Create, pause, or delete discount codes applied by customers inside the shopping cart.
              </p>
            </div>

            <form
              onSubmit={handleAddCoupon}
              className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-5 shadow-xl space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <div>
                  <label
                    htmlFor="coupon-code"
                    className="block text-[11px] font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    Coupon Code *
                  </label>
                  <input
                    id="coupon-code"
                    type="text"
                    required
                    value={couponCodeInput}
                    onChange={(e) => {
                      setCouponCodeInput(e.target.value.toUpperCase());
                      setCouponFormError('');
                    }}
                    placeholder="e.g. PAWS20"
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs font-mono text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coupon-type"
                    className="block text-[11px] font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    Discount Type
                  </label>
                  <select
                    id="coupon-type"
                    value={couponTypeInput}
                    onChange={(e) =>
                      setCouponTypeInput(e.target.value as CouponCode['discountType'])
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  >
                    <option value="percent">Percentage (% Off)</option>
                    <option value="flat">Flat Amount (₹ Off)</option>
                    <option value="free-delivery">Free Delivery</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="coupon-value"
                    className="block text-[11px] font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    {couponTypeInput === 'percent'
                      ? 'Discount (%)'
                      : couponTypeInput === 'flat'
                        ? 'Discount (₹)'
                        : 'Value'}
                  </label>
                  <input
                    id="coupon-value"
                    type="number"
                    min={couponTypeInput === 'free-delivery' ? 0 : 1}
                    max={couponTypeInput === 'percent' ? 90 : 10000}
                    disabled={couponTypeInput === 'free-delivery'}
                    value={couponTypeInput === 'free-delivery' ? 0 : couponValueInput}
                    onChange={(e) => setCouponValueInput(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] tabular-nums disabled:opacity-50 focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="coupon-min"
                    className="block text-[11px] font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    Min Subtotal (₹)
                  </label>
                  <input
                    id="coupon-min"
                    type="number"
                    min={0}
                    value={couponMinSubtotalInput}
                    onChange={(e) => setCouponMinSubtotalInput(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3 py-2 text-xs text-[#FAF5E8] tabular-nums focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-4 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Coupon</span>
                </button>
              </div>

              {couponFormError && (
                <p role="alert" className="text-xs text-rose-400">
                  {couponFormError}
                </p>
              )}
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {coupons.map((coupon) => {
                const deleteKey = `coupon:${coupon.id}`;
                const confirmingDelete = pendingDeleteKey === deleteKey;
                return (
                  <div
                    key={coupon.id}
                    className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] p-5 flex flex-col justify-between gap-4 shadow-xl"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold text-[#F4D57B]">
                          <Ticket className="h-4 w-4 text-[#E5B84B]" />
                          {coupon.code}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold border ${
                            coupon.active
                              ? 'bg-[#2E7D4A]/20 text-[#4ADE80] border-[#2E7D4A]/45'
                              : 'bg-zinc-900 text-[#9A9386] border-zinc-700'
                          }`}
                        >
                          {coupon.active ? 'Active' : 'Paused'}
                        </span>
                      </div>

                      <p className="text-xs text-[#CFC9BD]">
                        {coupon.discountType === 'percent'
                          ? `${coupon.value}% off cart subtotal`
                          : coupon.discountType === 'flat'
                            ? `${formatInr(coupon.value)} flat discount`
                            : 'Waives local delivery fee'}
                      </p>
                      <p className="text-[11px] text-[#8E8779] tabular-nums">
                        Minimum Subtotal: {formatInr(coupon.minSubtotal)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#D4AF37]/15 pt-3">
                      <button
                        type="button"
                        onClick={() => handleToggleCouponActive(coupon.id)}
                        className="text-xs font-medium text-[#E5B84B] hover:underline cursor-pointer"
                      >
                        {coupon.active ? 'Pause' : 'Enable'}
                      </button>

                      {confirmingDelete ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleConfirmDeleteCoupon(coupon.id)}
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-500 cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteKey(null)}
                            className="rounded-lg border border-[#D4AF37]/30 px-2.5 py-1 text-[11px] text-[#CFC9BD] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteKey(deleteKey)}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-950/40 border border-red-500/30 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-900/60 cursor-pointer"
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
          </div>
        ) : activeTab === 'offers' ? (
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
                          onClick={() => handleOpenEditOffer(offer)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1A1A22] border border-[#D4AF37]/30 px-3.5 py-1.5 text-xs text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          <span>Edit Offer</span>
                        </button>
                        {confirmingDelete ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteOffer(offer.id)}
                              className="inline-flex items-center rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteKey(null)}
                              className="inline-flex items-center rounded-lg border border-[#D4AF37]/30 bg-[#1A1A22] px-2.5 py-1.5 text-xs text-[#CFC9BD] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteKey(deleteKey)}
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
        ) : null}

        {activeTab === 'logs' && (
          <div className="space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="font-serif-display text-xl font-semibold text-[#FAF5E8]">
                  Admin Panel Activity Logs
                </h2>
                <p className="text-xs text-[#A9A295]">
                  Complete audit trail of sign-ins, product updates, discount offers, cart coupons, and clinic service edits.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (adminToken) void syncLogsFromServer(adminToken);
                  }}
                  disabled={logsRefreshing}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2 text-xs font-semibold text-[#FAF5E8] hover:border-[#E5B84B] disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${logsRefreshing ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportLogsCsv}
                  disabled={filteredActivityLogs.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-4 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </button>
                {pendingDeleteKey === 'logs:clear' ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-red-500/40 bg-red-950/50 px-3 py-1.5">
                    <span className="text-[11px] font-medium text-red-200">Clear all logs?</span>
                    <button
                      type="button"
                      onClick={handleConfirmClearLogs}
                      className="rounded-full bg-red-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-red-500 cursor-pointer"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingDeleteKey(null)}
                      className="rounded-full border border-[#D4AF37]/30 bg-[#1A1A22] px-2.5 py-1 text-[11px] text-[#CFC9BD] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPendingDeleteKey('logs:clear')}
                    disabled={activityLogs.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-full bg-red-950/40 border border-red-500/35 px-4 py-2 text-xs font-semibold text-red-300 hover:bg-red-900/60 disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear Logs</span>
                  </button>
                )}
              </div>
            </div>

            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">Total Events</p>
                <p className="mt-1 font-serif-display text-2xl font-semibold text-[#FAF5E8] tabular-nums">
                  {activityLogs.length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">Auth &amp; Security</p>
                <p className="mt-1 font-serif-display text-2xl font-semibold text-[#F4D57B] tabular-nums">
                  {activityLogs.filter((l) => l.category === 'auth').length}
                </p>
              </div>
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">Products &amp; Services</p>
                <p className="mt-1 font-serif-display text-2xl font-semibold text-[#4ADE80] tabular-nums">
                  {
                    activityLogs.filter(
                      (l) => l.category === 'product' || l.category === 'service'
                    ).length
                  }
                </p>
              </div>
              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4">
                <p className="text-[11px] uppercase tracking-wider text-[#8E8779]">Offers &amp; Coupons</p>
                <p className="mt-1 font-serif-display text-2xl font-semibold text-[#38BDF8] tabular-nums">
                  {
                    activityLogs.filter(
                      (l) => l.category === 'offer' || l.category === 'coupon'
                    ).length
                  }
                </p>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#121217] p-4 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E5B84B]" />
                  <input
                    type="search"
                    value={logSearchQuery}
                    onChange={(e) => setLogSearchQuery(e.target.value)}
                    placeholder="Search logs by action, item name, change details, or admin..."
                    aria-label="Search activity logs"
                    className="w-full rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] py-2 pl-10 pr-4 text-xs text-[#FAF5E8] placeholder:text-[#8E8779] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filter logs by severity"
                  value={logSeverityFilter}
                  onChange={(e) =>
                    setLogSeverityFilter(e.target.value as AdminLogSeverity | 'all')
                  }
                  className="rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] px-4 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                >
                  <option value="all">All Severities</option>
                  <option value="success">Success</option>
                  <option value="info">Info</option>
                  <option value="warning">Warning</option>
                  <option value="danger">Critical / Deletions</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['all', 'All Categories'],
                    ['auth', 'Auth'],
                    ['product', 'Products'],
                    ['offer', 'Offers'],
                    ['coupon', 'Coupons'],
                    ['service', 'Services'],
                    ['system', 'System'],
                  ] as const
                ).map(([catKey, label]) => (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => setLogCategoryFilter(catKey)}
                    className={`rounded-full px-3.5 py-1 text-[11px] font-semibold transition-all cursor-pointer ${
                      logCategoryFilter === catKey
                        ? 'bg-[#E5B84B] text-[#09090B]'
                        : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Logs Table */}
            <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121217] overflow-hidden shadow-xl">
              {filteredActivityLogs.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="font-serif-display text-lg text-[#FAF5E8]">
                    No matching activity logs found
                  </p>
                  <p className="text-xs text-[#A9A295]">
                    {activityLogs.length === 0
                      ? 'Every sign-in, edit, creation, toggle, and deletion in the Admin Panel will appear here automatically.'
                      : 'Try clearing your search or selecting a different category filter.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-[#FAF5E8]">
                    <thead className="bg-[#1A1A22] text-[#F4D57B] uppercase tracking-wider border-b border-[#D4AF37]/25">
                      <tr>
                        <th className="p-3.5 whitespace-nowrap">Timestamp</th>
                        <th className="p-3.5 whitespace-nowrap">Category</th>
                        <th className="p-3.5 whitespace-nowrap">Action</th>
                        <th className="p-3.5">Target</th>
                        <th className="p-3.5">Details</th>
                        <th className="p-3.5 whitespace-nowrap">Admin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D4AF37]/15">
                      {filteredActivityLogs.map((log) => {
                        const severityStyles: Record<AdminLogSeverity, string> = {
                          success: 'bg-[#2E7D4A]/20 text-[#4ADE80] border-[#2E7D4A]/45',
                          info: 'bg-[#0369A1]/20 text-[#38BDF8] border-[#38BDF8]/40',
                          warning: 'bg-amber-950/50 text-amber-300 border-amber-500/40',
                          danger: 'bg-red-950/60 text-red-300 border-red-500/45',
                        };
                        return (
                          <tr key={log.id} className="hover:bg-[#191922]/60 transition-colors">
                            <td className="p-3.5 whitespace-nowrap text-[11px] text-[#A9A295] tabular-nums">
                              {formatAdminLogTimestamp(log.timestamp)}
                            </td>
                            <td className="p-3.5 whitespace-nowrap">
                              <span className="rounded-full border border-[#D4AF37]/25 bg-[#1A1A22] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#F4D57B]">
                                {log.category}
                              </span>
                            </td>
                            <td className="p-3.5 whitespace-nowrap">
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${severityStyles[log.severity]}`}
                              >
                                {log.action.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="p-3.5 font-semibold text-[#FAF5E8] max-w-[200px] truncate">
                              {log.target}
                            </td>
                            <td className="p-3.5 text-[#CFC9BD] leading-relaxed min-w-[240px]">
                              {log.details}
                            </td>
                            <td className="p-3.5 whitespace-nowrap font-mono text-[11px] text-[#E5B84B]">
                              {log.actor}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Product Editor Modal */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Store Product' : 'Add New Megastore Product'}
        >
          <div
            className="fixed inset-0 bg-black/85 backdrop-blur-sm"
            onClick={() => setProductModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-[#14141A] p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
              <h3 className="font-serif-display text-lg font-semibold text-[#F4D57B]">
                {editingProduct ? 'Edit Store Product' : 'Add New Megastore Product'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Close product editor"
                className="rounded-full bg-[#1E1E26] p-1.5 text-[#FAF5E8] hover:bg-[#2A2A36] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={prodForm.name}
                    onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Brand Name
                  </label>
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
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Pet Type
                  </label>
                  <select
                    value={prodForm.petCategory}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, petCategory: e.target.value as PetCategory })
                    }
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8]"
                  >
                    <option value="dog">Dog</option>
                    <option value="cat">Cat</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Subcategory
                  </label>
                  <select
                    value={prodForm.subCategory}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, subCategory: e.target.value as SubCategory })
                    }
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
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Life Stage
                  </label>
                  <select
                    value={prodForm.lifeStage}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, lifeStage: e.target.value as LifeStage })
                    }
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
                    Product Images ({prodForm.images.length}/10 uploaded)
                  </label>
                  <span className="text-[10px] text-[#A9A295]">
                    Upload up to 10 photos (PNG/JPG/WebP); image #1 is the main cover
                  </span>
                </div>

                {productImageError && (
                  <p role="alert" className="text-xs text-rose-400">
                    {productImageError}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {prodForm.images.map((imgUrl, idx) => (
                    <div
                      key={idx}
                      className="relative h-18 w-18 rounded-xl bg-[#F7F4EC] border border-[#D4AF37]/30 overflow-hidden group"
                    >
                      <img
                        src={imgUrl}
                        alt={`Uploaded photo ${idx + 1}`}
                        className="h-full w-full object-contain p-1 mix-blend-multiply"
                      />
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
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        multiple
                        onChange={handleImageFilesChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* Live 3D Auto-Orbit Mockup Preview of Uploaded Cover Photo */}
                {prodForm.images.length > 0 && (
                  <div
                    data-testid="admin-3d-preview"
                    className="mt-3 flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-[#D4AF37]/30 bg-[#15151C] p-3"
                  >
                    <Product3DMockup
                      src={prodForm.images[0]}
                      alt={prodForm.name || 'Uploaded Product'}
                      brand={prodForm.brand || 'Save The Paws'}
                      unit={prodForm.variants[0]?.unit || prodForm.unit || '3 kgs'}
                      subCategory={prodForm.subCategory}
                      fallbackLabel={prodForm.brand || 'Product'}
                      interactiveDrag={true}
                      showHintBadge={true}
                      containerClassName="h-32 w-32 rounded-xl border border-[#D4AF37]/35 shrink-0"
                    />
                    <div className="space-y-1 text-center sm:text-left">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F4D57B]">
                        Live 3D Auto-Orbit Mockup
                      </p>
                      <p className="text-xs text-[#CFC9BD] leading-relaxed">
                        Uploaded cover photo #1 is automatically converted into a 360° rotating 3D packaging mockup for the Store Page and Bestseller Section. Drag the preview to inspect any angle.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Custom Multiple Weight / Package Units */}
              <div className="space-y-3 rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase text-[#FAF5E8]">
                      Package Units &amp; Weight Packs ({prodForm.variants.length})
                    </h4>
                    <p className="text-[10.5px] text-[#A9A295]">
                      Add multiple weight options and pricing for this product.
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
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                  Description
                </label>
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
                <div>
                  <h4 className="text-xs font-semibold uppercase text-[#FAF5E8]">
                    Search Engine Optimization (SEO)
                  </h4>
                  <p className="text-[10.5px] text-[#A9A295]">
                    Applied to document title, meta tags, social cards, and Schema.org product data when viewed.
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="prod-seo-title"
                      className="block text-[11px] font-medium text-[#CFC9BD]"
                    >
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
                    <label
                      htmlFor="prod-seo-description"
                      className="block text-[11px] font-medium text-[#CFC9BD]"
                    >
                      SEO Meta Description
                    </label>
                    <span
                      className={`text-[10px] tabular-nums ${
                        prodForm.seoMetaDescription.length > 160
                          ? 'text-amber-400'
                          : 'text-[#A9A295]'
                      }`}
                    >
                      {prodForm.seoMetaDescription.length}/160 chars recommended
                    </span>
                  </div>
                  <textarea
                    id="prod-seo-description"
                    rows={2}
                    value={prodForm.seoMetaDescription}
                    onChange={(e) =>
                      setProdForm({ ...prodForm, seoMetaDescription: e.target.value })
                    }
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
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1">
                    Badge / Status
                  </label>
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
                  className="rounded-full border border-[#D4AF37]/40 px-5 py-2 text-xs font-semibold text-[#FAF5E8] cursor-pointer"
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

      {/* Clinic Service Editor Modal */}
      {serviceModalOpen && editingService && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${editingService.name}`}
        >
          <div
            className="fixed inset-0 bg-black/85 backdrop-blur-sm"
            onClick={() => setServiceModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-[#D4AF37]/40 bg-[#14141A] p-6 md:p-8 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-4">
              <h3 className="font-serif-display text-lg font-semibold text-[#F4D57B]">
                Edit Clinic Service
              </h3>
              <button
                type="button"
                onClick={() => setServiceModalOpen(false)}
                aria-label="Close service editor"
                className="rounded-full bg-[#1E1E26] p-1.5 text-[#FAF5E8] hover:bg-[#2A2A36] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="service-name"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
                  Service Name *
                </label>
                <input
                  id="service-name"
                  type="text"
                  required
                  value={servForm.name}
                  onChange={(e) => setServForm({ ...servForm, name: e.target.value })}
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="service-duration"
                    className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    Duration *
                  </label>
                  <input
                    id="service-duration"
                    type="text"
                    required
                    value={servForm.duration}
                    onChange={(e) => setServForm({ ...servForm, duration: e.target.value })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="service-suitability"
                    className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
                    Suitability *
                  </label>
                  <input
                    id="service-suitability"
                    type="text"
                    required
                    value={servForm.suitability}
                    onChange={(e) => setServForm({ ...servForm, suitability: e.target.value })}
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="service-short-desc"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
                  Short Summary (Carousel &amp; Card) *
                </label>
                <textarea
                  id="service-short-desc"
                  rows={2}
                  required
                  value={servForm.shortDescription}
                  onChange={(e) =>
                    setServForm({ ...servForm, shortDescription: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="service-full-desc"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
                  Full Description *
                </label>
                <textarea
                  id="service-full-desc"
                  rows={3}
                  required
                  value={servForm.fullDescription}
                  onChange={(e) =>
                    setServForm({ ...servForm, fullDescription: e.target.value })
                  }
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="service-included"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
                  Included Care Highlights (One per line)
                </label>
                <textarea
                  id="service-included"
                  rows={4}
                  value={servForm.includedText}
                  onChange={(e) => setServForm({ ...servForm, includedText: e.target.value })}
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-[#FAF5E8]">
                    Service Photo
                  </span>
                  <label className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/45 bg-[#1A1A22] px-3 py-1.5 text-[11px] font-semibold text-[#F4D57B] hover:border-[#E5B84B] cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Replace Photo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                      onChange={handleServiceImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {serviceImageError && (
                  <p role="alert" className="text-xs text-rose-400">
                    {serviceImageError}
                  </p>
                )}

                {servForm.image && (
                  <div className="relative h-36 w-full overflow-hidden rounded-xl border border-[#D4AF37]/25 bg-[#09090B]">
                    <img
                      src={servForm.image}
                      alt={servForm.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setServiceModalOpen(false)}
                  className="rounded-full border border-[#D4AF37]/40 px-5 py-2 text-xs font-semibold text-[#FAF5E8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  <span>Save Service</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Discount Offer Editor Modal */}
      {offerModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingOffer ? 'Edit Discount Offer' : 'Create New Discount Offer'}
        >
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
                    placeholder="e.g. Winter Pet Care Flash Sale"
                    className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#1A1A22] px-3.5 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="offer-discount"
                    className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                  >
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
                <label
                  htmlFor="offer-description"
                  className="block text-xs font-semibold uppercase text-[#FAF5E8] mb-1"
                >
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
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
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
                    <label
                      htmlFor="offer-valid-from"
                      className="block text-[11px] font-medium text-[#CFC9BD] mb-1"
                    >
                      Valid From *
                    </label>
                    <input
                      id="offer-valid-from"
                      type="datetime-local"
                      required
                      value={offerForm.validFrom}
                      onChange={(e) => {
                        setOfferForm({ ...offerForm, validFrom: e.target.value });
                        setOfferFormError('');
                      }}
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#17171E] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="offer-valid-to"
                      className="block text-[11px] font-medium text-[#CFC9BD] mb-1"
                    >
                      Valid To *
                    </label>
                    <input
                      id="offer-valid-to"
                      type="datetime-local"
                      required
                      value={offerForm.validTo}
                      onChange={(e) => {
                        setOfferForm({ ...offerForm, validTo: e.target.value });
                        setOfferFormError('');
                      }}
                      className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#17171E] px-3 py-2 text-xs text-[#FAF5E8] focus:border-[#E5B84B] focus:outline-none"
                    />
                  </div>
                </div>
                {offerFormError && (
                  <p role="alert" className="text-xs font-medium text-rose-400">
                    {offerFormError}
                  </p>
                )}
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
                    if (previewPhase === 'inactive')
                      return 'Status right now: Paused (hidden on homepage).';
                    if (previewPhase === 'upcoming')
                      return 'Status right now: Upcoming — Homepage popup will show live "Offer Starts In" countdown.';
                    if (previewPhase === 'expired')
                      return 'Status right now: Expired — Valid To is in the past.';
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
