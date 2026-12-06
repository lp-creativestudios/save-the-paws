import {
  SUB_CATEGORIES,
  type LifeStage,
  type PetCategory,
  type StoreProduct,
  type SubCategory,
} from '../data/storeData';
import { DEFAULT_COUPONS, type CouponCode } from '../data/promotions';
import { sanitizeImageUrl } from './storage';

export type FulfillmentMethod = 'delivery' | 'pickup';

export interface CartItem {
  product: StoreProduct;
  quantity: number;
}

export type SortOrder = 'featured' | 'price-asc' | 'price-desc' | 'rating';

export interface ProductFilterOptions {
  petCategory: PetCategory | 'all';
  subCategory: SubCategory | 'all';
  selectedBrands: string[];
  lifeStage: LifeStage | 'all';
  searchQuery: string;
  sortBy: SortOrder;
}

export interface CartTotals {
  itemCount: number;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  total: number;
  freeDeliveryThreshold: number;
  remainingForFreeDelivery: number;
  appliedPromo?: string;
  promoError?: string;
}

export const FREE_DELIVERY_THRESHOLD = 999;
export const STANDARD_DELIVERY_FEE = 60;

export function addToCart(items: CartItem[], product: StoreProduct): CartItem[] {
  const existingIndex = items.findIndex((item) => item.product.id === product.id);
  if (existingIndex === -1) {
    return [...items, { product, quantity: 1 }];
  }
  return items.map((item, idx) =>
    idx === existingIndex ? { ...item, quantity: item.quantity + 1 } : item
  );
}

export function updateCartQuantity(
  items: CartItem[],
  productId: string,
  delta: number
): CartItem[] {
  return items
    .map((item) =>
      item.product.id === productId
        ? { ...item, quantity: item.quantity + delta }
        : item
    )
    .filter((item) => item.quantity > 0);
}

export function removeFromCart(items: CartItem[], productId: string): CartItem[] {
  return items.filter((item) => item.product.id !== productId);
}

export function calculateCartTotals(
  items: CartItem[],
  rawPromoCode = '',
  coupons: CouponCode[] = DEFAULT_COUPONS,
  fulfillment: FulfillmentMethod = 'delivery'
): CartTotals {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = items.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  let baseDeliveryFee =
    fulfillment === 'pickup' || subtotal === 0 || subtotal >= FREE_DELIVERY_THRESHOLD
      ? 0
      : STANDARD_DELIVERY_FEE;

  const code = rawPromoCode.trim().toUpperCase();
  let discountAmount = 0;
  let appliedPromo: string | undefined;
  let promoError: string | undefined;

  if (code && subtotal > 0) {
    const matchedCoupon = coupons.find(
      (c) => c.code.trim().toUpperCase() === code
    );
    if (!matchedCoupon || !matchedCoupon.active) {
      promoError = !matchedCoupon
        ? 'Invalid coupon code. Try an active code from Save The Paws'
        : `Coupon ${matchedCoupon.code} is currently inactive`;
    } else if (subtotal < matchedCoupon.minSubtotal) {
      promoError = `Minimum subtotal of ₹${matchedCoupon.minSubtotal} required for ${matchedCoupon.code}`;
    } else if (matchedCoupon.discountType === 'percent') {
      discountAmount = Math.round(subtotal * (matchedCoupon.value / 100));
      appliedPromo = `${matchedCoupon.code} (${matchedCoupon.value}% Off)`;
    } else if (matchedCoupon.discountType === 'flat') {
      discountAmount = Math.min(subtotal, matchedCoupon.value);
      appliedPromo = `${matchedCoupon.code} (₹${matchedCoupon.value} Off)`;
    } else if (matchedCoupon.discountType === 'free-delivery') {
      baseDeliveryFee = 0;
      appliedPromo = `${matchedCoupon.code} (Free Delivery)`;
    }
  }

  const deliveryFee = baseDeliveryFee;
  const total = Math.max(0, subtotal - discountAmount + deliveryFee);
  const remainingForFreeDelivery =
    fulfillment === 'pickup'
      ? 0
      : subtotal === 0
        ? FREE_DELIVERY_THRESHOLD
        : Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);

  return {
    itemCount,
    subtotal,
    deliveryFee,
    discountAmount,
    total,
    freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD,
    remainingForFreeDelivery,
    appliedPromo,
    promoError,
  };
}

