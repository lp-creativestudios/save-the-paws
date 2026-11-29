import React from 'react';

interface BrandLogoProps {
  variant?: 'header' | 'dark' | 'embossed';
  size?: number;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 54,
}) => {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center bg-transparent"
      style={{ height: size, width: Math.round(size * 0.86) }}
    >
      <img
        src="/assets/STP_Logo_transparent.png"
        alt="Save The Paws logo"
        className="h-full w-full object-contain drop-shadow-[0_2px_10px_rgba(229,184,75,0.42)]"
      />
    </span>
  );
};
