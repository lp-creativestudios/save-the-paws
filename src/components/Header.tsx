import React, { useEffect, useRef, useState } from 'react';
import { Facebook, Instagram, LogIn, Menu, MessageCircle, ShoppingBag, User, X } from 'lucide-react';
import { CLINIC_INFO } from '../data/clinicData';
import {
  getUserFirstName,
  getUserInitials,
  type CustomerSessionUser,
} from '../utils/customerAuth';
import { BrandLogo } from './BrandLogo';

export type AppPage = 'home' | 'services' | 'store' | 'blog' | 'admin';

interface HeaderProps {
  activePage: AppPage;
  onNavigatePage: (page: AppPage, sectionId?: string) => void;
  cartCount: number;
  onOpenCart: () => void;
  customerUser: CustomerSessionUser | null;
  onOpenSignIn: () => void;
  onOpenAccount: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activePage,
  onNavigatePage,
  cartCount,
  onOpenCart,
  customerUser,
  onOpenSignIn,
  onOpenAccount,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [customerUser?.photoURL]);

  const handleLinkClick = (page: AppPage, sectionId?: string) => {
    setMobileMenuOpen(false);
    onNavigatePage(page, sectionId);
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handlePointerDownOutside = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('pointerdown', handlePointerDownOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDownOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 h-[48px] md:h-auto border-b border-[#D4AF37]/35 bg-[#0A0A0D]/95 text-[#F5EFE6] shadow-[0_6px_24px_rgba(0,0,0,0.45)] backdrop-blur-md flex items-center"
    >
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 px-3 md:gap-4 md:px-8 py-1.5 md:py-2">
        {/* Brand Logo + Wordmark (Left-aligned on Mobile & PC) */}
        <button
          type="button"
          onClick={() => handleLinkClick('home', 'top')}
          className="flex items-center gap-1.5 md:gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="md:hidden flex items-center">
            <BrandLogo variant="header" size={34} />
          </span>
          <span className="hidden md:flex items-center">
            <BrandLogo variant="header" size={54} />
          </span>
          <span className="font-serif-display text-xs sm:text-sm md:text-xl font-semibold tracking-wider text-[#F4D57B] whitespace-nowrap">
            SAVE THE PAWS
          </span>
        </button>

        {/* Right Controls: Mobile Cart + Hamburger, PC Nav + Socials + Cart */}
        <div className="flex items-center gap-2 md:gap-7 shrink-0">
          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6">
            <button
              type="button"
              onClick={() => handleLinkClick('home', 'top')}
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:text-[#F4D57B] ${
                activePage === 'home'
                  ? 'text-[#F4D57B] underline decoration-[#D4AF37] underline-offset-4'
                  : 'text-[#DCD6CA]'
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick(activePage === 'services' ? 'services' : 'home', 'services')}
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:text-[#F4D57B] ${
                activePage === 'services'
                  ? 'text-[#F4D57B] underline decoration-[#D4AF37] underline-offset-4'
                  : 'text-[#DCD6CA]'
              }`}
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick(activePage === 'store' ? 'store' : 'home', 'store')}
              className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer hover:text-[#F4D57B] ${
                activePage === 'store'
                  ? 'text-[#F4D57B] underline decoration-[#D4AF37] underline-offset-4'
                  : 'text-[#DCD6CA]'
              }`}
            >
              Store
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('home', 'about')}
              className="text-sm font-medium text-[#DCD6CA] transition-colors hover:text-[#F4D57B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleLinkClick('home', 'reviews')}
              className="text-sm font-medium text-[#DCD6CA] transition-colors hover:text-[#F4D57B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reviews
            </button>
          </nav>

          {/* Divider (Desktop only) */}
          <span className="hidden md:block h-5 w-px bg-[#D4AF37]/30" aria-hidden="true" />

          {/* Social Icons (Desktop bar; inside hamburger menu on mobile) + Cart */}
          <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
            <a
              href={CLINIC_INFO.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Save The Paws on Facebook"
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#16161B] text-[#F4D57B] transition-colors hover:border-[#E5B84B] hover:bg-[#D4AF37]/15"
            >
              <Facebook className="h-4 w-4" />
            </a>
            <a
              href={CLINIC_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Save The Paws on Instagram"
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#16161B] text-[#F4D57B] transition-colors hover:border-[#E5B84B] hover:bg-[#D4AF37]/15"
            >
              <Instagram className="h-4 w-4" />
            </a>
            <a
              href={CLINIC_INFO.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat with Save The Paws on WhatsApp"
              className="hidden md:flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#16161B] text-[#F4D57B] transition-colors hover:border-[#E5B84B] hover:bg-[#D4AF37]/15"
            >
              <MessageCircle className="h-4 w-4" />
            </a>

            {customerUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAccount();
                }}
                aria-label={`Open account for ${customerUser.displayName}`}
                className="flex h-8 md:h-9 items-center gap-1.5 rounded-full border border-[#D4AF37]/60 bg-[#16161B] pl-1 pr-1 sm:pr-3 text-xs font-semibold text-[#FAF5E8] transition-colors hover:border-[#E5B84B] hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
              >
                {customerUser.photoURL && !avatarFailed ? (
                  <img
                    src={customerUser.photoURL}
                    alt={customerUser.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-6 w-6 md:h-7 md:w-7 rounded-full object-cover border border-[#D4AF37]/50"
                  />
                ) : (
                  <span className="flex h-6 w-6 md:h-7 md:w-7 items-center justify-center rounded-full bg-[#D4AF37]/20 text-[10.5px] font-bold text-[#F4D57B]">
                    {getUserInitials(customerUser.displayName, customerUser.email)}
                  </span>
                )}
                <span className="hidden sm:inline max-w-[96px] truncate">
                  {getUserFirstName(customerUser.displayName, customerUser.email)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSignIn();
                }}
                aria-label="Sign in with Google"
                className="flex h-8 md:h-9 items-center gap-1 md:gap-1.5 rounded-full border border-[#D4AF37]/55 bg-[#16161B] px-2.5 md:px-3 text-[11px] md:text-xs font-semibold text-[#F4D57B] transition-colors hover:border-[#E5B84B] hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5 shrink-0" />
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenCart();
              }}
              aria-label={`Open shopping cart (${cartCount} items)`}
              className="relative flex h-8 md:h-9 items-center gap-1 md:gap-1.5 rounded-full border border-[#D4AF37]/60 bg-[#16161B] px-2.5 md:px-3 text-xs font-semibold text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="h-3.5 w-3.5 md:h-4 md:w-4" />
              <span className="tabular-nums">{cartCount}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/55 bg-[#16161B] text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/20 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Hamburger Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-[48px] z-50 border-b border-[#D4AF37]/40 bg-[#0A0A0D]/98 px-4 py-4 shadow-[0_20px_48px_rgba(0,0,0,0.85)] backdrop-blur-xl">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {[
              { label: 'Home', page: 'home' as AppPage, sectionId: 'top', isActive: activePage === 'home' },
              {
                label: 'Services',
                page: (activePage === 'services' ? 'services' : 'home') as AppPage,
                sectionId: 'services',
                isActive: activePage === 'services',
              },
              {
                label: 'Store',
                page: (activePage === 'store' ? 'store' : 'home') as AppPage,
                sectionId: 'store',
                isActive: activePage === 'store',
              },
              { label: 'About', page: 'home' as AppPage, sectionId: 'about', isActive: false },
              { label: 'Reviews', page: 'home' as AppPage, sectionId: 'reviews', isActive: false },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLinkClick(item.page, item.sectionId)}
                className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                  item.isActive
                    ? 'bg-[#D4AF37]/15 text-[#F4D57B] border border-[#D4AF37]/40'
                    : 'text-[#E8E2D5] hover:bg-[#16161B] hover:text-[#F4D57B]'
                }`}
              >
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Mobile Account Entry */}
          <div className="mt-3 border-t border-[#D4AF37]/25 pt-3">
            {customerUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenAccount();
                }}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#D4AF37]/35 bg-[#16161B] px-3.5 py-2 text-left transition-colors hover:border-[#E5B84B] cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <User className="h-4 w-4 shrink-0 text-[#E5B84B]" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#FAF5E8] truncate">
                      {customerUser.displayName}
                    </p>
                    <p className="text-[11px] text-[#A9A295]">My Bookings &amp; Pickup Orders</p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#F4D57B] shrink-0">Open</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSignIn();
                }}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[#D4AF37]/45 bg-[#16161B] px-3.5 text-xs font-semibold text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/15 cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-[#D4AF37]/25 pt-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#A9A295]">
              Connect With Us
            </span>
            <div className="flex items-center gap-2.5">
              <a
                href={CLINIC_INFO.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Save The Paws on Facebook"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#16161B] text-[#F4D57B]"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a
                href={CLINIC_INFO.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Save The Paws on Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#16161B] text-[#F4D57B]"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a
                href={CLINIC_INFO.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Chat with Save The Paws on WhatsApp"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-[#16161B] text-[#F4D57B]"
              >
                <MessageCircle className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
