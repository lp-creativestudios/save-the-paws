import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { GOOGLE_REVIEWS } from '../data/clinicData';

const ReviewsBookCanvas = lazy(() =>
  import('./ReviewsBookCanvas').then((m) => ({ default: m.ReviewsBookCanvas }))
);

export const ReviewsBookSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [shouldLoadCanvas, setShouldLoadCanvas] = useState(false);
  const [inView, setInView] = useState(false);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [spreadIndex, setSpreadIndex] = useState(0);

  const [manualRevision, setManualRevision] = useState(0);
  const spreadRef = useRef(spreadIndex);
  spreadRef.current = spreadIndex;

  const totalSpreads = Math.ceil(GOOGLE_REVIEWS.length / 2);

  // Trigger continuous book cycle once scrolled into viewport (IntersectionObserver + scroll fallback)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const checkVisible = () => {
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      if (rect.top < vh * 0.92 && rect.bottom > vh * 0.08) {
        setInView(true);
        return true;
      }
      return false;
    };

    if (checkVisible()) return;

    let preloadObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      preloadObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setShouldLoadCanvas(true);
            preloadObserver?.disconnect();
          }
        },
        { rootMargin: '360px 0px' }
      );
      preloadObserver.observe(el);
    } else {
      setShouldLoadCanvas(true);
    }

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            setShouldLoadCanvas(true);
            setInView(true);
            observer?.disconnect();
          }
        },
        { threshold: 0.06 }
      );
      observer.observe(el);
    }

    const onScrollOrResize = () => {
      if (checkVisible()) {
        setShouldLoadCanvas(true);
        observer?.disconnect();
        preloadObserver?.disconnect();
        window.removeEventListener('scroll', onScrollOrResize);
        window.removeEventListener('resize', onScrollOrResize);
      }
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      preloadObserver?.disconnect();
      observer?.disconnect();
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, []);

  // Continuous loop: Auto-open from cover -> turn pages one by one -> close cover -> wait 1s -> repeat
  // Resumes smoothly from the user's current spread after manual click or swipe
  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    let timerId = 0;

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        timerId = window.setTimeout(resolve, ms);
      });

    const runCycle = async () => {
      if (manualRevision > 0) {
        // User just clicked or swiped: give time to read, then continue auto-turning from current spread
        await wait(2400);
        if (cancelled) return;

        const currentStart = spreadRef.current;
        for (let step = currentStart; step < totalSpreads; step++) {
          if (step < totalSpreads - 1) {
            setSpreadIndex(step + 1);
            await wait(2000);
            if (cancelled) return;
          }
        }

        setIsBookOpen(false);
        await wait(1050);
        if (cancelled) return;

        setSpreadIndex(0);
        await wait(1000);
        if (cancelled) return;
      } else {
        // Initial brief pause showing the embossed closed cover before auto-opening
        await wait(300);
      }

      while (!cancelled) {
        // 1. Auto-open from embossed cover
        setSpreadIndex(0);
        setIsBookOpen(true);
        await wait(1150);
        if (cancelled) break;

        // 2. Turn pages one by one through all spreads
        for (let step = 0; step < totalSpreads; step++) {
          await wait(2000);
          if (cancelled) break;
          if (step < totalSpreads - 1) {
            setSpreadIndex(step + 1);
          }
        }
        if (cancelled) break;

        // 3. Close book cover cleanly
        setIsBookOpen(false);
        await wait(1050);
        if (cancelled) break;

        // Reset to first spread quietly while cover is closed, then pause 1 second before repeating
        setSpreadIndex(0);
        await wait(1000);
      }
    };

    runCycle();

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [inView, totalSpreads, manualRevision]);

  const handleToggleOpen = () => {
    setInView(true);
    setIsBookOpen((prev) => !prev);
    setManualRevision((rev) => rev + 1);
  };

  const handleNextSpread = () => {
    setInView(true);
    setIsBookOpen(true);
    setSpreadIndex((prev) => (prev + 1) % totalSpreads);
    setManualRevision((rev) => rev + 1);
  };

  const handlePrevSpread = () => {
    setInView(true);
    setIsBookOpen(true);
    setSpreadIndex((prev) => (prev - 1 + totalSpreads) % totalSpreads);
    setManualRevision((rev) => rev + 1);
  };

  const leftReview = GOOGLE_REVIEWS[(spreadIndex * 2) % GOOGLE_REVIEWS.length];
  const rightReview = GOOGLE_REVIEWS[(spreadIndex * 2 + 1) % GOOGLE_REVIEWS.length];

  return (
    <section
      id="reviews"
      ref={sectionRef}
      data-in-view={String(inView)}
      className="relative border-t border-[#D4AF37]/20 bg-[#09090B] min-h-[calc(100svh-48px)] md:min-h-0 flex flex-col justify-center py-6 md:py-20 overflow-hidden max-md:snap-start max-md:scroll-mt-[48px]"
    >
      {/* Store Front Background Image */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden flex items-center justify-center" aria-hidden="true">
        <img
          src="/assets/aistudio/Store_front_8e2f20e2.webp"
          alt="Save The Paws Store Front"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain opacity-30 md:opacity-40"
        />
        <div className="absolute inset-0 bg-[#09090B]/82" />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-6xl px-1.5 md:px-8">
        <div data-testid="reviews-header" className="px-2 md:px-0 text-center">
          <h2
            className="font-serif-display text-2xl sm:text-3xl md:text-4xl font-semibold text-[#FAF5E8] uppercase tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            STORIES FROM SANTOSHPUR PET PARENTS
          </h2>
          <p className="mx-auto mt-1.5 md:mt-2.5 max-w-2xl text-xs sm:text-sm md:text-base leading-relaxed text-[#C7C1B5]">
            Real Google reviews from pet parents across Santoshpur &amp; Maheshtala—our embossed
            guestbook opens automatically and lets you click or swipe any page.
          </p>
        </div>

        {/* 3D Hardcover Book Stage on Lectern Stand (click or swipe to turn pages; zero buttons) */}
        <div className="mt-2 md:mt-6 flex flex-col items-center">
          {shouldLoadCanvas || inView ? (
            <Suspense
              fallback={
                <div
                  className="h-[340px] sm:h-[400px] md:h-[460px] w-full flex items-center justify-center"
                  aria-hidden="true"
                />
              }
            >
              <ReviewsBookCanvas
                reviews={GOOGLE_REVIEWS}
                spreadIndex={spreadIndex}
                isBookOpen={isBookOpen}
                onToggleOpen={handleToggleOpen}
                onNextSpread={handleNextSpread}
                onPrevSpread={handlePrevSpread}
              />
            </Suspense>
          ) : (
            <div
              className="h-[340px] sm:h-[400px] md:h-[460px] w-full"
              aria-hidden="true"
            />
          )}

          {/* Screen-reader accessible mirror of visible spread */}
          <div className="sr-only" aria-live="polite">
            {leftReview.reviewer}: {leftReview.text} {rightReview.reviewer}: {rightReview.text}
          </div>
        </div>
      </div>
    </section>
  );
};
