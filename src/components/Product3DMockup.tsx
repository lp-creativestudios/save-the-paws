import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Rotate3d, ZoomIn } from 'lucide-react';
import type { SubCategory } from '../data/storeData';
import { hashStringToPhase, inferMockupShape, type MockupShape } from '../utils/product3d';

import type { DetectedMockupInfo } from '../utils/product3dMockupEngine';

type MockupEngine = ReturnType<
  typeof import('../utils/product3dMockupEngine')['getProduct3DMockupEngine']
>;

let enginePromise: Promise<MockupEngine> | null = null;
function loadProduct3DMockupEngine(): Promise<MockupEngine> {
  if (!enginePromise) {
    enginePromise = import('../utils/product3dMockupEngine').then((mod) =>
      mod.getProduct3DMockupEngine()
    );
  }
  return enginePromise;
}

interface Product3DMockupProps {
  src: string;
  backSrc?: string;
  alt: string;
  brand: string;
  unit?: string;
  subCategory?: SubCategory | string;
  fallbackLabel: string;
  broken?: boolean;
  soldOut?: boolean;
  zoomScale?: number;
  orbitSpeed?: number;
  containerClassName?: string;
  ariaLabel?: string;
  onImageError?: () => void;
  onOpenLightbox?: () => void;
  onShapeDetected?: (info: DetectedMockupInfo) => void;
  showHintBadge?: boolean;
  interactiveDrag?: boolean;
  enable3d?: boolean;
  variant?: 'studio' | 'floating';
  children?: React.ReactNode;
}

