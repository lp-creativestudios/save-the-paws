import React, { useEffect, useState } from 'react';
import {
  loadBlendedBrandLogoDataUrl,
  type BrandBlendOptions,
} from '../utils/brandLogoBlend';

export interface BrandLogoConfig {
  src: string;
  blend: BrandBlendOptions;
  /** Optical height in the Hero ticker bar so wide marks and tall emblems share equal visual weight */
  tickerHeightClass: string;
  /** Optical height in the Store Page compact brand filter bar */
  compactHeightClass: string;
  /** Optional subtle edge separation filter (e.g. rim glow for dark-edged TopTail emblem) */
  extraClass?: string;
}

export const BRAND_LOGO_ASSETS: Record<string, BrandLogoConfig> = {
  TopTail: {
    src: '/assets/aistudio/image_79c17df1.png',
    blend: {
      mode: 'keep-alpha',
      autoCrop: true,
    },
    tickerHeightClass: 'h-[38px] md:h-[46px]',
    compactHeightClass: 'h-[28px] md:h-[34px]',
    extraClass: 'drop-shadow-[0_0_2px_rgba(255,255,255,0.45)]',
  },
  'Royal Canin': {
    src: '/assets/aistudio/image_08e39542.png',
    blend: {
      mode: 'global',
      tolerance: 42,
      feather: 36,
      brightnessBoost: 1.22,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[28px] md:h-[34px]',
    compactHeightClass: 'h-[22px] md:h-[26px]',
  },
  Purina: {
    src: '/assets/aistudio/image_b1c25fff.png',
    blend: {
      mode: 'flood',
      tolerance: 32,
      feather: 22,
      removeDarkBar: true,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[24px] md:h-[28px]',
    compactHeightClass: 'h-[19px] md:h-[23px]',
  },
  Drools: {
    src: '/assets/aistudio/image_87214688.png',
    blend: {
      mode: 'global',
      tolerance: 62,
      feather: 38,
      brightnessBoost: 1.08,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[34px] md:h-[42px]',
    compactHeightClass: 'h-[26px] md:h-[31px]',
  },
  Pedigree: {
    src: '/assets/aistudio/image_095ca9dd.png',
    blend: {
      mode: 'global',
      tolerance: 62,
      feather: 36,
      liftDarkNeutralToLight: [248, 243, 232],
      autoCrop: true,
    },
    tickerHeightClass: 'h-[40px] md:h-[48px]',
    compactHeightClass: 'h-[30px] md:h-[36px]',
  },
  Whiskas: {
    src: '/assets/aistudio/image_c703e882.png',
    blend: {
      mode: 'flood',
      tolerance: 48,
      feather: 28,
      dissolveWhiskasGlow: true,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[36px] md:h-[44px]',
    compactHeightClass: 'h-[26px] md:h-[32px]',
  },
  Temptations: {
    src: '/assets/aistudio/image_39935aea.png',
    blend: {
      mode: 'flood',
      tolerance: 30,
      feather: 20,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[34px] md:h-[40px]',
    compactHeightClass: 'h-[25px] md:h-[30px]',
  },
  Sheba: {
    src: '/assets/aistudio/image_26ba189d.png',
    blend: {
      mode: 'global',
      tolerance: 36,
      feather: 28,
      recolorToLight: [245, 239, 230],
      autoCrop: true,
    },
    tickerHeightClass: 'h-[38px] md:h-[46px]',
    compactHeightClass: 'h-[28px] md:h-[34px]',
  },
  'Avant Furst': {
    src: '/assets/aistudio/image_6f6eb805.png',
    blend: {
      mode: 'global',
      tolerance: 36,
      feather: 28,
      liftDarkNeutralToLight: [245, 239, 230],
      autoCrop: true,
    },
    tickerHeightClass: 'h-[38px] md:h-[46px]',
    compactHeightClass: 'h-[28px] md:h-[34px]',
  },
  'Kitty Yums': {
    src: '/assets/aistudio/image_b31898fe.png',
    blend: {
      mode: 'global',
      tolerance: 38,
      feather: 28,
      recolorToLight: [245, 239, 230],
      autoCrop: true,
    },
    tickerHeightClass: 'h-[25px] md:h-[30px]',
    compactHeightClass: 'h-[19px] md:h-[23px]',
  },
  Himalaya: {
    src: '/assets/aistudio/image_65fd1c52.png',
    blend: {
      mode: 'global',
      tolerance: 72,
      feather: 36,
      brightnessBoost: 1.45,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[28px] md:h-[35px]',
    compactHeightClass: 'h-[22px] md:h-[27px]',
  },
  'Himalaya Pet': {
    src: '/assets/aistudio/image_65fd1c52.png',
    blend: {
      mode: 'global',
      tolerance: 72,
      feather: 36,
      brightnessBoost: 1.45,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[28px] md:h-[35px]',
    compactHeightClass: 'h-[22px] md:h-[27px]',
  },
  Signature: {
    src: '/assets/aistudio/image_9230a465.png',
    blend: {
      mode: 'global',
      tolerance: 54,
      feather: 32,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[24px] md:h-[29px]',
    compactHeightClass: 'h-[18px] md:h-[22px]',
  },
  'Me-O': {
    src: '/assets/aistudio/image_472fedaa.png',
    blend: {
      mode: 'global',
      tolerance: 58,
      feather: 34,
      liftDarkNeutralToLight: [248, 243, 232],
      brightnessBoost: 1.1,
      autoCrop: true,
    },
    tickerHeightClass: 'h-[34px] md:h-[42px]',
    compactHeightClass: 'h-[26px] md:h-[31px]',
  },
};

export interface BrandLogoMarkProps {
  brandName: string;
  size?: 'ticker' | 'compact';
  active?: boolean;
}

export const BrandLogoMark: React.FC<BrandLogoMarkProps> = ({
  brandName,
  size = 'ticker',
  active = false,
}) => {
  const config = BRAND_LOGO_ASSETS[brandName];
  const [blendedSrc, setBlendedSrc] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!config) {
      setBlendedSrc(null);
      return;
    }

    let cancelled = false;
    setImgFailed(false);

    loadBlendedBrandLogoDataUrl(config.src, config.blend)
      .then((dataUrl) => {
        if (!cancelled) {
          setBlendedSrc(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImgFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [config]);

  const activeIndicator = active ? (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-1.5 left-1 right-1 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#E5B84B] to-transparent shadow-[0_0_10px_rgba(229,184,75,0.85)]"
    />
  ) : null;

  if (config && !imgFailed) {
    const heightClass =
      size === 'compact' ? config.compactHeightClass : config.tickerHeightClass;

    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center transition-all duration-300 ${
          size === 'compact' ? 'min-h-[34px] md:min-h-[40px] px-1' : 'min-h-[44px] md:min-h-[52px] px-1'
        } ${
          active
            ? 'drop-shadow-[0_0_12px_rgba(229,184,75,0.45)]'
            : 'opacity-90 hover:opacity-100'
        }`}
      >
        {blendedSrc ? (
          <img
            src={blendedSrc}
            alt={brandName}
            decoding="async"
            onError={() => setImgFailed(true)}
            className={`pointer-events-none select-none w-auto max-w-none object-contain transition-opacity duration-300 opacity-100 ${heightClass} ${
              config.extraClass ?? ''
            }`}
          />
        ) : (
          <span
            aria-label={brandName}
            className={`inline-block w-16 opacity-0 ${heightClass}`}
          />
        )}
        {activeIndicator}
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label={brandName}
      className={`relative inline-flex shrink-0 items-center justify-center px-2 transition-all duration-200 ${
        size === 'compact' ? 'min-h-[34px] md:min-h-[40px]' : 'min-h-[44px] md:min-h-[52px]'
      }`}
    >
      <span
        className={`font-serif-display font-semibold tracking-wider uppercase whitespace-nowrap ${
          size === 'compact' ? 'text-xs md:text-[13px]' : 'text-sm md:text-base'
        } ${active ? 'text-[#F4D57B]' : 'text-[#E5D7B8] hover:text-[#F4D57B]'}`}
      >
        {brandName}
      </span>
      {activeIndicator}
    </span>
  );
};
