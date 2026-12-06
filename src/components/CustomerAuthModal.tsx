import React, { useEffect } from 'react';
import { AlertTriangle, Loader2, Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import {
  getPendingActionCopy,
  isEmbeddedInAppBrowser,
  type PendingAuthAction,
} from '../utils/customerAuth';
import { BrandLogo } from './BrandLogo';

interface CustomerAuthModalProps {
  isOpen: boolean;
  pendingAction: PendingAuthAction | null;
  isSigningIn: boolean;
  errorMessage: string;
  onContinueWithGoogle: () => void;
  onClose: () => void;
}

const GoogleMark: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    className="h-4.5 w-4.5 shrink-0"
    aria-hidden="true"
  >
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
    />
  </svg>
);

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  pendingAction,
  isSigningIn,
  errorMessage,
  onContinueWithGoogle,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSigningIn) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSigningIn, onClose]);

  if (!isOpen) return null;

  const copy = getPendingActionCopy(pendingAction);
  const inAppBrowser =
    typeof navigator !== 'undefined' && isEmbeddedInAppBrowser(navigator.userAgent);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-auth-modal-title"
      onClick={() => {
        if (!isSigningIn) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#D4AF37]/45 bg-[#111115] p-5 sm:p-6 text-[#FAF5E8] shadow-[0_24px_64px_rgba(0,0,0,0.75)] max-h-[95vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Row */}
        <div className="flex items-start justify-between gap-3 border-b border-[#D4AF37]/25 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="shrink-0">
              <BrandLogo variant="header" size={40} />
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold tracking-[0.14em] text-[#E5B84B] uppercase truncate">
                {copy.eyebrow}
              </p>
              <h2
                id="customer-auth-modal-title"
                className="mt-0.5 font-serif-display text-xl font-semibold text-[#FAF5E8]"
              >
                {copy.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSigningIn}
            aria-label="Close sign-in dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/15 disabled:opacity-50 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="mt-4 space-y-4">
          <p className="text-xs sm:text-sm leading-relaxed text-[#CFC9BD]">{copy.description}</p>

          {copy.highlightLabel && (
            <div className="rounded-xl border border-[#D4AF37]/35 bg-[#18181E] px-3.5 py-2.5 text-xs font-medium text-[#F4D57B]">
              {copy.highlightLabel}
            </div>
          )}

          {inAppBrowser && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-[11.5px] leading-relaxed text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <p>
                Opened from Instagram or Facebook? If Google sign-in is blocked here, tap the menu
                (&#x22EF;) and select <strong>Open in Chrome</strong> or{' '}
                <strong>Open in Safari</strong>.
              </p>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          {/* Primary Google Sign-In CTA */}
          <button
            type="button"
            onClick={onContinueWithGoogle}
            disabled={isSigningIn}
            className="flex w-full items-center justify-center gap-2.5 rounded-full bg-[#FAF5E8] px-5 py-3 text-sm font-semibold text-[#111115] shadow-[0_8px_24px_rgba(212,175,55,0.22)] ring-1 ring-[#D4AF37]/50 transition-all hover:bg-white hover:shadow-[0_10px_28px_rgba(212,175,55,0.32)] disabled:opacity-70 cursor-pointer"
          >
            {isSigningIn ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-[#8B6B16]" />
                <span>Connecting to Google…</span>
              </>
            ) : (
              <>
                <GoogleMark />
                <span>Continue with Google</span>
              </>
            )}
          </button>

          {/* Benefits / Privacy Notes */}
          <ul className="space-y-2 rounded-xl border border-[#D4AF37]/20 bg-[#15151B] p-3.5 text-[11.5px] text-[#B8B1A3]">
            <li className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5B84B]" />
              <span>One-tap Google sign-in — no extra password to create or remember.</span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5B84B]" />
              <span>
                Auto-fills your name &amp; phone and keeps your clinic bookings &amp; pickup
                receipts synced.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5B84B]" />
              <span>
                Private &amp; secure — only you and Save The Paws clinic staff can view your
                requests.
              </span>
            </li>
          </ul>

          <button
            type="button"
            onClick={onClose}
            disabled={isSigningIn}
            className="w-full rounded-full border border-[#D4AF37]/30 bg-transparent px-4 py-2 text-xs font-medium text-[#A9A295] transition-colors hover:border-[#D4AF37]/55 hover:text-[#FAF5E8] disabled:opacity-50 cursor-pointer"
          >
            Continue browsing without signing in
          </button>
        </div>
      </div>
    </div>
  );
};
