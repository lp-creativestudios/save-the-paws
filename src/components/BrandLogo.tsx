import React from 'react';

export const BRAND_LOGO_TRANSPARENT_URL = '/assets/brand-logo-transparent.webp';
export const BRAND_LOGO_SOLID_URL = '/assets/brand-logo-solid.webp';

interface BrandLogoProps {
  variant?: 'header' | 'dark' | 'embossed';
  size?: number;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 54,
}) => {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center bg-transparent"
      style={{ height: size, width: size }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full bg-[#FFFDF8] shadow-[0_0_12px_rgba(229,184,75,0.28)]"
        style={{
          left: '11.5%',
          right: '9%',
          top: '8%',
          bottom: '5%',
        }}
      />
      <img
        src={BRAND_LOGO_TRANSPARENT_URL}
        alt="Save The Paws logo"
        decoding="async"
        className="relative z-10 h-full w-full object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]"
      />
    </span>
  );
};

