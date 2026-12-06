import React from 'react';

interface PeekingKittenButtonProps {
  label: string;
  onClick: () => void;
  size?: 'sm' | 'md';
  pet?: 'kitten' | 'puppy';
  className?: string;
}

export const PeekingKittenButton: React.FC<PeekingKittenButtonProps> = ({
  label,
  onClick,
  size = 'md',
  pet = 'kitten',
  className = '',
}) => {
  const pillClasses =
    size === 'sm'
      ? 'px-5 py-2 md:px-6 md:py-2.5 text-xs md:text-sm'
      : 'px-5 py-2.5 sm:px-6 md:px-8 md:py-3 text-xs sm:text-sm md:text-base';

  const kittenClasses =
    size === 'sm'
      ? 'w-[70px] md:w-[82px] bottom-[calc(100%-6px)] md:bottom-[calc(100%-7px)]'
      : 'w-[84px] sm:w-[92px] md:w-[106px] bottom-[calc(100%-7px)] md:bottom-[calc(100%-9px)]';

  const petSrc =
    pet === 'puppy' ? '/assets/peeking_puppy.webp' : '/assets/peeking_kitten.webp';

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center overflow-visible ${className}`}>
      <img
        src={petSrc}
        alt=""
        aria-hidden="true"
        className={`pointer-events-none select-none absolute left-1/2 -translate-x-1/2 z-20 h-auto drop-shadow-[0_6px_12px_rgba(0,0,0,0.65)] ${kittenClasses}`}
      />
      <button
        type="button"
        onClick={onClick}
        className={`relative z-10 rounded-full bg-gradient-to-b from-[#F2CA55] via-[#E5B84B] to-[#C8962A] font-semibold tracking-tight text-[#09090B] shadow-[0_8px_24px_rgba(229,184,75,0.34),inset_0_1px_0_rgba(255,248,214,0.45)] transition-all duration-200 hover:brightness-110 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4D57B] cursor-pointer whitespace-nowrap ${pillClasses}`}
      >
        {label}
      </button>
    </div>
  );
};
