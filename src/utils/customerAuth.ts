import type { ServiceId } from '../data/clinicData';
import type { StoreProduct } from '../data/storeData';

export interface CustomerSessionUser {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  emailVerified: boolean;
  phone?: string;
}

export type PendingAuthAction =
  | { type: 'sign-in' }
  | { type: 'book-service'; serviceId: ServiceId; serviceName?: string }
  | { type: 'add-to-cart'; product: StoreProduct }
  | { type: 'open-cart' };

export interface PendingActionCopy {
  eyebrow: string;
  title: string;
  description: string;
  highlightLabel?: string;
}

export function getPendingActionCopy(action: PendingAuthAction | null): PendingActionCopy {
  if (!action || action.type === 'sign-in') {
    return {
      eyebrow: 'Save The Paws · Account',
      title: 'Sign in with Google',
      description:
        'Sign in with your Google account to book veterinary visits, add store products to your cart, and track live booking & pickup updates from any device.',
    };
  }

  if (action.type === 'book-service') {
    const label = action.serviceName?.trim() || 'Clinic Appointment';
    return {
      eyebrow: 'Clinic Appointment · Sign In Required',
      title: 'Sign in to book your visit',
      description:
        'Use your Google account to confirm your clinic slot, auto-fill your details, and track live confirmation status anytime.',
      highlightLabel: `Selected service: ${label}`,
    };
  }

  if (action.type === 'add-to-cart') {
    return {
      eyebrow: 'Pet Store · Sign In Required',
      title: 'Sign in to add to cart',
      description:
        'Sign in with Google to add products to your cart, reserve store pickup orders, and keep your pickup receipts synced across devices.',
      highlightLabel: `Ready to add: ${action.product.name}`,
    };
  }

  return {
    eyebrow: 'Shopping Cart · Sign In Required',
    title: 'Sign in to view your cart',
    description:
      'Sign in with your Google account to access your shopping cart and store pickup receipts.',
  };
}

export function getUserFirstName(displayName?: string | null, email?: string | null): string {
  const cleanName = (displayName || '').trim();
  if (cleanName) {
    const first = cleanName.split(/\s+/)[0];
    if (first) return first.slice(0, 18);
  }
  const cleanEmail = (email || '').trim();
  if (cleanEmail.includes('@')) {
    return cleanEmail.split('@')[0].slice(0, 18);
  }
  return 'Account';
}

export function getUserInitials(displayName?: string | null, email?: string | null): string {
  const cleanName = (displayName || '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }
  const cleanEmail = (email || '').trim();
  if (cleanEmail) {
    return cleanEmail.slice(0, 2).toUpperCase();
  }
  return 'SP';
}

export function isEmbeddedInAppBrowser(userAgent: string): boolean {
  if (!userAgent) return false;
  return /FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat|MicroMessenger|wv\)/i.test(userAgent);
}

export function formatAuthErrorMessage(error: unknown, userAgent = ''): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was cancelled. Tap "Continue with Google" whenever you are ready.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Could not reach Google Sign-In. Please check your internet connection and try again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This preview domain is not yet authorized for Google Sign-In. Please open the published site URL.';
  }
  if (isEmbeddedInAppBrowser(userAgent)) {
    return 'Google Sign-In is restricted inside Instagram/Facebook in-app browsers. Please tap the menu (⋯) and choose "Open in Chrome" or "Open in Safari".';
  }
  return 'Google sign-in could not be completed right now. Please try again.';
}
