import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { CLINIC_SERVICES, type ClinicService, type ServiceId } from './data/clinicData';
import { DEFAULT_COUPONS, type CouponCode } from './data/promotions';
import { STORE_PRODUCTS, type StoreProduct } from './data/storeData';
import {
  addToCart,
  calculateCartTotals,
  removeFromCart,
  sanitizeStoredProducts,
  updateCartQuantity,
  type CartItem,
} from './utils/cart';
import { applyDocumentSeo, DEFAULT_SITE_SEO } from './utils/seo';
import {
  createDefaultOffers,
  getOfferDismissSignature,
  sanitizeStoredOffers,
  selectPopupOffer,
  type DiscountOffer,
} from './utils/offers';
import {
  sanitizeStoredCart,
  sanitizeStoredCoupons,
  sanitizeStoredServices,
} from './utils/storage';
import {
  computeDeletedDefaultIds,
  loadProductsFromIndexedDb,
  mergeMissingDefaultProducts,
  resolvePersistedProducts,
  saveProductsToIndexedDb,
} from './utils/productStorage';
import {
  mergeFirestoreCoupons,
  mergeFirestoreOffers,
  mergeFirestoreProducts,
  mergeFirestoreServices,
} from './utils/firebaseModels';
import {
  getOrCreateCustomerProfile,
  saveCustomerProfileDetails,
  subscribePublicStoreData,
} from './utils/firebaseStoreSync';
import {
  formatAuthErrorMessage,
  type CustomerSessionUser,
  type PendingAuthAction,
} from './utils/customerAuth';
import { getPathForPage, resolvePageFromLocation } from './utils/routing';
import { Header, type AppPage } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ServicesCarouselSection } from './components/ServicesCarouselSection';
import { StorePreviewSection } from './components/StorePreviewSection';
import { AboutSection } from './components/AboutSection';
import { ReviewsBookSection } from './components/ReviewsBookSection';
import { Footer } from './components/Footer';

const ServicesPage = lazy(() =>
  import('./components/ServicesPage').then((m) => ({ default: m.ServicesPage }))
);
const StorePage = lazy(() =>
  import('./components/StorePage').then((m) => ({ default: m.StorePage }))
);
const BlogPage = lazy(() =>
  import('./components/BlogPage').then((m) => ({ default: m.BlogPage }))
);
const AdminPage = lazy(() =>
  import('./components/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const BookingModal = lazy(() =>
  import('./components/BookingModal').then((m) => ({ default: m.BookingModal }))
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer }))
);
const PromoOfferPopup = lazy(() =>
  import('./components/PromoOfferPopup').then((m) => ({ default: m.PromoOfferPopup }))
);
const CustomerAuthModal = lazy(() =>
  import('./components/CustomerAuthModal').then((m) => ({ default: m.CustomerAuthModal }))
);
const CustomerAccountDrawer = lazy(() =>
  import('./components/CustomerAccountDrawer').then((m) => ({ default: m.CustomerAccountDrawer }))
);

const PageLoadingFallback = () => (
  <div className="flex-1 min-h-[60vh] bg-[#09090B] flex items-center justify-center">
    <div className="h-7 w-7 rounded-full border-2 border-[#D4AF37]/30 border-t-[#E5B84B] animate-spin" />
  </div>
);

const CART_STORAGE_KEY = 'save_the_paws_cart_v1';
const PRODUCTS_STORAGE_KEY = 'save_the_paws_products_v1';
const PRODUCTS_META_KEY = 'save_the_paws_products_meta_v1';
const DELETED_DEFAULT_PRODUCTS_KEY = 'save_the_paws_deleted_product_ids_v1';
const SERVICES_STORAGE_KEY = 'save_the_paws_services_v1';
const OFFERS_STORAGE_KEY = 'save_the_paws_offers_v1';
const COUPONS_STORAGE_KEY = 'save_the_paws_coupons_v1';
const DISMISSED_OFFER_KEY = 'stp_dismissed_offer_sig';

