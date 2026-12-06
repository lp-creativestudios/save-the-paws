import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowLeft,
  Calendar,
  Edit,
  History,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Lock,
  Plus,
  RefreshCw,
  Rotate3d,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Ticket,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { ClinicService } from '../data/clinicData';
import type { CouponCode } from '../data/promotions';
import {
  BRANDS,
  STORE_PRODUCTS,
  SUB_CATEGORIES,
  type LifeStage,
  type PetCategory,
  type ProductVariant,
  type StoreProduct,
  type SubCategory,
} from '../data/storeData';
import { isQuotaExceededError } from '../firebase';
import { auth, googleProvider } from '../firebaseAuth';
import { formatInr } from '../utils/cart';
import { BrandLogo } from './BrandLogo';
import {
  getOfferPhase,
  toDatetimeLocalString,
  validateOfferDates,
  type DiscountOffer,
} from '../utils/offers';
import { isSafeImageUrl } from '../utils/storage';
import { optimizeUploadedImageDataUrl } from '../utils/productStorage';
import {
  isProduct3dMockupEnabled,
  MOCKUP_SHAPE_LABELS,
  resolveProductFrontBackImages,
} from '../utils/product3d';
import type { DetectedMockupInfo } from '../utils/product3dMockupEngine';
import { Product3DMockup } from './Product3DMockup';
import { AdminAccessTab } from './AdminAccessTab';
import { AdminActivityLogsTab } from './AdminActivityLogsTab';
import { AdminBookingsTab } from './AdminBookingsTab';
import { AdminOffersTab } from './AdminOffersTab';
import { AdminOrdersTab } from './AdminOrdersTab';
import type { AppointmentStatus, ClinicAppointmentRecord } from '../utils/booking';
import type { PickupOrder, PickupOrderStatus } from '../utils/orders';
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
  mergeAdminLogs,
  sanitizeStoredAdminLogs,
  type AdminActivityLog,
  type AdminLogCategory,
  type AdminLogSeverity,
} from '../utils/adminLogs';
import type { AdminMemberRecord } from '../utils/firebaseModels';
import {
  checkUserAdminAccess,
  clearFirestoreAdminLogs,
  createFirestoreAdminLog,
  deleteFirestoreAppointment,
  deleteFirestorePickupOrder,
  ensureBootstrapAdminDoc,
  removeAdminMember,
  removeFirestoreCoupon,
  removeFirestoreOffer,
  removeFirestoreProduct,
  subscribeAdminMembers,
  subscribeFirestoreAdminLogs,
  subscribeFirestoreAppointments,
  subscribeFirestorePickupOrders,
  updateFirestoreAppointmentStatus,
  updateFirestorePickupOrderStatus,
  upsertAdminMember,
  upsertFirestoreCoupon,
  upsertFirestoreOffer,
  upsertFirestoreProduct,
  upsertFirestoreService,
} from '../utils/firebaseStoreSync';

const ADMIN_LOGS_STORAGE_KEY = 'save_the_paws_admin_logs_v1';
const DEFAULT_PRODUCT_ID_SET = new Set(STORE_PRODUCTS.map((p) => p.id));

