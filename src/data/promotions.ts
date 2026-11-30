export type CouponDiscountType = 'percent' | 'flat' | 'free-delivery';

export interface CouponCode {
  id: string;
  code: string;
  discountType: CouponDiscountType;
  value: number;
  minSubtotal: number;
  active: boolean;
  description?: string;
}

export interface PromoOffer {
  id: string;
  name: string;
  discountPercent: number;
  details: string;
  image?: string;
  productIds: string[];
  validFrom: string;
  validTo: string;
  couponCode?: string;
  active: boolean;
  updatedAt?: string;
}

export const DEFAULT_COUPONS: CouponCode[] = [
  {
    id: 'coupon-save10',
    code: 'SAVE10',
    discountType: 'percent',
    value: 10,
    minSubtotal: 0,
    active: true,
    description: '10% off on all dog & cat products',
  },
  {
    id: 'coupon-paws100',
    code: 'PAWS100',
    discountType: 'flat',
    value: 100,
    minSubtotal: 300,
    active: true,
    description: 'Flat ₹100 off on orders ₹300 and above',
  },
  {
    id: 'coupon-welcome150',
    code: 'WELCOME150',
    discountType: 'flat',
    value: 150,
    minSubtotal: 600,
    active: true,
    description: 'Flat ₹150 off on orders ₹600 and above',
  },
  {
    id: 'coupon-freedel',
    code: 'FREEDEL',
    discountType: 'free-delivery',
    value: 0,
    minSubtotal: 0,
    active: true,
    description: 'Free local Santoshpur delivery',
  },
];

function toLocalDateTimeInput(timestampMs: number): string {
  const date = new Date(timestampMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function createDefaultOffers(nowMs = Date.now()): PromoOffer[] {
  const validFrom = toLocalDateTimeInput(nowMs - 60 * 60 * 1000);
  const validTo = toLocalDateTimeInput(nowMs + 5 * 24 * 60 * 60 * 1000);

  return [
    {
      id: 'offer-paws-fest',
      name: 'Santoshpur Pet Nutrition Fest',
      discountPercent: 15,
      details:
        'Flat 15% extra savings on top vet-approved Drools, Farmina & Me-O nutrition packs for puppies, kittens & adults.',
      image: '/assets/aistudio/Store_front_8e2f20e2.webp',
      productIds: [
        'drools-puppy-chicken-egg',
        'farmina-nd-puppy-chicken',
        'me-o-adult-ocean-fish',
      ],
      validFrom,
      validTo,
      couponCode: 'SAVE10',
      active: true,
      updatedAt: new Date(nowMs).toISOString(),
    },
  ];
}