export const Product3DMockup: React.FC<Product3DMockupProps> = ({
  src,
  backSrc,
  alt,
  brand,
  unit = '',
  subCategory,
  fallbackLabel,
  broken = false,
  soldOut = false,
  zoomScale = 1.9,
  orbitSpeed = 0.78,
  containerClassName = '',
  ariaLabel,
  onImageError,
  onOpenLightbox,
  onShapeDetected,
  showHintBadge = true,
  interactiveDrag = false,
  enable3d = true,
  variant = 'studio',
  children,
}) => {
  const uniqueId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MockupEngine | null>(null);
  const onShapeDetectedRef = useRef(onShapeDetected);
  onShapeDetectedRef.current = onShapeDetected;
  const [nearViewport, setNearViewport] = useState(interactiveDrag);
  const [isZooming, setIsZooming] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const [hasRendered3D, setHasRendered3D] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    yaw: number;
    pitch: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    yaw: 0,
    pitch: 0.04,
  });

  const shape: MockupShape = useMemo(
    () => inferMockupShape({ name: alt, unit, subCategory }),
    [alt, unit, subCategory]
  );

  const phaseRad = useMemo(
    () => hashStringToPhase(`${brand}-${alt}-${unit}`),
    [brand, alt, unit]
  );

  // Defer downloading Three.js engine until this mockup approaches the viewport
  useEffect(() => {
    if (!enable3d || nearViewport) return;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setNearViewport(true);
      return;
    }

    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || 900;
    if (rect.top <= vh + 280 && rect.bottom >= -280) {
      setNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: '280px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [enable3d, nearViewport]);

  // Register canvas with singleton Three.js 3D mockup engine once near viewport
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enable3d) {
      setHasRendered3D(false);
      return;
    }
    if (!nearViewport || !canvas || !src || broken) return;

    let cancelled = false;
    let markedRendered = false;

    void loadProduct3DMockupEngine().then((engine) => {
      if (cancelled) return;
      engineRef.current = engine;
      if (!engine.isAvailable()) {
        setWebglUnavailable(true);
        return;
      }

      engine.register({
        id: uniqueId,
        canvas,
        imageSrc: src,
        backImageSrc: backSrc,
        shape,
        name: alt,
        subCategory: typeof subCategory === 'string' ? subCategory : undefined,
        brand,
        unit,
        paused: isZooming,
        manualYawRad: null,
        manualPitchRad: 0.04,
        orbitSpeed,
        phaseRad,
        onFrameRendered: () => {
          if (!markedRendered) {
            markedRendered = true;
            setHasRendered3D(true);
          }
        },
        onShapeDetected: (info) => {
          onShapeDetectedRef.current?.(info);
        },
      });

      if (!engine.isAvailable()) {
        setWebglUnavailable(true);
      }
    });

    return () => {
      cancelled = true;
      engineRef.current?.unregister(uniqueId);
    };
  }, [enable3d, nearViewport, uniqueId, src, backSrc, broken, shape, alt, subCategory, brand, unit, orbitSpeed, phaseRad]);

  // Sync hover-pause state to the engine without tearing down registration
  useEffect(() => {
    engineRef.current?.update(uniqueId, { paused: isZooming });
  }, [uniqueId, isZooming]);

  const updateOriginFromPointer = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin({ x, y });
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || broken || interactiveDrag) return;
    updateOriginFromPointer(e);
    setIsZooming(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!interactiveDrag) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      yaw: dragRef.current.yaw,
      pitch: dragRef.current.pitch,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (interactiveDrag && dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        dragRef.current.moved = true;
      }
      const nextYaw = dragRef.current.yaw + dx * 0.012;
      const nextPitch = Math.max(-0.45, Math.min(0.45, dragRef.current.pitch + dy * 0.008));
      dragRef.current.startX = e.clientX;
      dragRef.current.startY = e.clientY;
      dragRef.current.yaw = nextYaw;
      dragRef.current.pitch = nextPitch;
      engineRef.current?.update(uniqueId, {
        manualYawRad: nextYaw,
        manualPitchRad: nextPitch,
      });
      return;
    }

    if (e.pointerType !== 'mouse' || broken || interactiveDrag) return;
    updateOriginFromPointer(e);
    if (!isZooming) setIsZooming(true);
  };

  const handlePointerUp = () => {
    if (!interactiveDrag || !dragRef.current.active) return;
    dragRef.current.active = false;
    // Resume smooth auto-orbit after releasing drag
    window.setTimeout(() => {
      if (!dragRef.current.active) {
        engineRef.current?.update(uniqueId, { manualYawRad: null });
      }
    }, 1200);
  };

  const handlePointerLeave = () => {
    if (interactiveDrag && dragRef.current.active) {
      handlePointerUp();
    }
    setIsZooming(false);
    setOrigin({ x: 50, y: 50 });
  };

  const isClickable = Boolean(onOpenLightbox);

  const isFloating = variant === 'floating';

  const innerContent = (
    <>
      {isFloating && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 bottom-0 h-[44%] rounded-full opacity-80 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background:
              'radial-gradient(ellipse 70% 50% at 50% 68%, rgba(229,184,75,0.16) 0%, rgba(212,175,55,0.05) 48%, rgba(9,9,11,0) 78%)',
          }}
        />
      )}

      {children}

      {!broken ? (
        <>
          {/* Live Auto-Orbiting 3D Packaging Mockup Canvas */}
          {enable3d && !webglUnavailable && (
            <canvas
              ref={canvasRef}
              data-testid="product-3d-canvas"
              data-shape={shape}
              data-orbit-deg="0"
              aria-hidden="true"
              style={{
                transformOrigin: `${origin.x}% ${origin.y}%`,
                transform: isZooming ? `scale(${zoomScale})` : 'scale(1)',
              }}
              className={`relative z-[1] h-full w-full object-contain transition-transform duration-200 ease-out will-change-transform select-none pointer-events-none ${
                hasRendered3D ? 'opacity-100' : 'opacity-0'
              } ${
                isFloating
                  ? 'drop-shadow-[0_18px_22px_rgba(0,0,0,0.68)]'
                  : ''
              } ${soldOut ? 'opacity-55 grayscale-[30%]' : ''}`}
            />
          )}

          {/* Crisp 2D studio image shown when 3D is disabled, while 3D loads, or if WebGL unavailable */}
          {(!enable3d || !hasRendered3D || webglUnavailable) && (
            <img
              src={src}
              alt={alt}
              data-testid={!enable3d ? 'product-2d-image' : undefined}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={onImageError}
              style={{
                transformOrigin: `${origin.x}% ${origin.y}%`,
                transform: isZooming ? `scale(${zoomScale})` : 'scale(1)',
              }}
              className={`absolute inset-0 z-[1] h-full w-full object-contain transition-transform duration-200 ease-out select-none pointer-events-none ${
                isFloating
                  ? 'p-2 drop-shadow-[0_18px_22px_rgba(0,0,0,0.65)]'
                  : 'p-3 mix-blend-multiply'
              } ${soldOut ? 'opacity-55 grayscale-[30%]' : ''}`}
            />
          )}
        </>
      ) : (
        <div className="flex h-full w-full items-center justify-center p-4 text-center">
          <span className="font-serif-display text-lg font-medium text-[#E5B84B]">
            {fallbackLabel}
          </span>
        </div>
      )}

      {showHintBadge && !broken && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 rounded-full bg-[#09090B]/78 border border-[#D4AF37]/40 px-2 py-0.5 text-[9.5px] font-medium text-[#F4D57B] transition-opacity duration-150"
        >
          {isZooming || !enable3d ? (
            <>
              <ZoomIn className="h-3 w-3" />
              <span>{isZooming ? 'Click to open' : 'Zoom'}</span>
            </>
          ) : (
            <>
              <Rotate3d className="h-3 w-3" />
              <span>3D</span>
            </>
          )}
        </span>
      )}
    </>
  );

  const stageBgClass = isFloating
    ? 'bg-transparent overflow-visible'
    : 'overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#FFFFFF_0%,#F6F2E8_74%,#ECE4D2_100%)]';

  if (!isClickable) {
    return (
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        data-zooming={isZooming ? 'true' : 'false'}
        data-variant={variant}
        className={`relative ${stageBgClass} flex items-center justify-center ${
          interactiveDrag ? 'cursor-grab active:cursor-grabbing' : ''
        } ${containerClassName}`}
      >
        {innerContent}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative ${containerClassName}`}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (dragRef.current.moved) {
            dragRef.current.moved = false;
            return;
          }
          setIsZooming(false);
          onOpenLightbox?.();
        }}
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        aria-label={
          ariaLabel ||
          (enable3d
            ? `Open full-screen 3D view of ${alt}`
            : `Open full-screen image of ${alt}`)
        }
        data-zooming={isZooming ? 'true' : 'false'}
        data-variant={variant}
        data-mode={enable3d ? '3d' : '2d'}
        className={`group/zoom relative h-full w-full ${stageBgClass} flex items-center justify-center cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B84B]/70 rounded-xl`}
      >
        {innerContent}
      </button>
    </div>
  );
};
