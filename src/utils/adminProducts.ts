import {
  BRANDS,
  type LifeStage,
  type PetCategory,
  type ProductVariant,
  type StoreProduct,
  type SubCategory,
} from '../data/storeData';

export type AdminProductSort =
  | 'default'
  | 'name-asc'
  | 'name-desc'
  | 'price-asc'
  | 'price-desc'
  | 'brand-asc'
  | 'rating-desc';

export type AdminLifeStageFilter = 'any' | LifeStage;

export interface AdminProductFilterState {
  searchQuery: string;
  brand: string | 'all';
  petCategory: PetCategory | 'all';
  subCategory: SubCategory | 'all';
  lifeStage: AdminLifeStageFilter;
  sortBy: AdminProductSort;
}

export const DEFAULT_ADMIN_PRODUCT_FILTERS: AdminProductFilterState = {
  searchQuery: '',
  brand: 'all',
  petCategory: 'all',
  subCategory: 'all',
  lifeStage: 'any',
  sortBy: 'default',
};

export interface AdminProductFormState {
  name: string;
  brand: string;
  petCategory: PetCategory;
  subCategory: SubCategory;
  lifeStage: LifeStage;
  price: number;
  originalPrice: number | undefined;
  unit: string;
  description: string;
  image: string;
  frontImage: string;
  backImage: string;
  images: string[];
  variants: ProductVariant[];
  featured: boolean;
  badge: string;
  rating: number;
  reviewsCount: number;
  seoMetaTitle: string;
  seoMetaDescription: string;
  use3dMockup: boolean;
}

export function createDefaultNewProductForm(nowMs = Date.now()): AdminProductFormState {
  return {
    name: '',
    brand: 'Drools',
    petCategory: 'dog',
    subCategory: 'Dry Food',
    lifeStage: 'adult dog',
    price: 1,
    originalPrice: undefined,
    unit: '50 gms',
    description: '',
    image: '',
    frontImage: '',
    backImage: '',
    images: [],
    variants: [
      {
        id: `pack-${nowMs}-1`,
        unit: '50 gms',
        price: 1,
      },
      {
        id: `pack-${nowMs}-2`,
        unit: '3 kgs',
        price: 1,
      },
    ],
    featured: false,
    badge: '',
    rating: 4.8,
    reviewsCount: 150,
    seoMetaTitle: '',
    seoMetaDescription: '',
    use3dMockup: true,
  };
}

export function getAvailableAdminBrands(products: StoreProduct[]): string[] {
  const brandSet = new Set<string>(BRANDS);
  for (const product of products) {
    const trimmed = product.brand?.trim();
    if (trimmed) {
      brandSet.add(trimmed);
    }
  }
  return Array.from(brandSet).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortAdminProducts(
  products: StoreProduct[],
  filters: AdminProductFilterState
): StoreProduct[] {
  const q = filters.searchQuery.trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (filters.brand !== 'all' && p.brand.toLowerCase() !== filters.brand.toLowerCase()) {
      return false;
    }
    if (filters.petCategory !== 'all' && p.petCategory !== filters.petCategory) {
      return false;
    }
    if (filters.subCategory !== 'all' && p.subCategory !== filters.subCategory) {
      return false;
    }
    if (filters.lifeStage !== 'any' && p.lifeStage !== filters.lifeStage) {
      return false;
    }
    if (q.length > 0) {
      const searchable = `${p.name} ${p.brand} ${p.subCategory} ${p.petCategory} ${p.lifeStage} ${p.unit}`.toLowerCase();
      if (!searchable.includes(q)) {
        return false;
      }
    }
    return true;
  });

  if (filters.sortBy === 'name-asc') {
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  }
  if (filters.sortBy === 'name-desc') {
    return [...filtered].sort((a, b) => b.name.localeCompare(a.name));
  }
  if (filters.sortBy === 'price-asc') {
    return [...filtered].sort((a, b) => a.price - b.price);
  }
  if (filters.sortBy === 'price-desc') {
    return [...filtered].sort((a, b) => b.price - a.price);
  }
  if (filters.sortBy === 'brand-asc') {
    return [...filtered].sort(
      (a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name)
    );
  }
  if (filters.sortBy === 'rating-desc') {
    return [...filtered].sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
  }
  return filtered;
}

export function countActiveAdminProductFilters(filters: AdminProductFilterState): number {
  let count = 0;
  if (filters.searchQuery.trim().length > 0) count += 1;
  if (filters.brand !== 'all') count += 1;
  if (filters.petCategory !== 'all') count += 1;
  if (filters.subCategory !== 'all') count += 1;
  if (filters.lifeStage !== 'any') count += 1;
  if (filters.sortBy !== 'default') count += 1;
  return count;
}
