import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Stethoscope,
  Syringe,
  ShieldCheck,
  Scissors,
  HeartPulse,
  Home,
} from 'lucide-react';
import { CLINIC_SERVICES, type ClinicService, type ServiceId } from '../data/clinicData';
import { PeekingKittenButton } from './PeekingKittenButton';

interface ServicesCarouselSectionProps {
  services?: ClinicService[];
  onBookService: (serviceId: ServiceId) => void;
  onViewServices: () => void;
}

const SERVICE_ICONS: Record<ServiceId, React.ComponentType<{ className?: string }>> = {
  'general-consultation': Stethoscope,
  vaccination: Syringe,
  deworming: ShieldCheck,
  grooming: Scissors,
  surgery: HeartPulse,
  boarding: Home,
};

function extractServiceIdFromKey(key: string | null, services: ClinicService[]): ServiceId {
  if (!key) return services[0]?.id ?? 'vaccination';
  const match = services.find((s) => key.endsWith(`-${s.id}`));
  return match ? match.id : (services[0]?.id ?? 'vaccination');
}

export const ServicesCarouselSection: React.FC<ServicesCarouselSectionProps> = ({
  services = CLINIC_SERVICES,
  onBookService,
  onViewServices,
}) => {
  const activeServices = services.length > 0 ? services : CLINIC_SERVICES;
  const loopItems = useMemo(
    () => [
      ...activeServices.map((s, idx) => ({ service: s, loopKey: `a-${idx}-${s.id}` })),
      ...activeServices.map((s, idx) => ({ service: s, loopKey: `b-${idx}-${s.id}` })),
      ...activeServices.map((s, idx) => ({ service: s, loopKey: `c-${idx}-${s.id}` })),
    ],
    [activeServices]
  );
  const sectionRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const setWidthRef = useRef<number>(1800);

  const offsetRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const isDraggingRef = useRef<boolean>(false);
  const dragStartXRef = useRef<number>(0);
  const dragLastXRef = useRef<number>(0);
  const dragDistanceRef = useRef<number>(0);
  const centeredKeyRef = useRef<string>('b-1-vaccination');

  const [centeredKey, setCenteredKey] = useState<string>('b-1-vaccination');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const measureSetWidth = () => {
    const track = trackRef.current;
    if (!track) return setWidthRef.current;
    const measured = track.scrollWidth / 3;
    if (measured > 0) {
      setWidthRef.current = measured;
    }
    return setWidthRef.current;
  };

  const getSetWidth = () => setWidthRef.current;

  useEffect(() => {
    isPausedRef.current = hoveredKey !== null || isDraggingRef.current;
  }, [hoveredKey]);

  const updateCenteredCard = () => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const vpRect = viewport.getBoundingClientRect();
    const vpCenter = vpRect.left + vpRect.width / 2;

    let closestKey = centeredKeyRef.current;
    let closestDist = Infinity;

    cardRefs.current.forEach((el, key) => {
      const rect = el.getBoundingClientRect();
      const cardCenter = rect.left + rect.width / 2;
      const dist = Math.abs(cardCenter - vpCenter);
      if (dist < closestDist) {
        closestDist = dist;
        closestKey = key;
      }
    });

    if (closestKey && closestKey !== centeredKeyRef.current) {
      centeredKeyRef.current = closestKey;
      setCenteredKey(closestKey);
    }
  };

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let running = false;
    let inView = true;
    let lastTime = performance.now();
    let lastCenterCheck = 0;

    const setWidthInit = measureSetWidth();
    if (offsetRef.current === 0 && setWidthInit > 0) {
      offsetRef.current = setWidthInit;
    }

    const tick = (now: number) => {
      if (!inView) {
        running = false;
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const track = trackRef.current;
      const setWidth = setWidthRef.current;

      if (track && setWidth > 0) {
        if (Math.abs(velocityRef.current) > 2) {
          offsetRef.current += velocityRef.current * dt;
          velocityRef.current *= Math.pow(0.06, dt);
        } else {
          velocityRef.current = 0;
          if (!isPausedRef.current && !isDraggingRef.current && !prefersReducedMotion) {
            offsetRef.current += dt * 48;
          }
        }

        while (offsetRef.current >= setWidth * 2) {
          offsetRef.current -= setWidth;
        }
        while (offsetRef.current < setWidth * 0.5) {
          offsetRef.current += setWidth;
        }
        track.style.transform = `translate3d(-${offsetRef.current.toFixed(1)}px, 0, 0)`;

        if (now - lastCenterCheck >= 140) {
          lastCenterCheck = now;
          updateCenteredCard();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (running || !inView) return;
      running = true;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    const handleResize = () => {
      measureSetWidth();
    };
    window.addEventListener('resize', handleResize, { passive: true });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && trackRef.current
        ? new ResizeObserver(() => {
            measureSetWidth();
          })
        : null;
    if (resizeObserver && trackRef.current) {
      resizeObserver.observe(trackRef.current);
    }

    const sectionEl = sectionRef.current;
    const io =
      typeof IntersectionObserver !== 'undefined' && sectionEl
        ? new IntersectionObserver(
            (entries) => {
              const visible = entries.some((entry) => entry.isIntersecting);
              inView = visible;
              if (visible) {
                startLoop();
              } else if (running) {
                cancelAnimationFrame(rafId);
                running = false;
              }
            },
            { rootMargin: '120px 0px', threshold: 0 }
          )
        : null;
    if (io && sectionEl) {
      io.observe(sectionEl);
    }

    startLoop();
    return () => {
      running = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      resizeObserver?.disconnect();
      io?.disconnect();
    };
  }, []);

  // Horizontal swipe / drag support for fast card navigation in mobile & desktop
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow direct clicks on Book Now buttons without interfering
    if ((e.target as HTMLElement).closest('button')) return;
    isDraggingRef.current = true;
    isPausedRef.current = true;
    dragStartXRef.current = e.clientX;
    dragLastXRef.current = e.clientX;
    dragDistanceRef.current = 0;
    velocityRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    const rawDx = e.clientX - dragLastXRef.current;
    dragLastXRef.current = e.clientX;
    dragDistanceRef.current += Math.abs(rawDx);

    const vp = viewportRef.current;
    const currentZoom =
      vp && vp.offsetWidth > 0 ? vp.getBoundingClientRect().width / vp.offsetWidth : 1;
    const dx = rawDx / (currentZoom || 1);

    // 1.65x swipe multiplier so horizontal swipes glide through cards quickly
    const delta = -dx * 1.65;
    offsetRef.current += delta;
    velocityRef.current = delta * 14;

    const setWidth = getSetWidth();
    if (trackRef.current && setWidth > 0) {
      while (offsetRef.current >= setWidth * 2) offsetRef.current -= setWidth;
      while (offsetRef.current < setWidth * 0.5) offsetRef.current += setWidth;
      trackRef.current.style.transform = `translate3d(-${offsetRef.current.toFixed(1)}px, 0, 0)`;
      updateCenteredCard();
    }
  };

  const handlePointerUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    isPausedRef.current = hoveredKey !== null;
  };

  const activeServiceId = extractServiceIdFromKey(hoveredKey ?? centeredKey, activeServices);

  const renderCard = (service: ClinicService, loopKey: string) => {
    const Icon = SERVICE_ICONS[service.iconKey] ?? Stethoscope;
    const isFlipped = centeredKey === loopKey || hoveredKey === loopKey;
    const imgBroken = brokenImages[service.id];

    return (
      <div
        key={loopKey}
        ref={(el) => {
          if (el) cardRefs.current.set(loopKey, el);
          else cardRefs.current.delete(loopKey);
        }}
        onMouseEnter={() => setHoveredKey(loopKey)}
        onMouseLeave={() => setHoveredKey((prev) => (prev === loopKey ? null : prev))}
        onClick={() => {
          if (dragDistanceRef.current > 10) return;
          setHoveredKey((prev) => (prev === loopKey ? null : loopKey));
        }}
        className="perspective-1200 w-[148px] h-[222px] sm:w-[230px] sm:h-[310px] md:w-[290px] md:h-[365px] shrink-0 select-none cursor-pointer"
      >
        <div
          className={`preserve-3d relative h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isFlipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Front Face: Luxury Obsidian Black & Gold-Framed Card (NO numbering) */}
          <div className="backface-hidden absolute inset-0 overflow-hidden rounded-2xl border border-[#D4AF37]/55 bg-gradient-to-b from-[#17171C] via-[#101014] to-[#08080A] p-3 md:p-6 shadow-[0_18px_38px_-14px_rgba(0,0,0,0.75)] flex flex-col items-center justify-center text-center">
            <div
              className="pointer-events-none absolute inset-2 md:inset-3 rounded-xl border border-[#D4AF37]/25"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute left-3 top-3 md:left-5 md:top-5 h-1.5 w-1.5 md:h-2 md:w-2 rotate-45 bg-[#E5B84B]/85"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute right-3 top-3 md:right-5 md:top-5 h-1.5 w-1.5 md:h-2 md:w-2 rotate-45 border border-[#E5B84B]/85"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute left-3 bottom-3 md:left-5 md:bottom-5 h-1.5 w-1.5 md:h-2 md:w-2 rotate-45 border border-[#E5B84B]/85"
              aria-hidden="true"
            />
            <span
              className="pointer-events-none absolute right-3 bottom-3 md:right-5 md:bottom-5 h-1.5 w-1.5 md:h-2 md:w-2 rotate-45 bg-[#E5B84B]/85"
              aria-hidden="true"
            />

            <div
              className="pointer-events-none absolute h-24 w-24 md:h-40 md:w-40 rounded-full opacity-35 blur-2xl"
              style={{
                background: 'radial-gradient(circle, rgba(229,184,75,0.65) 0%, rgba(229,184,75,0) 70%)',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 flex h-12 w-12 md:h-24 md:w-24 items-center justify-center rounded-xl md:rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-b from-[#1E1E24] to-[#111115] text-[#F4D57B] shadow-[inset_0_1px_0_rgba(255,235,170,0.25),0_10px_24px_rgba(0,0,0,0.55)]">
              <Icon className="h-6 w-6 md:h-12 md:w-12 stroke-[1.5]" />
            </div>

            <h3 className="relative z-10 mt-3.5 md:mt-7 font-serif-display text-[11px] md:text-base font-semibold tracking-[0.12em] md:tracking-[0.14em] text-[#FAF5E8] uppercase leading-snug">
              {service.name}
            </h3>
          </div>

          {/* Back Face: Uploaded Service Photo + Brief Description + Book Now Button */}
          <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/65 bg-[#131317] shadow-2xl">
            <div className="relative h-[86px] sm:h-32 md:h-44 w-full overflow-hidden bg-[#1D1D22]">
              {!imgBroken ? (
                <img
                  src={service.image}
                  alt={service.name}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenImages((prev) => ({ ...prev, [service.id]: true }))
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#18181D] text-[#E5B84B]">
                  <Icon className="h-8 w-8 md:h-12 md:w-12" />
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#131317] to-transparent" />
            </div>

            <div className="flex flex-1 flex-col justify-between p-2.5 pt-1.5 md:p-5 md:pt-2.5">
              <div>
                <h3 className="font-serif-display text-xs md:text-lg font-semibold text-[#F4D57B] uppercase tracking-wide leading-tight">
                  {service.name}
                </h3>
                <p className="mt-1 md:mt-1.5 text-[9.5px] md:text-xs leading-snug md:leading-relaxed text-[#CFC9BD] line-clamp-3">
                  {service.shortDescription}
                </p>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBookService(service.id);
                }}
                className="mt-1.5 md:mt-3 w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-3 py-1.5 md:px-4 md:py-2.5 text-[10.5px] md:text-xs font-semibold text-[#09090B] transition-all hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5B84B] cursor-pointer whitespace-nowrap"
              >
                Book Now
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      id="services"
      ref={sectionRef}
      className="relative border-t border-[#D4AF37]/20 bg-[#0E0E12] min-h-[calc(100svh-48px)] md:min-h-0 flex flex-col justify-start md:justify-center pt-5 pb-6 md:py-20 overflow-hidden max-md:snap-start max-md:scroll-mt-[48px]"
    >
      {/* Dynamic Background synced to the currently flipped service card, adjusted for mobile & desktop framing */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        {activeServices.map((svc) => (
          <img
            key={svc.id}
            src={svc.image}
            alt=""
            loading="lazy"
            decoding="async"
            className={`absolute inset-0 h-full w-full object-cover object-[center_28%] md:object-center transition-opacity duration-700 ease-out ${
              svc.id === activeServiceId ? 'opacity-58 md:opacity-35' : 'opacity-0'
            }`}
          />
        ))}
        {/* Mobile scrim: clear top readability, bright window behind moving service cards */}
        <div
          className="md:hidden absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,14,18,0.86) 0%, rgba(14,14,18,0.58) 34%, rgba(14,14,18,0.34) 64%, rgba(14,14,18,0.74) 100%)',
          }}
        />
        {/* Desktop scrim */}
        <div
          className="hidden md:block absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(14,14,18,0.92) 0%, rgba(14,14,18,0.72) 50%, rgba(14,14,18,0.94) 100%)',
          }}
        />
      </div>

      {/* Header with ONE ALL-CAPS Title (centered & 1-line on mobile), ONE brief Description, and View Services CTA */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 md:px-8">
        <h2 className="md:hidden text-center font-serif-display text-[clamp(14.5px,4.35vw,21px)] font-semibold leading-tight text-[#FAF5E8] uppercase tracking-tight whitespace-nowrap">
          PET CARE SERVICES &amp; TREATMENT
        </h2>

        <div className="mt-1.5 md:mt-0 flex flex-col items-center md:flex-row md:items-end md:justify-between gap-2 md:gap-4">
          <div className="min-w-0">
            <h2
              className="hidden md:block font-serif-display text-3xl md:text-4xl font-semibold leading-tight text-[#FAF5E8] uppercase tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              PET CARE SERVICES &amp; TREATMENT
            </h2>
            <p className="md:mt-2.5 max-w-2xl text-xs sm:text-sm md:text-base leading-relaxed text-[#D6D0C4] text-center md:text-left">
              Budget-Friendly veterinary consultations, vaccinations, deworming, hygienic grooming,
              sterile surgery, and supervised boarding tailored for dogs and cats.
            </p>
          </div>

          <div className="shrink-0 mt-[52px] md:mt-0">
            <PeekingKittenButton label="View Services" onClick={onViewServices} pet="puppy" />
          </div>
        </div>
      </div>

      {/* Horizontal Auto-Scrolling & Center-Flipping Carousel with Horizontal Swipe/Drag */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative z-10 my-auto md:my-0 md:mt-10 w-full overflow-hidden py-3 md:py-4 touch-pan-y cursor-grab active:cursor-grabbing"
      >
        <div
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-4 md:w-24 bg-gradient-to-r from-[#0E0E12] to-transparent"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-4 md:w-24 bg-gradient-to-l from-[#0E0E12] to-transparent"
          aria-hidden="true"
        />

        <div
          ref={trackRef}
          className="flex items-center gap-2.5 md:gap-6 will-change-transform px-3 md:px-6"
        >
          {loopItems.map(({ service, loopKey }) => renderCard(service, loopKey))}
        </div>
      </div>
    </section>
  );
};