interface AdminPageProps {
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
  const [authStatus, setAuthStatus] = useState<
    'loading' | 'signed-out' | 'unauthorized' | 'authenticated'
  >('loading');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminMembers, setAdminMembers] = useState<AdminMemberRecord[]>([]);
  const [appointments, setAppointments] = useState<ClinicAppointmentRecord[]>([]);
  const [pickupOrders, setPickupOrders] = useState<PickupOrder[]>([]);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [cloudSyncError, setCloudSyncError] = useState('');

  const [activeTab, setActiveTab] = useState<
    'bookings' | 'orders' | 'products' | 'offers' | 'coupons' | 'services' | 'access' | 'logs'
  >('bookings');
  const [productFilters, setProductFilters] = useState<AdminProductFilterState>(
    DEFAULT_ADMIN_PRODUCT_FILTERS
  );
  const [productViewMode, setProductViewMode] = useState<'table' | 'grid'>('table');
  const [adminNowMs, setAdminNowMs] = useState(() => Date.now());
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);

  // Admin Activity Logs State (persisted locally + synced live with Firestore /adminLogs)
  const [activityLogs, setActivityLogs] = useState<AdminActivityLog[]>(() => {
    try {
      const saved = window.localStorage.getItem(ADMIN_LOGS_STORAGE_KEY);
      return saved ? sanitizeStoredAdminLogs(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });

  const persistLocalLogs = useCallback((nextLogs: AdminActivityLog[]) => {
    try {
      window.localStorage.setItem(ADMIN_LOGS_STORAGE_KEY, JSON.stringify(nextLogs));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const reportCloudError = useCallback((error: unknown, contextLabel: string) => {
    if (isQuotaExceededError(error)) {
      setCloudSyncError(
        'Firebase free daily quota was reached. Quota resets automatically tomorrow—your edits remain cached locally in the meantime.'
      );
      return;
    }
    setCloudSyncError(`Could not sync ${contextLabel} to Firebase right now. Please try again.`);
  }, []);

  const runCloudSync = useCallback(
    (task: () => Promise<void>, contextLabel: string) => {
      if (!firebaseUser) return;
      setCloudSyncError('');
      void task().catch((error) => {
        reportCloudError(error, contextLabel);
      });
    },
    [firebaseUser, reportCloudError]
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
      uidOverride?: string
    ) => {
      const actor = actorOverride || adminEmail || firebaseUser?.email || 'admin';
      const entry = createAdminLogEntry({
        actor,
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

      const activeUid = uidOverride || firebaseUser?.uid;
      if (activeUid) {
        void createFirestoreAdminLog(entry, activeUid).catch(() => {
          // Local log entry already persisted
        });
      }
    },
    [adminEmail, firebaseUser, persistLocalLogs]
  );

  // Observe Firebase Google Auth session & verify admin registry access
  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (cancelled) return;
      if (!user) {
        setFirebaseUser(null);
        setAdminEmail('');
        setAdminMembers([]);
        setAppointments([]);
        setPickupOrders([]);
        setAuthStatus('signed-out');
        return;
      }

      setAuthStatus('loading');
      setFirebaseUser(user);
      setAdminEmail(user.email || '');

      void checkUserAdminAccess(user)
        .then((access) => {
          if (cancelled) return;
          if (access.isAdmin) {
            setAdminEmail(access.email);
            setLoginError('');
            setAuthStatus('authenticated');
          } else {
            setAuthStatus('unauthorized');
          }
        })
        .catch((error) => {
          if (cancelled) return;
          setLoginError(
            isQuotaExceededError(error)
              ? 'Firebase daily free quota exceeded. Please try again tomorrow.'
              : 'Unable to verify admin authorization right now. Please try signing in again.'
          );
          setAuthStatus('signed-out');
        });
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Subscribe to authorized admin list, audit logs, bookings, and pickup orders once verified as admin
  useEffect(() => {
    if (authStatus !== 'authenticated' || !firebaseUser) return;
    const unsubMembers = subscribeAdminMembers(
      (members) => setAdminMembers(members),
      (err) => reportCloudError(err, 'admin access list')
    );
    const unsubLogs = subscribeFirestoreAdminLogs(
      (remoteLogs) => {
        setActivityLogs((prev) => {
          const merged = mergeAdminLogs(remoteLogs, prev);
          persistLocalLogs(merged);
          return merged;
        });
      },
      (err) => reportCloudError(err, 'activity logs')
    );
    const unsubAppointments = subscribeFirestoreAppointments(
      (items) => setAppointments(items),
      (err) => reportCloudError(err, 'clinic appointments')
    );
    const unsubOrders = subscribeFirestorePickupOrders(
      (items) => setPickupOrders(items),
      (err) => reportCloudError(err, 'store pickup orders')
    );
    return () => {
      unsubMembers();
      unsubLogs();
      unsubAppointments();
      unsubOrders();
    };
  }, [authStatus, firebaseUser, persistLocalLogs, reportCloudError]);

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
  const [detectedMockupInfo, setDetectedMockupInfo] = useState<DetectedMockupInfo | null>(null);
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

  const handleGoogleSignIn = async () => {
    setLoginError('');
    setAuthSubmitting(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const access = await checkUserAdminAccess(result.user);
      if (access.isAdmin) {
        setAdminEmail(access.email);
        setAuthStatus('authenticated');
        recordActivity(
          {
            category: 'auth',
            action: 'LOGIN',
            severity: 'success',
            target: 'Admin Portal',
            details: `Signed in via Google as ${access.email}.`,
          },
          access.email,
          result.user.uid
        );
      } else {
        setAdminEmail(result.user.email || '');
        setAuthStatus('unauthorized');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setLoginError('Google sign-in popup was closed before completing.');
      } else if (msg.includes('popup-blocked')) {
        setLoginError('Your browser blocked the sign-in popup. Please allow popups for this site.');
      } else if (msg.includes('unauthorized-domain')) {
        setLoginError(
          'This domain is not yet authorized in Firebase Authentication. Add your Cloudflare Pages domain under Firebase Console → Authentication → Settings → Authorized domains.'
        );
      } else {
        setLoginError('Unable to sign in with Google. Please try again.');
      }
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    const actorBeforeLogout = adminEmail || firebaseUser?.email || 'admin';
    const uidBeforeLogout = firebaseUser?.uid;
    if (authStatus === 'authenticated') {
      recordActivity(
        {
          category: 'auth',
          action: 'LOGOUT',
          severity: 'info',
          target: 'Admin Portal',
          details: 'Signed out from the Admin Dashboard.',
        },
        actorBeforeLogout,
        uidBeforeLogout
      );
    }
    try {
      await signOut(auth);
    } catch {
      // Best-effort sign out
    }
    setFirebaseUser(null);
    setAdminEmail('');
    setAppointments([]);
    setPickupOrders([]);
    setAuthStatus('signed-out');
  };

  // --- Clinic Bookings & Store Pickup Orders Handlers ---
  const handleUpdateAppointmentStatus = async (
    appointment: ClinicAppointmentRecord,
    status: AppointmentStatus,
    staffNotes?: string
  ) => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    setCloudSyncError('');
    try {
      await updateFirestoreAppointmentStatus({
        appointmentId: appointment.id,
        status,
        staffNotes,
        uid: firebaseUser.uid,
      });
      recordActivity({
        category: 'booking',
        action: `BOOKING_${status.toUpperCase()}`,
        severity: status === 'Cancelled' ? 'warning' : 'success',
        target: `${appointment.referenceCode} • ${appointment.name}`,
        details: `Marked ${appointment.serviceName} (${appointment.date} ${appointment.time}) as ${status}${
          staffNotes ? ` · Note: ${staffNotes}` : ''
        }.`,
      });
    } catch (error) {
      reportCloudError(error, 'clinic appointment status');
      throw error;
    }
  };

  const handleDeleteAppointment = async (appointment: ClinicAppointmentRecord) => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    setCloudSyncError('');
    try {
      await deleteFirestoreAppointment(appointment.id);
      recordActivity({
        category: 'booking',
        action: 'BOOKING_DELETED',
        severity: 'danger',
        target: `${appointment.referenceCode} • ${appointment.name}`,
        details: `Removed clinic appointment for ${appointment.serviceName} (${appointment.date} ${appointment.time}).`,
      });
    } catch (error) {
      reportCloudError(error, 'clinic appointment deletion');
      throw error;
    }
  };

  const handleUpdateOrderStatus = async (
    order: PickupOrder,
    status: PickupOrderStatus,
    staffNotes?: string
  ) => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    setCloudSyncError('');
    try {
      await updateFirestorePickupOrderStatus({
        orderId: order.orderId,
        status,
        staffNotes,
        uid: firebaseUser.uid,
      });
      recordActivity({
        category: 'order',
        action: `ORDER_${status.toUpperCase().replace(/\s+/g, '_')}`,
        severity: status === 'Cancelled' ? 'warning' : 'success',
        target: `${order.orderId} • ${order.customerName}`,
        details: `Marked pickup order (${order.totals.itemCount} items, ${formatInr(
          order.totals.total
        )}) as ${status}${staffNotes ? ` · Note: ${staffNotes}` : ''}.`,
      });
    } catch (error) {
      reportCloudError(error, 'pickup order status');
      throw error;
    }
  };

  const handleDeleteOrder = async (order: PickupOrder) => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    setCloudSyncError('');
    try {
      await deleteFirestorePickupOrder(order.orderId);
      recordActivity({
        category: 'order',
        action: 'ORDER_DELETED',
        severity: 'danger',
        target: `${order.orderId} • ${order.customerName}`,
        details: `Removed pickup order (${order.totals.itemCount} items, ${formatInr(
          order.totals.total
        )}).`,
      });
    } catch (error) {
      reportCloudError(error, 'pickup order deletion');
      throw error;
    }
  };

  // --- Multi-Admin Handover Handlers ---
  const handleAddAdminMember = async (input: {
    email: string;
    label: string;
    role: 'owner' | 'admin';
  }) => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    await ensureBootstrapAdminDoc(firebaseUser.uid);
    await upsertAdminMember({
      email: input.email,
      label: input.label,
      role: input.role,
      active: true,
      uid: firebaseUser.uid,
    });
    recordActivity({
      category: 'auth',
      action: 'ADMIN_GRANTED',
      severity: 'success',
      target: input.email,
      details: `Granted ${input.role} admin access to ${input.email} (${input.label}).`,
    });
  };

  const handleToggleAdminMemberActive = async (member: AdminMemberRecord) => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    await ensureBootstrapAdminDoc(firebaseUser.uid);
    const nextActive = !member.active;
    await upsertAdminMember({
      email: member.email,
      label: member.label,
      role: member.role,
      active: nextActive,
      uid: firebaseUser.uid,
      existingRecord: member.addedBy === 'bootstrap' ? null : member,
    });
    recordActivity({
      category: 'auth',
      action: nextActive ? 'ADMIN_ACTIVATED' : 'ADMIN_REVOKED',
      severity: nextActive ? 'success' : 'warning',
      target: member.email,
      details: `${nextActive ? 'Re-activated' : 'Revoked'} admin access for ${member.email}.`,
    });
    if (!nextActive && member.email.trim().toLowerCase() === adminEmail.trim().toLowerCase()) {
      await handleLogout();
    }
  };

  const handleRemoveAdminMember = async (member: AdminMemberRecord) => {
    if (!firebaseUser) throw new Error('Please sign in again.');
    await ensureBootstrapAdminDoc(firebaseUser.uid);
    await removeAdminMember(member, firebaseUser.uid);
    recordActivity({
      category: 'auth',
      action: 'ADMIN_REMOVED',
      severity: 'danger',
      target: member.email,
      details: `Removed admin account ${member.email} from Admin Portal access.`,
    });
  };

  // --- Product Management Handlers ---
  const handleOpenAddProduct = () => {
    setEditingProduct(null);
    setProductImageError('');
    setDetectedMockupInfo(null);
    setProdForm(createDefaultNewProductForm());
    setProductModalOpen(true);
  };

  const handleOpenEditProduct = (product: StoreProduct) => {
    setEditingProduct(product);
    setProductImageError('');
    setDetectedMockupInfo(null);
    const { frontImage, backImage } = resolveProductFrontBackImages(
      product.image,
      product.images
    );
    const pairImages = [frontImage, backImage].filter((img): img is string => Boolean(img));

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
      image: frontImage,
      frontImage,
      backImage: backImage || '',
      images: pairImages,
      variants: existingVariants,
      featured: product.featured,
      badge: product.badge || '',
      rating: product.rating,
      reviewsCount: product.reviewsCount,
      seoMetaTitle: product.seoMetaTitle || '',
      seoMetaDescription: product.seoMetaDescription || '',
      use3dMockup: isProduct3dMockupEnabled(product),
    });
    setProductModalOpen(true);
  };

  const handleProductFaceUpload = (
    face: 'front' | 'back',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProductImageError('');
    readSafeImageFile(
      file,
      (result) => {
        setProdForm((prev) => {
          const nextFront = face === 'front' ? result : prev.frontImage;
          const nextBack = face === 'back' ? result : prev.backImage;
          const nextImages = [nextFront, nextBack].filter((img): img is string => Boolean(img));
          return {
            ...prev,
            frontImage: nextFront,
            backImage: nextBack,
            image: nextFront || nextImages[0] || '',
            images: nextImages,
          };
        });
      },
      (err) => setProductImageError(err)
    );
    e.target.value = '';
  };

  const handleClearProductFace = (face: 'front' | 'back') => {
    setProdForm((prev) => {
      const nextFront = face === 'front' ? '' : prev.frontImage;
      const nextBack = face === 'back' ? '' : prev.backImage;
      const nextImages = [nextFront, nextBack].filter((img): img is string => Boolean(img));
      return {
        ...prev,
        frontImage: nextFront,
        backImage: nextBack,
        image: nextFront,
        images: nextImages,
      };
    });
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

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultCategoryFallback =
      prodForm.petCategory === 'cat'
        ? '/assets/products/cat-whiskas-ocean-fish.webp'
        : '/assets/products/dog-drools-focus-puppy.webp';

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

    const primaryImage = prodForm.frontImage || prodForm.image || defaultCategoryFallback;
    const normalizedImages =
      prodForm.backImage && prodForm.backImage !== primaryImage
        ? [primaryImage, prodForm.backImage]
        : [primaryImage];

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
        use3dMockup: prodForm.use3dMockup,
      };
      const updated = products.map((p) => (p.id === editingProduct.id ? updatedProduct : p));
      onUpdateProducts(updated);
      runCloudSync(
        () => upsertFirestoreProduct(updatedProduct, firebaseUser!.uid),
        `product "${updatedProduct.name}"`
      );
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
        use3dMockup: prodForm.use3dMockup,
      };
      onUpdateProducts([newProd, ...products]);
      runCloudSync(
        () => upsertFirestoreProduct(newProd, firebaseUser!.uid),
        `product "${newProd.name}"`
      );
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
      runCloudSync(
        () =>
          removeFirestoreProduct(
            target,
            DEFAULT_PRODUCT_ID_SET.has(target.id),
            firebaseUser!.uid
          ),
        `removal of "${target.name}"`
      );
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
    const nextProduct: StoreProduct = {
      ...product,
      badge: isSoldOut ? '' : 'Sold Out',
    };
    const updated = products.map((p) => (p.id === product.id ? nextProduct : p));
    onUpdateProducts(updated);
    runCloudSync(
      () => upsertFirestoreProduct(nextProduct, firebaseUser!.uid),
      `stock status for "${product.name}"`
    );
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
      runCloudSync(
        () => upsertFirestoreService(updatedService, firebaseUser!.uid),
        `service "${updatedService.name}"`
      );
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
      runCloudSync(
        () => upsertFirestoreOffer(updatedOffer, firebaseUser!.uid),
        `offer "${updatedOffer.name}"`
      );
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
      runCloudSync(
        () => upsertFirestoreOffer(created, firebaseUser!.uid),
        `offer "${created.name}"`
      );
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
    runCloudSync(() => removeFirestoreOffer(offerId), 'offer deletion');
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
    const nextOffer = target ? { ...target, isActive: !target.isActive } : null;
    onUpdateOffers(
      offers.map((o) => (o.id === offerId ? { ...o, isActive: !o.isActive } : o))
    );
    if (nextOffer) {
      runCloudSync(
        () => upsertFirestoreOffer(nextOffer, firebaseUser!.uid),
        `offer "${nextOffer.name}"`
      );
    }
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
    runCloudSync(
      () => upsertFirestoreCoupon(nextCoupon, firebaseUser!.uid),
      `coupon "${nextCoupon.code}"`
    );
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
    const nextCoupon = target ? { ...target, active: !target.active } : null;
    onUpdateCoupons(coupons.map((c) => (c.id === id ? { ...c, active: !c.active } : c)));
    if (nextCoupon) {
      runCloudSync(
        () => upsertFirestoreCoupon(nextCoupon, firebaseUser!.uid),
        `coupon "${nextCoupon.code}"`
      );
    }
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
    runCloudSync(() => removeFirestoreCoupon(id), 'coupon deletion');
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
  const handleRecordLogsExport = (exportedCount: number) => {
    recordActivity({
      category: 'system',
      action: 'EXPORTED',
      severity: 'info',
      target: 'Activity Logs',
      details: `Exported ${exportedCount} activity log entries to CSV.`,
    });
  };

  const handleConfirmClearLogs = async () => {
    const clearedCount = activityLogs.length;
    const existingIds = activityLogs.map((l) => l.id);
    setPendingDeleteKey(null);
    if (firebaseUser) {
      try {
        await clearFirestoreAdminLogs(existingIds);
      } catch (err) {
        reportCloudError(err, 'clearing logs');
      }
    }
    const marker = createAdminLogEntry({
      actor: adminEmail || 'admin',
      category: 'system',
      action: 'LOGS_CLEARED',
      severity: 'warning',
      target: 'Activity Logs',
      details: `Cleared ${clearedCount} previous admin activity log entries.`,
    });
    setActivityLogs([marker]);
    persistLocalLogs([marker]);
    if (firebaseUser) {
      void createFirestoreAdminLog(marker, firebaseUser.uid).catch(() => {
        // Already saved locally
      });
    }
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
            Verifying Google admin access…
          </p>
        </div>
      </main>
    );
  }

  if (authStatus === 'unauthorized') {
    return (
      <main className="min-h-screen bg-[#070709] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-[#D4AF37]/40 bg-[#121217] p-8 text-center shadow-2xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/15 border border-red-500/35 text-red-300">
            <Lock className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-serif-display text-2xl font-semibold uppercase tracking-wider text-[#FAF5E8]">
            Access Restricted
          </h1>
          <p role="alert" className="mt-3 text-xs leading-relaxed text-[#CFC9BD]">
            <strong className="text-[#FAF5E8]">{adminEmail || 'This Google account'}</strong> is
            not listed as an authorized Save The Paws administrator. Ask the store owner to grant
            access under <strong>Admin Access</strong>, or sign in with an authorized Google
            account.
          </p>
          <div className="mt-6 flex flex-col gap-3">
            <button
              type="button"
              disabled={authSubmitting}
              onClick={() => void handleGoogleSignIn()}
              className="w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] py-3 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer transition-all disabled:opacity-60"
            >
              {authSubmitting ? 'Opening Google…' : 'Switch Google Account'}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full rounded-full border border-[#D4AF37]/35 bg-[#1A1A22] py-2.5 text-xs font-semibold text-[#FAF5E8] hover:border-[#E5B84B] cursor-pointer"
            >
              Sign Out
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#E5B84B] hover:underline cursor-pointer py-1"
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
            <div className="mx-auto flex justify-center">
              <BrandLogo variant="header" size={68} />
            </div>
            <h1 className="mt-4 font-serif-display text-2xl font-semibold uppercase tracking-wider text-[#FAF5E8]">
              Save The Paws Admin Portal
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-[#A9A295]">
              Sign in with an authorized Google account to manage clinic bookings, store pickup
              orders, products, pricing, offers, coupons, clinic services, and client handover
              access. Changes sync live across all customer devices.
            </p>
          </div>

          <div className="mt-6 space-y-4">
            {loginError && (
              <p
                role="alert"
                className="text-xs font-medium text-red-300 bg-red-950/40 border border-red-500/35 rounded-xl p-3"
              >
                {loginError}
              </p>
            )}

            <button
              type="button"
              disabled={authSubmitting}
              onClick={() => void handleGoogleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] py-3.5 px-5 text-xs font-semibold text-[#09090B] hover:brightness-110 shadow-lg cursor-pointer transition-all disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{authSubmitting ? 'Connecting to Google…' : 'Sign In with Google'}</span>
            </button>
          </div>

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
            <BrandLogo variant="header" size={46} />
            <div>
              <h1 className="font-serif-display text-xl font-semibold uppercase text-[#FAF5E8]">
                Save The Paws Admin Dashboard
              </h1>
              <p className="text-xs text-[#A9A295]">
                Signed in as <strong className="text-[#F4D57B]">{adminEmail}</strong> · Live
                Firestore sync active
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
              onClick={() => void handleLogout()}
              className="rounded-full bg-red-950/60 border border-red-500/40 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/60 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>

        {cloudSyncError && (
          <div
            role="alert"
            className="mx-auto max-w-7xl mt-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/40 px-4 py-2.5 text-xs text-amber-200"
          >
            <span>{cloudSyncError}</span>
            <button
              type="button"
              onClick={() => setCloudSyncError('')}
              aria-label="Dismiss sync notice"
              className="text-amber-300 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Tab Switcher */}
        <div className="mx-auto max-w-7xl mt-6 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('bookings');
              setPendingDeleteKey(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'bookings'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Bookings ({appointments.length})</span>
            {appointments.filter((a) => a.status === 'Pending').length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  activeTab === 'bookings'
                    ? 'bg-[#09090B] text-[#F4D57B]'
                    : 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                }`}
              >
                {appointments.filter((a) => a.status === 'Pending').length} new
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('orders');
              setPendingDeleteKey(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>Orders ({pickupOrders.length})</span>
            {pickupOrders.filter((o) => o.status === 'Pending').length > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  activeTab === 'orders'
                    ? 'bg-[#09090B] text-[#F4D57B]'
                    : 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                }`}
              >
                {pickupOrders.filter((o) => o.status === 'Pending').length} new
              </span>
            )}
          </button>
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
              setActiveTab('access');
              setPendingDeleteKey(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'access'
                ? 'bg-gradient-to-r from-[#E5B84B] to-[#C6982D] text-[#09090B]'
                : 'bg-[#1A1A22] text-[#C7C1B5] border border-[#D4AF37]/20 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Admin Access ({Math.max(1, adminMembers.length)})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('logs');
              setPendingDeleteKey(null);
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
                                    {!isProduct3dMockupEnabled(p) ? ' · 2D Photo' : ' · 3D'}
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
                            {!isProduct3dMockupEnabled(p) ? ' · 2D Photo' : ' · 3D'}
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
          <AdminOffersTab
            offers={offers}
            products={products}
            adminNowMs={adminNowMs}
            pendingDeleteKey={pendingDeleteKey}
            onSetPendingDeleteKey={setPendingDeleteKey}
            onAddOffer={handleOpenAddOffer}
            onEditOffer={handleOpenEditOffer}
            onToggleOfferActive={handleToggleOfferActive}
            onConfirmDeleteOffer={handleConfirmDeleteOffer}
          />
        ) : null}

        {activeTab === 'bookings' && (
          <AdminBookingsTab
            appointments={appointments}
            onUpdateStatus={handleUpdateAppointmentStatus}
            onDelete={handleDeleteAppointment}
          />
        )}

        {activeTab === 'orders' && (
          <AdminOrdersTab
            orders={pickupOrders}
            onUpdateStatus={handleUpdateOrderStatus}
            onDelete={handleDeleteOrder}
          />
        )}

        {activeTab === 'access' && firebaseUser && (
          <AdminAccessTab
            currentUserEmail={adminEmail || firebaseUser.email || ''}
            currentUserUid={firebaseUser.uid}
            members={adminMembers}
            onAddAdmin={handleAddAdminMember}
            onToggleActive={handleToggleAdminMemberActive}
            onRemoveMember={handleRemoveAdminMember}
          />
        )}

        {activeTab === 'logs' && (
          <AdminActivityLogsTab
            activityLogs={activityLogs}
            pendingDeleteKey={pendingDeleteKey}
            onSetPendingDeleteKey={setPendingDeleteKey}
            onConfirmClearLogs={handleConfirmClearLogs}
            onRecordExport={handleRecordLogsExport}
          />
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

              {/* Product Front & Back Photos (Strictly 2 Slots) + 3D/2D Display Toggle */}
              <div className="space-y-3 rounded-2xl border border-[#D4AF37]/25 bg-[#101015] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-semibold uppercase text-[#FAF5E8]">
                    Product Photos ({(prodForm.frontImage ? 1 : 0) + (prodForm.backImage ? 1 : 0)}/2 uploaded)
                  </label>
                  <span className="text-[10.5px] text-[#A9A295]">
                    {prodForm.use3dMockup
                      ? 'Upload Front & Back photos (PNG/JPG/WebP) — 3D shape & size auto-detected'
                      : 'Upload Front & Back photos (PNG/JPG/WebP) — displayed as crisp 2D studio photos'}
                  </span>
                </div>

                {/* Per-Product 3D Mockup vs Standard 2D Photo Selector */}
                <div
                  data-testid="product-display-mode-control"
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/25 bg-[#16161D] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#FAF5E8]">
                      Storefront Display Style
                    </p>
                    <p className="text-[10.5px] text-[#A9A295] leading-snug">
                      {prodForm.use3dMockup
                        ? 'Generates an interactive auto-rotating 3D packaging model from your photos.'
                        : 'Shows your original 2D photos directly (best for toys, collars, bowls, or custom shapes).'}
                    </p>
                  </div>

                  <div
                    role="group"
                    aria-label="Choose 3D mockup or 2D photo display"
                    className="inline-flex shrink-0 items-center rounded-xl border border-[#D4AF37]/35 bg-[#101015] p-0.5 self-start sm:self-center"
                  >
                    <button
                      type="button"
                      data-testid="toggle-3d-mockup-on"
                      aria-pressed={prodForm.use3dMockup}
                      onClick={() =>
                        setProdForm((prev) => ({ ...prev, use3dMockup: true }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        prodForm.use3dMockup
                          ? 'bg-[#E5B84B] text-[#09090B]'
                          : 'text-[#CFC9BD] hover:text-[#FAF5E8]'
                      }`}
                    >
                      <Rotate3d className="h-3.5 w-3.5" />
                      <span>3D Mockup</span>
                    </button>
                    <button
                      type="button"
                      data-testid="toggle-3d-mockup-off"
                      aria-pressed={!prodForm.use3dMockup}
                      onClick={() => {
                        setDetectedMockupInfo(null);
                        setProdForm((prev) => ({ ...prev, use3dMockup: false }));
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        !prodForm.use3dMockup
                          ? 'bg-[#E5B84B] text-[#09090B]'
                          : 'text-[#CFC9BD] hover:text-[#FAF5E8]'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>2D Photo Only</span>
                    </button>
                  </div>
                </div>

                {productImageError && (
                  <p role="alert" className="text-xs text-rose-400">
                    {productImageError}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {/* Slot 1: Front Image */}
                  <div
                    data-testid="admin-front-image-slot"
                    className="rounded-xl border border-[#D4AF37]/30 bg-[#17171E] p-3 flex items-center gap-3"
                  >
                    {prodForm.frontImage ? (
                      <div className="relative h-20 w-20 rounded-xl bg-[#F7F4EC] border border-[#D4AF37]/35 overflow-hidden shrink-0">
                        <img
                          src={prodForm.frontImage}
                          alt="Product Front view"
                          className="h-full w-full object-contain p-1 mix-blend-multiply"
                        />
                        <span className="absolute bottom-0 left-0 bg-[#E5B84B] text-[#09090B] text-[9px] px-1.5 font-bold uppercase">
                          Front
                        </span>
                      </div>
                    ) : (
                      <label className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D4AF37]/45 bg-[#121218] text-[#E5B84B] hover:border-[#E5B84B] cursor-pointer">
                        <Upload className="h-4 w-4 mb-1" />
                        <span className="text-[10px] font-semibold">Front</span>
                        <input
                          type="file"
                          data-testid="front-image-input"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                          onChange={(e) => handleProductFaceUpload('front', e)}
                          className="hidden"
                        />
                      </label>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-xs font-semibold text-[#FAF5E8]">
                        1. Front Photo
                      </p>
                      <p className="text-[10.5px] text-[#A9A295] leading-snug">
                        {prodForm.use3dMockup
                          ? 'Main cover & 3D front face. Shape (bottle, dropper, pouch, bag, jar, box) is detected from this photo.'
                          : 'Main cover photo shown on store cards, quick view, and full-screen gallery.'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#121218] px-2.5 py-1 text-[10.5px] font-semibold text-[#F4D57B] hover:border-[#E5B84B] cursor-pointer">
                          <Upload className="h-3 w-3" />
                          <span>{prodForm.frontImage ? 'Replace Front' : 'Upload Front'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                            onChange={(e) => handleProductFaceUpload('front', e)}
                            className="hidden"
                          />
                        </label>
                        {prodForm.frontImage && (
                          <button
                            type="button"
                            onClick={() => handleClearProductFace('front')}
                            className="text-[10.5px] font-medium text-rose-300 hover:text-rose-200 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Slot 2: Back Image */}
                  <div
                    data-testid="admin-back-image-slot"
                    className="rounded-xl border border-[#D4AF37]/30 bg-[#17171E] p-3 flex items-center gap-3"
                  >
                    {prodForm.backImage ? (
                      <div className="relative h-20 w-20 rounded-xl bg-[#F7F4EC] border border-[#D4AF37]/35 overflow-hidden shrink-0">
                        <img
                          src={prodForm.backImage}
                          alt="Product Back view"
                          className="h-full w-full object-contain p-1 mix-blend-multiply"
                        />
                        <span className="absolute bottom-0 left-0 bg-[#2A2A35] text-[#F4D57B] text-[9px] px-1.5 font-bold uppercase">
                          Back
                        </span>
                      </div>
                    ) : (
                      <label className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D4AF37]/35 bg-[#121218] text-[#CFC9BD] hover:border-[#E5B84B] hover:text-[#E5B84B] cursor-pointer">
                        <Upload className="h-4 w-4 mb-1" />
                        <span className="text-[10px] font-semibold">Back</span>
                        <input
                          type="file"
                          data-testid="back-image-input"
                          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                          onChange={(e) => handleProductFaceUpload('back', e)}
                          className="hidden"
                        />
                      </label>
                    )}

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-xs font-semibold text-[#FAF5E8]">
                        2. Back Photo
                      </p>
                      <p className="text-[10.5px] text-[#A9A295] leading-snug">
                        {prodForm.use3dMockup
                          ? 'Wraps onto the 3D back side as the product rotates. Leave blank for an auto-generated nutrition label.'
                          : 'Optional second photo customers can switch to inside quick view and full-screen gallery.'}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <label className="inline-flex items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#121218] px-2.5 py-1 text-[10.5px] font-semibold text-[#F4D57B] hover:border-[#E5B84B] cursor-pointer">
                          <Upload className="h-3 w-3" />
                          <span>{prodForm.backImage ? 'Replace Back' : 'Upload Back'}</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                            onChange={(e) => handleProductFaceUpload('back', e)}
                            className="hidden"
                          />
                        </label>
                        {prodForm.backImage && (
                          <button
                            type="button"
                            onClick={() => handleClearProductFace('back')}
                            className="text-[10.5px] font-medium text-rose-300 hover:text-rose-200 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Preview: 3D Auto-Orbit Mockup OR Standard 2D Photo Preview */}
                {prodForm.frontImage && (
                  <div
                    data-testid={prodForm.use3dMockup ? 'admin-3d-preview' : 'admin-2d-preview'}
                    className="mt-3 flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-[#D4AF37]/30 bg-[#15151C] p-3"
                  >
                    {prodForm.use3dMockup ? (
                      <>
                        <Product3DMockup
                          src={prodForm.frontImage}
                          backSrc={prodForm.backImage || undefined}
                          alt={prodForm.name || 'Uploaded Product'}
                          brand={prodForm.brand || 'Save The Paws'}
                          unit={prodForm.variants[0]?.unit || prodForm.unit || '3 kgs'}
                          subCategory={prodForm.subCategory}
                          fallbackLabel={prodForm.brand || 'Product'}
                          interactiveDrag={true}
                          showHintBadge={true}
                          onShapeDetected={setDetectedMockupInfo}
                          containerClassName="h-32 w-32 rounded-xl border border-[#D4AF37]/35 shrink-0"
                        />
                        <div className="space-y-1.5 text-center sm:text-left">
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F4D57B]">
                              Live 3D Auto-Orbit Mockup
                            </p>
                            {detectedMockupInfo && (
                              <span
                                data-testid="detected-shape-badge"
                                className="rounded-md border border-[#E5B84B]/45 bg-[#E5B84B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#F4D57B]"
                              >
                                {MOCKUP_SHAPE_LABELS[detectedMockupInfo.shape]}
                                {detectedMockupInfo.detectedFromPhoto ? ' · Auto-Detected' : ''}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#CFC9BD] leading-relaxed">
                            {prodForm.backImage
                              ? 'Both Front and Back photos are mapped onto this rotating 3D model with automatic silhouette & size detection. Drag to inspect 360°.'
                              : 'Front photo is mapped onto this auto-detected 3D packaging model. Upload a Back photo above to wrap real rear artwork too.'}
                          </p>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="relative h-28 w-28 rounded-xl border border-[#D4AF37]/35 bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F6F2E8_74%,#ECE4D2_100%)] overflow-hidden flex items-center justify-center">
                            <img
                              src={prodForm.frontImage}
                              alt={prodForm.name || 'Front preview'}
                              className="h-full w-full object-contain p-2 mix-blend-multiply"
                            />
                            <span className="absolute bottom-1 left-1 rounded bg-[#09090B]/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#F4D57B]">
                              Front
                            </span>
                          </div>
                          {prodForm.backImage && (
                            <div className="relative h-28 w-28 rounded-xl border border-[#D4AF37]/25 bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F6F2E8_74%,#ECE4D2_100%)] overflow-hidden flex items-center justify-center">
                              <img
                                src={prodForm.backImage}
                                alt="Back preview"
                                className="h-full w-full object-contain p-2 mix-blend-multiply"
                              />
                              <span className="absolute bottom-1 left-1 rounded bg-[#09090B]/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#CFC9BD]">
                                Back
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="space-y-1.5 text-center sm:text-left">
                          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F4D57B]">
                              Standard 2D Photo Display
                            </p>
                            <span
                              data-testid="2d-mode-badge"
                              className="rounded-md border border-[#D4AF37]/35 bg-white/[0.06] px-2 py-0.5 text-[10px] font-semibold text-[#CFC9BD]"
                            >
                              3D Disabled
                            </span>
                          </div>
                          <p className="text-xs text-[#CFC9BD] leading-relaxed">
                            This product will appear as crisp 2D photos with hover-zoom and full-screen gallery view—no 3D packaging wrap applied.
                          </p>
                        </div>
                      </>
                    )}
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
