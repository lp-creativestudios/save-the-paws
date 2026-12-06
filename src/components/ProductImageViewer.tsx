import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Image as ImageIcon, Rotate3d, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { SubCategory } from '../data/storeData';
import { Product3DMockup } from './Product3DMockup';

interface MagnifiableProductImageProps {
  src: string;
  alt: string;
  fallbackLabel: string;
  broken?: boolean;
  soldOut?: boolean;
  zoomScale?: number;
  imgPaddingClass?: string;
  containerClassName?: string;
  ariaLabel?: string;
  onImageError?: () => void;
  onOpenLightbox: () => void;
  showHintBadge?: boolean;
  children?: React.ReactNode;
}

export const MagnifiableProductImage: React.FC<MagnifiableProductImageProps> = ({
  src,
  alt,
  fallbackLabel,
  broken = false,
  soldOut = false,
  zoomScale = 2.15,
  imgPaddingClass = 'p-4',
  containerClassName = '',
  ariaLabel,
  onImageError,
  onOpenLightbox,
  showHintBadge = true,
  children,
}) => {
  const [isZooming, setIsZooming] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });

  const updateOriginFromPointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse' || broken) return;
    updateOriginFromPointer(e);
    setIsZooming(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse' || broken) return;
    updateOriginFromPointer(e);
    if (!isZooming) setIsZooming(true);
  };

  const handlePointerLeave = () => {
    setIsZooming(false);
    setOrigin({ x: 50, y: 50 });
  };

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        setIsZooming(false);
        onOpenLightbox();
      }}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label={ariaLabel || `Open full-screen image of ${alt}`}
      data-zooming={isZooming ? 'true' : 'false'}
      className={`group/zoom relative overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F6F2E8_74%,#ECE4D2_100%)] flex items-center justify-center cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5B84B] ${containerClassName}`}
    >
      {children}

      {!broken ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={onImageError}
          style={{
            transformOrigin: `${origin.x}% ${origin.y}%`,
            transform: isZooming ? `scale(${zoomScale})` : 'scale(1)',
          }}
          className={`h-full w-full object-contain ${imgPaddingClass} mix-blend-multiply transition-transform duration-150 ease-out will-change-transform select-none pointer-events-none ${
            soldOut ? 'opacity-55 grayscale-[30%]' : ''
          }`}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-4 text-center">
          <span className="font-serif-display text-lg font-medium text-[#7A5E1B]">
            {fallbackLabel}
          </span>
        </div>
      )}

      {showHintBadge && !broken && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-[#09090B]/75 border border-[#D4AF37]/40 px-2 py-1 text-[10px] font-medium text-[#F4D57B] backdrop-blur-sm transition-opacity duration-150 ${
            isZooming ? 'opacity-100' : 'opacity-0 group-hover/zoom:opacity-100'
          }`}
        >
          <ZoomIn className="h-3 w-3" />
          <span>{isZooming ? 'Click to open' : 'Zoom'}</span>
        </span>
      )}
    </button>
  );
};

interface ProductImageLightboxProps {
  isOpen: boolean;
  images: string[];
  initialIndex?: number;
  title: string;
  subtitle?: string;
  brand?: string;
  unit?: string;
  subCategory?: SubCategory | string;
  enable3d?: boolean;
  onClose: () => void;
}

export const ProductImageLightbox: React.FC<ProductImageLightboxProps> = ({
  isOpen,
  images,
  initialIndex = 0,
  title,
  subtitle,
  brand,
  unit,
  subCategory,
  enable3d = true,
  onClose,
}) => {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(enable3d ? '3d' : '2d');
  const [isMagnified, setIsMagnified] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const pushedHistoryRef = useRef(false);
  const closedByPopstateRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(Math.min(Math.max(0, initialIndex), Math.max(0, images.length - 1)));
    setViewMode(enable3d ? '3d' : '2d');
    setIsMagnified(false);
    setOrigin({ x: 50, y: 50 });
  }, [isOpen, initialIndex, images.length, enable3d]);

  const requestClose = useCallback(() => {
    if (pushedHistoryRef.current && !closedByPopstateRef.current && typeof window !== 'undefined') {
      pushedHistoryRef.current = false;
      window.history.back();
    }
    onCloseRef.current();
  }, []);

  // Push browser history state when lightbox opens so Back button / mobile Back gesture closes it
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    closedByPopstateRef.current = false;
    pushedHistoryRef.current = true;
    const prevState = window.history.state;
    window.history.pushState(
      { ...(prevState && typeof prevState === 'object' ? prevState : {}), stpImageLightbox: true },
      '',
      window.location.href
    );

    const handlePopState = () => {
      if (!pushedHistoryRef.current) return;
      pushedHistoryRef.current = false;
      closedByPopstateRef.current = true;
      onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen]);

  // Keyboard shortcuts: Escape closes, Left/Right switch gallery images
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        requestClose();
      } else if (e.key === 'ArrowRight' && images.length > 1) {
        setActiveIndex((prev) => (prev + 1) % images.length);
        setIsMagnified(false);
      } else if (e.key === 'ArrowLeft' && images.length > 1) {
        setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
        setIsMagnified(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, images.length, requestClose]);

  if (!isOpen || images.length === 0) return null;

  const currentImage = images[activeIndex] || images[0];

  const handleImagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isMagnified || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Back swipe (left-to-right swipe) or swipe-down dismiss gesture
    if (
      viewMode === '2d' &&
      !isMagnified &&
      ((dx > 75 && Math.abs(dy) < 60) || (dy > 90 && Math.abs(dx) < 60))
    ) {
      requestClose();
    } else if (viewMode === '3d' && dy > 110 && Math.abs(dx) < 65) {
      requestClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-black/95"
      role="dialog"
      aria-modal="true"
      aria-label={`Full-screen image: ${title}`}
      data-testid="product-image-lightbox"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top Action Bar with Back + Cross Close */}
      <div className="flex items-center justify-between gap-3 px-4 md:px-6 py-3.5 border-b border-[#D4AF37]/20 bg-[#09090B]/90">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={requestClose}
            aria-label="Go back from full-screen image"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/35 bg-[#17171E] px-3 py-1.5 text-xs font-medium text-[#FAF5E8] hover:border-[#E5B84B] hover:text-[#F4D57B] cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Back</span>
          </button>
          <div className="min-w-0">
            <p className="truncate font-serif-display text-sm md:text-base font-semibold text-[#FAF5E8]">
              {title}
            </p>
            {subtitle && <p className="truncate text-[11px] text-[#A9A295]">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {enable3d && (
            <div className="inline-flex items-center rounded-full border border-[#D4AF37]/35 bg-[#17171E] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewMode('3d');
                  setIsMagnified(false);
                }}
                aria-pressed={viewMode === '3d'}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  viewMode === '3d'
                    ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                    : 'text-[#CFC9BD] hover:text-[#FAF5E8]'
                }`}
              >
                <Rotate3d className="h-3.5 w-3.5" />
                <span>3D</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                aria-pressed={viewMode === '2d'}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  viewMode === '2d'
                    ? 'bg-[#E5B84B] text-[#09090B] font-semibold'
                    : 'text-[#CFC9BD] hover:text-[#FAF5E8]'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>2D</span>
              </button>
            </div>
          )}

          {viewMode === '2d' && (
            <button
              type="button"
              onClick={() => {
                setIsMagnified((prev) => !prev);
                setOrigin({ x: 50, y: 50 });
              }}
              aria-label={isMagnified ? 'Reset image zoom' : 'Magnify full-screen image'}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/35 bg-[#17171E] px-3 py-1.5 text-xs font-medium text-[#FAF5E8] hover:border-[#E5B84B] hover:text-[#F4D57B] cursor-pointer"
            >
              {isMagnified ? <ZoomOut className="h-4 w-4" /> : <ZoomIn className="h-4 w-4" />}
              <span className="hidden sm:inline">{isMagnified ? '1×' : '2× Zoom'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={requestClose}
            aria-label="Close full-screen image"
            data-testid="lightbox-close-btn"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/45 bg-[#1C1C24] text-[#FAF5E8] hover:bg-[#E5B84B] hover:text-[#09090B] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Full-Screen Image / 3D Stage */}
      <div
        className="relative flex-1 min-h-0 flex items-center justify-center p-4 md:p-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            requestClose();
          }
        }}
      >
        {images.length > 1 && viewMode === '2d' && (
          <button
            type="button"
            onClick={() => {
              setActiveIndex((prev) => (prev - 1 + images.length) % images.length);
              setIsMagnified(false);
            }}
            aria-label="Previous product image"
            className="absolute left-3 md:left-6 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#121217]/90 text-[#FAF5E8] hover:border-[#E5B84B] hover:text-[#F4D57B] cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {enable3d && viewMode === '3d' ? (
          <Product3DMockup
            src={images[0] || currentImage}
            backSrc={images[1] && images[1] !== images[0] ? images[1] : undefined}
            alt={title}
            brand={brand || title}
            unit={unit}
            subCategory={subCategory}
            fallbackLabel={brand || title}
            interactiveDrag={true}
            orbitSpeed={0.62}
            showHintBadge={false}
            containerClassName="h-full max-h-[76vh] w-full max-w-3xl rounded-3xl border border-[#D4AF37]/30 shadow-2xl"
          />
        ) : (
          <div
            onPointerMove={handleImagePointerMove}
            onClick={() => setIsMagnified((prev) => !prev)}
            className={`relative h-full max-h-[76vh] w-full max-w-3xl overflow-hidden rounded-3xl border border-[#D4AF37]/30 bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F6F2E8_74%,#ECE4D2_100%)] flex items-center justify-center shadow-2xl ${
              isMagnified ? 'cursor-zoom-out' : 'cursor-zoom-in'
            }`}
          >
            <img
              src={currentImage}
              alt={title}
              referrerPolicy="no-referrer"
              style={{
                transformOrigin: `${origin.x}% ${origin.y}%`,
                transform: isMagnified ? 'scale(2.15)' : 'scale(1)',
              }}
              className="h-full w-full object-contain p-6 md:p-10 mix-blend-multiply transition-transform duration-150 ease-out select-none"
            />
          </div>
        )}

        {images.length > 1 && viewMode === '2d' && (
          <button
            type="button"
            onClick={() => {
              setActiveIndex((prev) => (prev + 1) % images.length);
              setIsMagnified(false);
            }}
            aria-label="Next product image"
            className="absolute right-3 md:right-6 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#121217]/90 text-[#FAF5E8] hover:border-[#E5B84B] hover:text-[#F4D57B] cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnails / Gesture Hint */}
      <div className="px-4 py-3 border-t border-[#D4AF37]/15 bg-[#09090B]/90 flex flex-col items-center gap-2">
        {images.length > 1 && (
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {images.slice(0, 2).map((imgUrl, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setViewMode('2d');
                  setIsMagnified(false);
                }}
                aria-label={idx === 0 ? 'Select Front image' : 'Select Back image'}
                className={`relative h-12 w-12 rounded-xl overflow-hidden border-2 bg-[#F7F4EC] cursor-pointer transition-all ${
                  idx === activeIndex && viewMode === '2d'
                    ? 'border-[#E5B84B] scale-105'
                    : 'border-[#D4AF37]/25 opacity-80 hover:opacity-100'
                }`}
              >
                <img
                  src={imgUrl}
                  alt=""
                  className="h-full w-full object-contain p-1 mix-blend-multiply"
                />
                <span className="absolute bottom-0 inset-x-0 bg-[#09090B]/80 text-[#F4D57B] text-[8px] font-semibold uppercase text-center leading-tight">
                  {idx === 0 ? 'Front' : 'Back'}
                </span>
              </button>
            ))}
          </div>
        )}
        <p className="text-[11px] text-[#A9A295]">
          {viewMode === '3d'
            ? 'Drag to rotate 3D mockup · Switch to 2D to zoom · Press × or back to close'
            : 'Tap image to zoom · Press × or swipe back to close'}
        </p>
      </div>
    </div>
  );
};