export function filterProducts(
  products: StoreProduct[],
  options: ProductFilterOptions
): StoreProduct[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = products.filter((product) => {
    if (
      options.petCategory !== 'all' &&
      product.petCategory !== options.petCategory
    ) {
      return false;
    }
    if (
      options.subCategory !== 'all' &&
      product.subCategory !== options.subCategory
    ) {
      return false;
    }
    if (
      options.selectedBrands.length > 0 &&
      !options.selectedBrands.includes(product.brand)
    ) {
      return false;
    }
    if (
      options.lifeStage !== 'all' &&
      product.lifeStage !== options.lifeStage &&
      product.lifeStage !== 'all'
    ) {
      return false;
    }
    if (query.length > 0) {
      const searchable = `${product.name} ${product.brand} ${product.subCategory} ${product.description}`.toLowerCase();
      if (!searchable.includes(query)) {
        return false;
      }
    }
    return true;
  });

  if (options.sortBy === 'price-asc') {
    return [...filtered].sort((a, b) => a.price - b.price);
  }
  if (options.sortBy === 'price-desc') {
    return [...filtered].sort((a, b) => b.price - a.price);
  }
  if (options.sortBy === 'rating') {
    return [...filtered].sort((a, b) => b.rating - a.rating);
  }
  return [...filtered].sort(
    (a, b) => Number(b.featured) - Number(a.featured)
  );
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function resolveProductForVariant(
  product: StoreProduct,
  variantId?: string
): StoreProduct {
  const variants = product.variants;
  if (!variants || variants.length === 0) {
    return product;
  }
  const active =
    (variantId ? variants.find((v) => v.id === variantId) : undefined) ??
    variants[0];

  const resolvedId =
    variants.length > 1 ? `${product.id}::${active.id}` : product.id;

  return {
    ...product,
    id: resolvedId,
    unit: active.unit,
    price: active.price,
    originalPrice: active.originalPrice,
    image: active.image || product.image,
  };
}

const WET_FOOD_PATTERN =
  /\b(wet|gravy|pouch|pouches|jelly|broth|soup|loaf|can|cans|pate|paté|chunks in)\b/i;

function normalizeSubCategory(
  product: StoreProduct,
  fallbackProduct?: StoreProduct
): SubCategory {
  if (SUB_CATEGORIES.includes(product.subCategory)) {
    return product.subCategory;
  }
  if (fallbackProduct && SUB_CATEGORIES.includes(fallbackProduct.subCategory)) {
    return fallbackProduct.subCategory;
  }
  const searchable = `${product.name ?? ''} ${product.unit ?? ''} ${product.description ?? ''}`;
  return WET_FOOD_PATTERN.test(searchable) ? 'Wet Food' : 'Dry Food';
}

export function sanitizeStoredProducts(
  stored: StoreProduct[],
  defaults: StoreProduct[]
): StoreProduct[] {
  const defaultMap = new Map(defaults.map((item) => [item.id, item]));

  return stored
    .filter((product): product is StoreProduct => Boolean(product && typeof product === 'object' && typeof product.id === 'string'))
    .map((product) => {
      const fallbackProduct = defaultMap.get(product.id);
      const fallbackImg =
        fallbackProduct?.image ||
        (product.petCategory === 'cat'
          ? '/assets/products/cat-whiskas-ocean-fish.webp'
          : '/assets/products/dog-drools-focus-puppy.webp');

      const nextImage = sanitizeImageUrl(product.image, fallbackImg);
      const nextSubCategory = normalizeSubCategory(product, fallbackProduct);

      const nextImages = Array.isArray(product.images)
        ? product.images.map((img) => sanitizeImageUrl(img, nextImage))
        : undefined;

      const nextVariants = Array.isArray(product.variants)
        ? product.variants.map((variant) => ({
            ...variant,
            ...(variant.image
              ? { image: sanitizeImageUrl(variant.image, nextImage) }
              : {}),
          }))
        : undefined;

      return {
        ...product,
        subCategory: nextSubCategory,
        image: nextImage,
        ...(nextImages ? { images: nextImages } : {}),
        ...(nextVariants ? { variants: nextVariants } : {}),
        ...(typeof product.use3dMockup === 'boolean'
          ? { use3dMockup: product.use3dMockup }
          : {}),
      };
    });
}
