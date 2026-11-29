import { useEffect, useRef, useState } from 'react';
import { CLINIC_SERVICES, type ClinicService, type ServiceId } from './data/clinicData';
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
import { Header, type AppPage } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { ServicesCarouselSection } from './components/ServicesCarouselSection';
import { StorePreviewSection } from './components/StorePreviewSection';
import { AboutSection } from './components/AboutSection';
import { ReviewsBookSection } from './components/ReviewsBookSection';
import { ServicesPage } from './components/ServicesPage';
import { StorePage } from './components/StorePage';
import { BlogPage } from './components/BlogPage';
import { AdminPage } from './components/AdminPage';
import { BookingModal } from './components/BookingModal';
import { CartDrawer } from './components/CartDrawer';
import { PromoOfferPopup } from './components/PromoOfferPopup';
import { Footer } from './components/Footer';

const CART_STORAGE_KEY = 'save_the_paws_cart_v1';
const PRODUCTS_STORAGE_KEY = 'save_the_paws_products_v1';
const SERVICES_STORAGE_KEY = 'save_the_paws_services_v1';
const OFFERS_STORAGE_KEY = 'save_the_paws_offers_v1';
const DISMISSED_OFFER_KEY = 'stp_dismissed_offer_sig';

export default function App() {
  const [initialProductId, setInitialProductId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('product');
  });
  const [activePage, setActivePage] = useState<AppPage>(() => {
    if (typeof window !== 'undefined') {
      const paramId = new URLSearchParams(window.location.search).get('product');
      if (paramId) return 'store';
    }
    return 'home';
  });
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>('general-consultation');
  const [cartOpen, setCartOpen] = useState(false);
  const scrollTimerRef = useRef<number | null>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [products, setProducts] = useState<StoreProduct[]>(() => {
    try {
      const saved = window.localStorage.getItem(PRODUCTS_STORAGE_KEY);
      if (!saved) return STORE_PRODUCTS;
      const parsed = JSON.parse(saved) as StoreProduct[];
      return Array.isArray(parsed) && parsed.length > 0
        ? sanitizeStoredProducts(parsed, STORE_PRODUCTS)
        : STORE_PRODUCTS;
    } catch {
      return STORE_PRODUCTS;
    }
  });

  const [services, setServices] = useState<ClinicService[]>(() => {
    try {
      const saved = window.localStorage.getItem(SERVICES_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as ClinicService[]) : CLINIC_SERVICES;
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

  const [activeOfferFilterId, setActiveOfferFilterId] = useState<string | null>(null);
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
    try {
      window.localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    } catch {
      // ignore
    }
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
    if (offers.length === 0) return;
    const timer = window.setInterval(() => setOfferClockMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [offers.length]);

  const { itemCount } = calculateCartTotals(cartItems);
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
    handleNavigatePage('store');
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

  const handleNavigatePage = (page: AppPage, sectionId?: string, productId?: string) => {
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = null;
    }
    if (page === 'store' && productId) {
      setInitialProductId(productId);
    }
    setActivePage(page);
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

  const handleOpenBooking = (serviceId: ServiceId = 'general-consultation') => {
    setSelectedServiceId(serviceId);
    setBookingModalOpen(true);
  };

  const handleAddToCart = (product: StoreProduct) => {
    setCartItems((prev) => addToCart(prev, product));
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
        />

        {activePage === 'home' && (
          <main className="flex-1">
            <HeroSection
              onBookAppointment={() => handleOpenBooking('general-consultation')}
              onBrowseProducts={() => handleNavigatePage('store')}
            />

            <ServicesCarouselSection
              onBookService={(serviceId) => handleOpenBooking(serviceId)}
              onViewServices={() => handleNavigatePage('services')}
            />

            <StorePreviewSection
              products={products}
              offers={offers}
              onAddToCart={handleAddToCart}
              onOpenStore={(productId) => handleNavigatePage('store', undefined, productId)}
            />

            <AboutSection />

            <ReviewsBookSection />
          </main>
        )}

        {activePage === 'services' && (
          <ServicesPage
            services={services}
            onBackHome={() => handleNavigatePage('home', 'services')}
            onBookService={(serviceId) => handleOpenBooking(serviceId)}
            onOpenStore={() => handleNavigatePage('store')}
          />
        )}

        {activePage === 'store' && (
          <StorePage
            products={products}
            offers={offers}
            activeOfferFilterId={activeOfferFilterId}
            onClearOfferFilter={() => setActiveOfferFilterId(null)}
            initialProductId={initialProductId}
            onClearInitialProduct={() => setInitialProductId(null)}
            onBackHome={() => handleNavigatePage('home', 'store')}
            onAddToCart={handleAddToCart}
            cartCount={itemCount}
            onOpenCart={() => setCartOpen(true)}
          />
        )}

        {activePage === 'blog' && (
          <BlogPage
            onBackHome={() => handleNavigatePage('home', 'top')}
            onBookService={() => handleOpenBooking('general-consultation')}
          />
        )}

        {activePage === 'admin' && (
          <AdminPage
            products={products}
            onUpdateProducts={setProducts}
            services={services}
            onUpdateServices={setServices}
            offers={offers}
            onUpdateOffers={setOffers}
            onBackHome={() => handleNavigatePage('home', 'top')}
          />
        )}

        {activePage !== 'admin' && <Footer onNavigatePage={handleNavigatePage} />}
      </div>

      <PromoOfferPopup
        offer={popupOffer}
        products={products}
        isOpen={isPromoPopupOpen}
        onClose={handleDismissPromoPopup}
        onShopOffer={handleShopOfferFromPopup}
      />

      <BookingModal
        isOpen={bookingModalOpen}
        initialServiceId={selectedServiceId}
        onClose={() => setBookingModalOpen(false)}
      />

      <CartDrawer
        isOpen={cartOpen}
        items={cartItems}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
        onBrowseStore={() => handleNavigatePage('store')}
      />
    </>
  );
}
