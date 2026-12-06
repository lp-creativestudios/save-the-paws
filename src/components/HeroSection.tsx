import React, { useState } from 'react';
import { CLINIC_INFO, HERO_STATS, INDIAN_PET_BRANDS } from '../data/clinicData';
import { BrandLogoMark } from './IndianBrandLogos';
import { PeekingKittenButton } from './PeekingKittenButton';

interface HeroSectionProps {
  onBookAppointment: () => void;
  onBrowseProducts: () => void;
  onSelectBrand?: (brandName: string) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onBookAppointment,
  onBrowseProducts,
  onSelectBrand,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <section
      id="top"
      className="relative bg-[#09090B] overflow-hidden max-md:snap-start max-md:scroll-mt-[48px]"
    >
      <div className="relative mx-auto min-h-[calc(100svh-48px)] md:min-h-[620px] max-w-[1600px] flex flex-col justify-between">
        {!heroImgFailed ? (
          <img
            src={CLINIC_INFO.heroImage}
            alt="Veterinarian gently examining a golden retriever dog and ginger cat at Save The Paws clinic"
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 h-full w-full object-cover object-[75%_center] md:object-right opacity-95 md:opacity-88"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#09090B] via-[#14120D] to-[#2B2210]" />
        )}

        {/* Mobile scrim: clear open window in the center so pets & vet remain bright and crisp */}
        <div
          className="md:hidden absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(9,9,11,0.88) 0%, rgba(9,9,11,0.58) 28%, rgba(9,9,11,0.06) 46%, rgba(9,9,11,0.08) 62%, rgba(9,9,11,0.68) 79%, rgba(9,9,11,0.95) 100%)',
          }}
        />

        {/* Desktop smooth left-to-right obsidian black scrim */}
        <div
          className="hidden md:block absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, #09090B 0%, #09090B 34%, rgba(9, 9, 11, 0.92) 50%, rgba(9, 9, 11, 0.45) 70%, rgba(9, 9, 11, 0.14) 95%)',
          }}
        />

        {/* Subtle golden atmospheric glow behind headline */}
        <div
          className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full opacity-20 blur-3xl"
          style={{
            background: 'radial-gradient(circle, rgba(212,175,55,0.65) 0%, rgba(212,175,55,0) 70%)',
          }}
          aria-hidden="true"
        />

        {/* Foreground Content: Top block (Title, Desc, Buttons) + Bottom-on-Mobile 4 Cube Stat Cards */}
        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pt-6 pb-3 md:px-8 md:pt-16 md:pb-12 flex-1 md:flex-initial md:my-auto flex flex-col justify-between md:block">
          <div className="max-w-2xl">
            <h1
              className="font-serif-display text-[26px] sm:text-4xl md:text-[50px] font-semibold leading-[1.08] md:leading-[1.06] tracking-tight text-[#FAF5E8] uppercase drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]"
              style={{ textWrap: 'balance' }}
            >
              BEST PET STORE &amp; CLINIC IN MAHESHTALA
            </h1>

            <p className="mt-2 md:mt-4 max-w-xl text-xs sm:text-sm md:text-base leading-relaxed text-[#D6D0C4]">
              We provide end-to-end pet care services, treatment and a variety of products in our
              hygienic vet-curated store for health &amp; happy paws.
            </p>

            {/* Two primary buttons WITHOUT icons (Book an appointment uses peeking kitten pill) */}
            <div className="mt-[60px] md:mt-[76px] flex items-center gap-2.5 md:gap-3.5">
              <PeekingKittenButton
                label="Book an appointment"
                onClick={onBookAppointment}
              />
              <button
                type="button"
                onClick={onBrowseProducts}
                className="rounded-full border border-[#D4AF37]/80 bg-[#111115]/90 px-4 py-2.5 md:px-7 md:py-3 text-xs sm:text-sm md:text-base font-semibold text-[#F4D57B] transition-all duration-200 hover:bg-[#D4AF37]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Browse Products
              </button>
            </div>
          </div>

          {/* 4 Clean Cube-Like Stat Cards anchored towards bottom on mobile right above ticker, and below buttons on PC */}
          <div className="mt-6 md:mt-7 grid max-w-lg grid-cols-4 gap-2 md:gap-3">
            {HERO_STATS.map((stat) => (
              <div
                key={stat.id}
                className="flex aspect-square flex-col items-center justify-center rounded-xl border border-[#D4AF37]/45 bg-[#101014]/88 p-1.5 md:p-3 text-center shadow-[0_12px_26px_rgba(0,0,0,0.45)] backdrop-blur-md transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#E5B84B]/80"
              >
                <p className="font-serif-display text-sm sm:text-lg md:text-[22px] font-bold tracking-tight text-[#E5B84B] tabular-nums leading-none">
                  {stat.value}
                </p>
                <p className="mt-1 md:mt-2 text-[9px] sm:text-[10px] md:text-[11px] font-semibold leading-tight text-[#FAF5E8]">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Moving Pet Brands Ticker Bar seamlessly blending brand logos into obsidian */}
        <div
          aria-label="Popular pet brands stocked at Save The Paws"
          className="relative z-10 w-full border-y md:border-b-0 border-[#D4AF37]/25 bg-[#09090B]/90 backdrop-blur-md py-3.5 md:py-4.5 overflow-hidden"
        >
          {/* Left & Right obsidian fade vignettes for seamless luxury glide */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-12 md:w-28 bg-gradient-to-r from-[#09090B] via-[#09090B]/80 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-12 md:w-28 bg-gradient-to-l from-[#09090B] via-[#09090B]/80 to-transparent"
          />

          <div className="animate-brand-ticker items-center gap-9 md:gap-14 px-6 md:px-10">
            {[...INDIAN_PET_BRANDS, ...INDIAN_PET_BRANDS].map((brand, idx) => (
              <button
                key={`${brand.name}-${idx}`}
                type="button"
                onClick={() => (onSelectBrand ? onSelectBrand(brand.name) : onBrowseProducts())}
                aria-label={`Browse ${brand.name} products`}
                title={`${brand.name} — ${brand.tagline}`}
                className="flex items-center justify-center shrink-0 transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5B84B] cursor-pointer"
              >
                <BrandLogoMark brandName={brand.name} size="ticker" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