function readDeletedDefaultProductIds(): string[] {
  try {
    const raw = window.localStorage.getItem(DELETED_DEFAULT_PRODUCTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [initialProductId, setInitialProductId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('product');
  });
  const [activePage, setActivePage] = useState<AppPage>(() => {
    if (typeof window !== 'undefined') {
      return resolvePageFromLocation(window.location.pathname, window.location.search);
    }
    return 'home';
  });
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>('general-consultation');
  const [cartOpen, setCartOpen] = useState(false);
  const scrollTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Customer Google Sign-In state (Option 2: required before Booking or Add to Cart)
  const [customerUser, setCustomerUser] = useState<CustomerSessionUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingAuthAction, setPendingAuthAction] = useState<PendingAuthAction | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [accountDrawerOpen, setAccountDrawerOpen] = useState(false);
  const [authToast, setAuthToast] = useState('');

  type FirebaseAuthBundle = {
    auth: typeof import('./firebaseAuth').auth;
    googleProvider: typeof import('./firebaseAuth').googleProvider;
    signInWithPopup: typeof import('firebase/auth').signInWithPopup;
    signOut: typeof import('firebase/auth').signOut;
  };
  const authBundleRef = useRef<FirebaseAuthBundle | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      return saved ? sanitizeStoredCart(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });

  const productsUserEditedRef = useRef(false);
  const productsNeedsPersistRef = useRef(false);
  const productsHydratedRef = useRef(false);
  const deletedDefaultIdsRef = useRef<string[]>(
    typeof window !== 'undefined' ? readDeletedDefaultProductIds() : []
  );

  const [products, setProductsState] = useState<StoreProduct[]>(() => {
    try {
      const saved = window.localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (!saved) return STORE_PRODUCTS;
      const parsed = JSON.parse(saved) as StoreProduct[];
      if (!Array.isArray(parsed) || parsed.length === 0) return STORE_PRODUCTS;
      const sanitized = sanitizeStoredProducts(parsed, STORE_PRODUCTS);
      const merged = mergeMissingDefaultProducts(
        sanitized,
        STORE_PRODUCTS,
        deletedDefaultIdsRef.current
      );
      if (merged.length > sanitized.length) {
        // Mark for persistence once IndexedDB hydration completes so stale snapshots self-heal
        productsNeedsPersistRef.current = true;
      }
      return merged;
    } catch {
      return STORE_PRODUCTS;
    }
  });

  const setProducts = useCallback(
    (next: StoreProduct[] | ((prev: StoreProduct[]) => StoreProduct[])) => {
      productsUserEditedRef.current = true;
      productsNeedsPersistRef.current = true;
      setProductsState((prev) => {
        const resolvedNext = typeof next === 'function' ? next(prev) : next;
        const nextDeleted = computeDeletedDefaultIds(
          prev,
          resolvedNext,
          STORE_PRODUCTS,
          deletedDefaultIdsRef.current
        );
        deletedDefaultIdsRef.current = nextDeleted;
        try {
          window.localStorage.setItem(
            DELETED_DEFAULT_PRODUCTS_KEY,
            JSON.stringify(nextDeleted)
          );
        } catch {
          // ignore storage quota errors
        }
        return resolvedNext;
      });
    },
    []
  );

  const [services, setServices] = useState<ClinicService[]>(() => {
    try {
      const saved = window.localStorage.getItem(SERVICES_STORAGE_KEY);
      return saved ? sanitizeStoredServices(JSON.parse(saved), CLINIC_SERVICES) : CLINIC_SERVICES;
    } catch {
      return CLINIC_SERVICES;
    }
  });

  const [offers, setOffers] = useState<DiscountOffer[]>(() => {
    try {
      const saved = window.localStorage.getItem(OFFERS_STORAGE_KEY);
      if (!saved) return createDefaultOffers();
      return sanitizeStoredOffers(JSON.parse(saved));
    } catch {
      return createDefaultOffers();
    }
  });

  const [coupons, setCoupons] = useState<CouponCode[]>(() => {
    try {
      const saved = window.localStorage.getItem(COUPONS_STORAGE_KEY);
      if (!saved) return DEFAULT_COUPONS;
      return sanitizeStoredCoupons(JSON.parse(saved), DEFAULT_COUPONS);
    } catch {
      return DEFAULT_COUPONS;
    }
  });

  const [activeOfferFilterId, setActiveOfferFilterId] = useState<string | null>(null);
  const [initialBrandFilter, setInitialBrandFilter] = useState<string | null>(null);
  const [dismissedOfferSig, setDismissedOfferSig] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(DISMISSED_OFFER_KEY) || '';
    } catch {
      return '';
    }
  });
  const [offerClockMs, setOfferClockMs] = useState(() => Date.now());

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // ignore
    }
  }, [cartItems]);

  useEffect(() => {
    let cancelled = false;
    void loadProductsFromIndexedDb().then((idbEnvelope) => {
      if (cancelled || productsUserEditedRef.current) {
        productsHydratedRef.current = true;
        return;
      }
      productsHydratedRef.current = true;

      if (!idbEnvelope) {
        if (productsNeedsPersistRef.current) {
          setProductsState((prev) => [...prev]);
        }
        return;
      }

      let localProducts: StoreProduct[] | null = null;
      let localUpdatedAt = 0;
      try {
        const rawLocal = window.localStorage.getItem(PRODUCTS_STORAGE_KEY);
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal) as StoreProduct[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            localProducts = parsed;
          }
        }
        const rawMeta = window.localStorage.getItem(PRODUCTS_META_KEY);
        if (rawMeta) {
          const meta = JSON.parse(rawMeta) as { updatedAt?: number };
          if (typeof meta?.updatedAt === 'number') {
            localUpdatedAt = meta.updatedAt;
          }
        }
      } catch {
        // Ignore storage read errors
      }

      const resolved = resolvePersistedProducts(
        localProducts,
        idbEnvelope.products,
        STORE_PRODUCTS,
        localUpdatedAt,
        idbEnvelope.updatedAt,
        deletedDefaultIdsRef.current
      );
      if (
        resolved.length > idbEnvelope.products.length ||
        (localProducts && resolved.length > localProducts.length)
      ) {
        productsNeedsPersistRef.current = true;
      }
      setProductsState(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!productsNeedsPersistRef.current) return;
    if (!productsHydratedRef.current && !productsUserEditedRef.current) return;
    productsNeedsPersistRef.current = false;
    const updatedAt = Date.now();
    try {
      window.localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
      window.localStorage.setItem(PRODUCTS_META_KEY, JSON.stringify({ updatedAt }));
    } catch {
      // localStorage 5MB quota exceeded — IndexedDB below preserves full catalog safely
    }
    void saveProductsToIndexedDb(products, updatedAt);
  }, [products]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SERVICES_STORAGE_KEY, JSON.stringify(services));
    } catch {
      // ignore
    }
  }, [services]);

  useEffect(() => {
    try {
      window.localStorage.setItem(OFFERS_STORAGE_KEY, JSON.stringify(offers));
    } catch {
      // ignore
    }
  }, [offers]);

  useEffect(() => {
    try {
      window.localStorage.setItem(COUPONS_STORAGE_KEY, JSON.stringify(coupons));
    } catch {
      // ignore
    }
  }, [coupons]);

  useEffect(() => {
    const unsubscribe = subscribePublicStoreData({
      onProducts: (remoteDocs) => {
        if (remoteDocs.length === 0) return;
        const merged = mergeFirestoreProducts(STORE_PRODUCTS, remoteDocs);
        productsNeedsPersistRef.current = true;
        setProductsState(merged);
      },
      onServices: (remoteDocs) => {
        if (remoteDocs.length === 0) return;
        setServices(mergeFirestoreServices(CLINIC_SERVICES, remoteDocs));
      },
      onOffers: (remoteDocs, hasSnapshot) => {
        if (!hasSnapshot || remoteDocs.length === 0) return;
        setOffers(
          sanitizeStoredOffers(mergeFirestoreOffers(createDefaultOffers(), remoteDocs, hasSnapshot))
        );
      },
      onCoupons: (remoteDocs, hasSnapshot) => {
        if (!hasSnapshot || remoteDocs.length === 0) return;
        setCoupons(
          sanitizeStoredCoupons(
            mergeFirestoreCoupons(DEFAULT_COUPONS, remoteDocs, hasSnapshot),
            DEFAULT_COUPONS
          )
        );
      },
    });
    return () => unsubscribe();
  }, []);

  // Load Firebase Auth lazily after mount and sync verified Google customer sessions
  useEffect(() => {
    let active = true;
    let unsubAuth: (() => void) | null = null;

    void Promise.all([import('./firebaseAuth'), import('firebase/auth')]).then(
      ([localAuth, fbAuth]) => {
        if (!active) return;
        authBundleRef.current = {
          auth: localAuth.auth,
          googleProvider: localAuth.googleProvider,
          signInWithPopup: fbAuth.signInWithPopup,
          signOut: fbAuth.signOut,
        };

        unsubAuth = fbAuth.onAuthStateChanged(localAuth.auth, (fbUser) => {
          if (!active) return;
          if (fbUser && fbUser.email && fbUser.emailVerified) {
            const baseUser: CustomerSessionUser = {
              uid: fbUser.uid,
              displayName: fbUser.displayName?.trim() || fbUser.email.split('@')[0] || 'Pet Parent',
              email: fbUser.email.trim().toLowerCase(),
              photoURL: fbUser.photoURL ?? null,
              emailVerified: true,
            };
            setCustomerUser((prev) =>
              prev && prev.uid === baseUser.uid ? { ...baseUser, phone: prev.phone } : baseUser
            );

            void getOrCreateCustomerProfile(fbUser).then((profile) => {
              if (!active || !profile) return;
              setCustomerUser((prev) => {
                if (!prev || prev.uid !== fbUser.uid) return prev;
                return {
                  ...prev,
                  displayName: profile.displayName || prev.displayName,
                  phone: profile.phone || prev.phone,
                };
              });
            });
          } else {
            setCustomerUser(null);
          }
        });
      }
    );

    return () => {
      active = false;
      unsubAuth?.();
    };
  }, []);

  const showBriefToast = useCallback((message: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setAuthToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setAuthToast('');
    }, 3200);
  }, []);

  useEffect(() => {
    if (offers.length === 0) return;
    const timer = window.setInterval(() => setOfferClockMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [offers.length]);

  const { itemCount } = calculateCartTotals(cartItems, '', coupons, 'pickup');
  const popupOffer = selectPopupOffer(offers, offerClockMs);
  const isPromoPopupOpen =
    activePage === 'home' &&
    popupOffer !== null &&
    getOfferDismissSignature(popupOffer) !== dismissedOfferSig;

  const handleDismissPromoPopup = () => {
    if (!popupOffer) return;
    const sig = getOfferDismissSignature(popupOffer);
    setDismissedOfferSig(sig);
    try {
      window.sessionStorage.setItem(DISMISSED_OFFER_KEY, sig);
    } catch {
      // ignore
    }
  };

  const handleShopOfferFromPopup = (offer: DiscountOffer) => {
    handleDismissPromoPopup();
    setActiveOfferFilterId(offer.id);
    handleNavigatePage('store', undefined, undefined, true);
  };

  useEffect(() => {
    if (activePage === 'store') return;

    if (typeof window !== 'undefined' && window.location.search.includes('product=')) {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history.replaceState(null, '', cleanUrl);
    }

    if (activePage === 'services') {
      applyDocumentSeo({
        title: 'Veterinary Services, Grooming & Boarding | Save The Paws',
        description:
          'Book vet consultations, puppy and kitten vaccinations, deworming, herbal grooming, sterile surgery, and pet boarding in Santoshpur, Kolkata.',
        jsonLd: null,
      });
    } else if (activePage === 'blog') {
      applyDocumentSeo({
        title: 'Pet Care Blog & Vet Nutrition Guides | Save The Paws',
        description:
          'Veterinarian-backed puppy nutrition guides, vaccination calendars, feline care articles, and wellness advice from Save The Paws Kolkata.',
        jsonLd: null,
      });
    } else if (activePage === 'admin') {
      applyDocumentSeo({
        title: 'Admin Portal | Save The Paws',
        description:
          'Restricted management portal for Save The Paws Megastore products, variants, SEO metadata, and clinic services.',
        jsonLd: null,
      });
    } else {
      applyDocumentSeo({
        title: DEFAULT_SITE_SEO.title,
        description: DEFAULT_SITE_SEO.description,
        jsonLd: null,
      });
    }
  }, [activePage]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const nextPage = resolvePageFromLocation(window.location.pathname, window.location.search);
      const paramId = new URLSearchParams(window.location.search).get('product');
      setInitialProductId(paramId);
      setActivePage(nextPage);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleNavigatePage = (
    page: AppPage,
    sectionId?: string,
    productId?: string,
    preserveOfferFilter = false
  ) => {
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (page === 'store' && !preserveOfferFilter) {
      setActiveOfferFilterId(null);
    }
    if (page === 'store' && productId) {
      setInitialProductId(productId);
    }
    setActivePage(page);
    if (typeof window !== 'undefined') {
      const targetPath = getPathForPage(page);
      const targetSearch =
        page === 'store' && productId ? `?product=${encodeURIComponent(productId)}` : '';
      const nextUrl = `${targetPath}${targetSearch}`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== nextUrl) {
        window.history.pushState(null, '', nextUrl);
      }
    }
    if (page === 'home' && sectionId) {
      scrollTimerRef.current = window.setTimeout(() => {
        scrollTimerRef.current = null;
        if (sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          const target = document.getElementById(sectionId);
          target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const openSignInPrompt = useCallback((action: PendingAuthAction) => {
    setPendingAuthAction(action);
    setAuthError('');
    setAuthModalOpen(true);
  }, []);

  const handleContinueWithGoogle = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError('');

    try {
      let bundle = authBundleRef.current;
      if (!bundle) {
        const [localAuth, fbAuth] = await Promise.all([
          import('./firebaseAuth'),
          import('firebase/auth'),
        ]);
        bundle = {
          auth: localAuth.auth,
          googleProvider: localAuth.googleProvider,
          signInWithPopup: fbAuth.signInWithPopup,
          signOut: fbAuth.signOut,
        };
        authBundleRef.current = bundle;
      }

      const credential = await bundle.signInWithPopup(bundle.auth, bundle.googleProvider);
      const fbUser = credential.user;
      if (!fbUser.email || !fbUser.emailVerified) {
        await bundle.signOut(bundle.auth);
        setAuthError('Please sign in with a verified Google account to continue.');
        setIsSigningIn(false);
        return;
      }

      const nextUser: CustomerSessionUser = {
        uid: fbUser.uid,
        displayName: fbUser.displayName?.trim() || fbUser.email.split('@')[0] || 'Pet Parent',
        email: fbUser.email.trim().toLowerCase(),
        photoURL: fbUser.photoURL ?? null,
        emailVerified: true,
      };
      setCustomerUser((prev) =>
        prev && prev.uid === nextUser.uid ? { ...nextUser, phone: prev.phone } : nextUser
      );

      const actionToReplay = pendingAuthAction;
      setAuthModalOpen(false);
      setPendingAuthAction(null);
      setIsSigningIn(false);

      // Hydrate saved profile details in the background
      void getOrCreateCustomerProfile(fbUser).then((profile) => {
        if (!profile) return;
        setCustomerUser((prev) => {
          if (!prev || prev.uid !== fbUser.uid) return prev;
          return {
            ...prev,
            displayName: profile.displayName || prev.displayName,
            phone: profile.phone || prev.phone,
          };
        });
      });

      // Automatically complete the customer's interrupted action
      if (actionToReplay?.type === 'book-service') {
        setSelectedServiceId(actionToReplay.serviceId);
        setBookingModalOpen(true);
      } else if (actionToReplay?.type === 'add-to-cart') {
        setCartItems((prev) => addToCart(prev, actionToReplay.product));
        showBriefToast(`Added ${actionToReplay.product.name} to your cart`);
      } else if (actionToReplay?.type === 'open-cart') {
        setCartOpen(true);
      } else {
        showBriefToast(`Welcome, ${nextUser.displayName.split(' ')[0]}!`);
      }
    } catch (error) {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      setAuthError(formatAuthErrorMessage(error, ua));
      setIsSigningIn(false);
    }
  };

  const handleCustomerSignOut = async () => {
    setAccountDrawerOpen(false);
    try {
      const bundle = authBundleRef.current;
      if (bundle) {
        await bundle.signOut(bundle.auth);
      }
    } catch {
      // Ignore sign-out errors
    } finally {
      setCustomerUser(null);
    }
  };

  const handleSaveCustomerPhone = async (phone: string, displayName: string) => {
    if (!customerUser) return;
    setCustomerUser((prev) => (prev ? { ...prev, phone, displayName: displayName || prev.displayName } : prev));
    await saveCustomerProfileDetails({
      uid: customerUser.uid,
      email: customerUser.email,
      displayName: displayName || customerUser.displayName,
      phone,
    });
  };

  const handleProfileDetailsUsed = useCallback(
    (name: string, phone: string) => {
      if (!customerUser) return;
      const cleanPhone = phone.replace(/\D/g, '').slice(0, 10);
      const cleanName = name.trim() || customerUser.displayName;
      if (cleanPhone.length === 10 && cleanPhone !== customerUser.phone) {
        setCustomerUser((prev) => (prev ? { ...prev, phone: cleanPhone } : prev));
      }
      void saveCustomerProfileDetails({
        uid: customerUser.uid,
        email: customerUser.email,
        displayName: cleanName,
        phone: cleanPhone.length === 10 ? cleanPhone : customerUser.phone,
      });
    },
    [customerUser]
  );

  const handleOpenBooking = (serviceId: ServiceId = 'general-consultation') => {
    if (!customerUser) {
      const matched = services.find((s) => s.id === serviceId);
      openSignInPrompt({
        type: 'book-service',
        serviceId,
        serviceName: matched?.name,
      });
      return;
    }
    setSelectedServiceId(serviceId);
    setBookingModalOpen(true);
  };

  const handleAddToCart = (product: StoreProduct): boolean => {
    if (!customerUser) {
      openSignInPrompt({
        type: 'add-to-cart',
        product,
      });
      return false;
    }
    setCartItems((prev) => addToCart(prev, product));
    return true;
  };

  const handleUpdateCartQuantity = (productId: string, delta: number) => {
    setCartItems((prev) => updateCartQuantity(prev, productId, delta));
  };

  const handleRemoveCartItem = (productId: string) => {
    setCartItems((prev) => removeFromCart(prev, productId));
  };

  const handleClearCart = () => {
    setCartItems([]);
  };

  const handleClearOfferFilter = useCallback(() => {
    setActiveOfferFilterId(null);
  }, []);

  const handleClearInitialProduct = useCallback(() => {
    setInitialProductId(null);
  }, []);

  const handleClearInitialBrand = useCallback(() => {
    setInitialBrandFilter(null);
  }, []);

  const handleSelectBrandFromHero = (brandName: string) => {
    const hasStockedMatch = products.some(
      (p) => p.brand.toLowerCase() === brandName.toLowerCase()
    );
    setInitialBrandFilter(hasStockedMatch ? brandName : null);
    handleNavigatePage('store');
  };

  return (
    <>
      <div
        id="app-desktop-frame"
        className="min-h-screen flex flex-col bg-[#09090B] text-[#F5EFE6] overflow-x-clip"
      >
        <Header
          activePage={activePage}
          onNavigatePage={handleNavigatePage}
          cartCount={itemCount}
          onOpenCart={() => setCartOpen(true)}
          customerUser={customerUser}
          onOpenSignIn={() => openSignInPrompt({ type: 'sign-in' })}
          onOpenAccount={() => setAccountDrawerOpen(true)}
        />

        {activePage === 'home' && (
          <main className="flex-1">
            <HeroSection
              onBookAppointment={() => handleOpenBooking('general-consultation')}
              onBrowseProducts={() => handleNavigatePage('store')}
              onSelectBrand={handleSelectBrandFromHero}
            />

            <ServicesCarouselSection
              services={services}
              onBookService={(serviceId) => handleOpenBooking(serviceId)}
              onViewServices={() => handleNavigatePage('services')}
            />

            <StorePreviewSection
              products={products}
              offers={offers}
              nowMs={offerClockMs}
              onAddToCart={handleAddToCart}
              onOpenStore={(productId) => handleNavigatePage('store', undefined, productId)}
            />

            <AboutSection />

            <ReviewsBookSection />
          </main>
        )}

        {activePage === 'services' && (
          <Suspense fallback={<PageLoadingFallback />}>
            <ServicesPage
              services={services}
              onBackHome={() => handleNavigatePage('home', 'services')}
              onBookService={(serviceId) => handleOpenBooking(serviceId)}
              onOpenStore={() => handleNavigatePage('store')}
            />
          </Suspense>
        )}

        {activePage === 'store' && (
          <Suspense fallback={<PageLoadingFallback />}>
            <StorePage
              products={products}
              offers={offers}
              activeOfferFilterId={activeOfferFilterId}
              onClearOfferFilter={handleClearOfferFilter}
              initialProductId={initialProductId}
              onClearInitialProduct={handleClearInitialProduct}
              initialBrand={initialBrandFilter}
              onClearInitialBrand={handleClearInitialBrand}
              onBackHome={() => handleNavigatePage('home', 'store')}
              onAddToCart={handleAddToCart}
              cartCount={itemCount}
              onOpenCart={() => setCartOpen(true)}
            />
          </Suspense>
        )}

        {activePage === 'blog' && (
          <Suspense fallback={<PageLoadingFallback />}>
            <BlogPage
              onBackHome={() => handleNavigatePage('home', 'top')}
              onBookService={() => handleOpenBooking('general-consultation')}
            />
          </Suspense>
        )}

        {activePage === 'admin' && (
          <Suspense fallback={<PageLoadingFallback />}>
            <AdminPage
              products={products}
              onUpdateProducts={setProducts}
              services={services}
              onUpdateServices={setServices}
              offers={offers}
              onUpdateOffers={setOffers}
              coupons={coupons}
              onUpdateCoupons={setCoupons}
              onBackHome={() => handleNavigatePage('home', 'top')}
            />
          </Suspense>
        )}

        {activePage !== 'admin' && <Footer onNavigatePage={handleNavigatePage} />}
      </div>

      {isPromoPopupOpen && (
        <Suspense fallback={null}>
          <PromoOfferPopup
            offer={popupOffer}
            products={products}
            isOpen={isPromoPopupOpen}
            onClose={handleDismissPromoPopup}
            onShopOffer={handleShopOfferFromPopup}
          />
        </Suspense>
      )}

      {bookingModalOpen && (
        <Suspense fallback={null}>
          <BookingModal
            isOpen={bookingModalOpen}
            initialServiceId={selectedServiceId}
            services={services}
            customerUser={customerUser}
            onProfileDetailsUsed={handleProfileDetailsUsed}
            onRequireSignIn={() => {
              setBookingModalOpen(false);
              const matched = services.find((s) => s.id === selectedServiceId);
              openSignInPrompt({
                type: 'book-service',
                serviceId: selectedServiceId,
                serviceName: matched?.name,
              });
            }}
            onClose={() => setBookingModalOpen(false)}
          />
        </Suspense>
      )}

      {cartOpen && (
        <Suspense fallback={null}>
          <CartDrawer
            isOpen={cartOpen}
            items={cartItems}
            coupons={coupons}
            customerUser={customerUser}
            onProfileDetailsUsed={handleProfileDetailsUsed}
            onRequireSignIn={() => {
              setCartOpen(false);
              openSignInPrompt({ type: 'open-cart' });
            }}
            onClose={() => setCartOpen(false)}
            onUpdateQuantity={handleUpdateCartQuantity}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={handleClearCart}
            onBrowseStore={() => handleNavigatePage('store')}
          />
        </Suspense>
      )}

      {authModalOpen && (
        <Suspense fallback={null}>
          <CustomerAuthModal
            isOpen={authModalOpen}
            pendingAction={pendingAuthAction}
            isSigningIn={isSigningIn}
            errorMessage={authError}
            onContinueWithGoogle={() => void handleContinueWithGoogle()}
            onClose={() => {
              if (!isSigningIn) {
                setAuthModalOpen(false);
                setAuthError('');
              }
            }}
          />
        </Suspense>
      )}

      {accountDrawerOpen && customerUser && (
        <Suspense fallback={null}>
          <CustomerAccountDrawer
            isOpen={accountDrawerOpen}
            user={customerUser}
            onClose={() => setAccountDrawerOpen(false)}
            onSignOut={() => void handleCustomerSignOut()}
            onSavePhone={handleSaveCustomerPhone}
            onBookAppointment={() => handleOpenBooking('general-consultation')}
            onBrowseStore={() => handleNavigatePage('store')}
          />
        </Suspense>
      )}

      {authToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[#D4AF37]/55 bg-[#121218]/95 px-4 py-2 text-xs font-semibold text-[#F4D57B] shadow-[0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-md"
        >
          {authToast}
        </div>
      )}
    </>
  );
}
