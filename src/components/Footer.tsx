import React from 'react';
import { Facebook, Instagram, MessageCircle } from 'lucide-react';
import { CLINIC_INFO } from '../data/clinicData';
import { BrandLogo } from './BrandLogo';
import type { AppPage } from './Header';

interface FooterProps {
  onNavigatePage: (page: AppPage, sectionId?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigatePage }) => {
  return (
    <footer className="border-t border-[#D4AF37]/30 bg-[#050507] text-[#E6E0D4] max-md:snap-end">
      <div className="mx-auto max-w-7xl px-4 md:px-8 py-8 md:py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12">
          {/* Brand Summary */}
          <div>
            <div className="flex items-center gap-3">
              <BrandLogo variant="header" size={48} />
              <span className="font-serif-display text-lg font-semibold tracking-wider text-[#F4D57B]">
                SAVE THE PAWS
              </span>
            </div>
            <p className="mt-3 max-w-xs text-xs leading-relaxed text-[#B5AFA2]">
              Compassionate veterinary healthcare, gentle grooming, and curated dog &amp; cat
              nutrition in Santoshpur, Kolkata.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigatePage('blog')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#14141A] px-3.5 py-1.5 text-xs font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer transition-all"
              >
                <span>📖 Pet Care Blog &amp; Articles</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigatePage('admin')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/30 bg-[#121216] px-3 py-1.5 text-[11px] font-medium text-[#A9A295] hover:text-[#F4D57B] hover:border-[#D4AF37]/60 cursor-pointer transition-all"
              >
                <span>🔒 Admin Portal</span>
              </button>
            </div>
          </div>

          {/* Contact & Social */}
          <div className="sm:col-span-2 md:col-span-1">
            <h3 className="text-xs font-semibold tracking-[0.14em] text-[#E5B84B] uppercase">
              Clinic Contact
            </h3>
            <div className="mt-3 space-y-1.5 text-xs leading-relaxed text-[#CFC9BD]">
              <p>{CLINIC_INFO.shortAddress}</p>
              <p className="tabular-nums">Phone: +91 {CLINIC_INFO.phoneDisplay}</p>
              <p>Email: {CLINIC_INFO.email}</p>
              <p>Hours: 9:30 AM – 2:00 PM &amp; 6:30 – 10:30 PM</p>
            </div>

            <div className="mt-4 flex items-center gap-2.5">
              <a
                href={CLINIC_INFO.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Save The Paws Facebook"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#121216] text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/15"
              >
                <Facebook className="h-4 w-4" />
              </a>
              <a
                href={CLINIC_INFO.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Save The Paws Instagram"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#121216] text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/15"
              >
                <Instagram className="h-4 w-4" />
              </a>
              <a
                href={CLINIC_INFO.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Save The Paws WhatsApp"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#121216] text-[#F4D57B] transition-colors hover:bg-[#D4AF37]/15"
              >
                <MessageCircle className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-8 md:mt-10 border-t border-[#D4AF37]/20 pt-5 md:pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#8E8779]">
          <p>&copy; {new Date().getFullYear()} Save The Paws. All rights reserved.</p>
          <p>Santoshpur, Kolkata, West Bengal 700142</p>
        </div>
      </div>
    </footer>
  );
};
