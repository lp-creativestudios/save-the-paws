import React, { useRef, useState } from 'react';
import { Clock, ExternalLink, Mail, MapPin, Phone, Star } from 'lucide-react';
import { CLINIC_INFO } from '../data/clinicData';
import { BrandLogo } from './BrandLogo';
import { PersianCatStage } from './PersianCatStage';

export const AboutSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [founderImgFailed, setFounderImgFailed] = useState(false);

  return (
    <section
      id="about"
      ref={sectionRef}
      className="relative overflow-hidden border-t border-[#D4AF37]/20 bg-[#0E0E12] min-h-[calc(100svh-48px)] md:min-h-0 flex flex-col justify-start md:justify-center pt-4 pb-16 md:pt-20 md:pb-32 max-md:snap-start max-md:scroll-mt-[48px]"
    >
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        <div
          className="md:hidden absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 95% 52% at 50% 34%, rgba(229,184,75,0.13) 0%, rgba(212,175,55,0.04) 45%, rgba(14,14,18,0) 78%)',
          }}
        />
        <div
          className="hidden md:block absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 60% 65% at 72% 50%, rgba(229,184,75,0.09) 0%, rgba(14,14,18,0) 75%)',
          }}
        />
      </div>

      <div className="relative z-10 mx-auto w-full max-w-7xl px-3.5 md:px-8">
        {/* Mobile-only Title First (Center Aligned) */}
        <h2 className="md:hidden mb-2.5 text-center font-serif-display text-[22px] font-semibold text-[#FAF5E8] uppercase tracking-tight">
          ABOUT SAVE THE PAWS
        </h2>

        <div className="grid grid-cols-12 gap-3 md:gap-8 items-stretch">
          {/* Left Column (PC) / Second Item (Mobile): Embedded Map + Top-Left Floating Business Card */}
          <div
            data-testid="about-map-card"
            className="relative h-[185px] md:h-auto md:min-h-[430px] overflow-hidden rounded-xl md:rounded-2xl border border-[#D4AF37]/35 bg-[#15151A] shadow-lg col-span-12 md:col-span-5"
          >
            <iframe
              title="Save The Paws Clinic Location on Google Maps"
              src={CLINIC_INFO.mapEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-full w-full md:min-h-[430px] border-0"
            />

            {/* Floating Business Info Overlay Card */}
            <div className="absolute left-2 top-2 md:left-4 md:top-4 z-10 max-w-[162px] md:max-w-[270px] rounded-lg md:rounded-xl border border-[#D4AF37]/50 bg-[#101014]/94 p-2 md:p-4 shadow-2xl backdrop-blur-md">
              <div className="flex items-start gap-1.5 md:gap-2.5">
                <span className="md:hidden shrink-0">
                  <BrandLogo variant="dark" size={24} />
                </span>
                <span className="hidden md:inline-flex shrink-0">
                  <BrandLogo variant="dark" size={46} />
                </span>
                <div className="min-w-0">
                  <p className="font-serif-display text-[10px] md:text-sm font-bold tracking-wide text-[#F4D57B] truncate">
                    SAVE THE PAWS
                  </p>
                  <p className="mt-0.5 text-[8.5px] md:text-[11px] leading-snug text-[#CFC9BD] line-clamp-2">
                    {CLINIC_INFO.shortAddress}
                  </p>
                </div>
              </div>

              <div className="mt-1 md:mt-2.5 flex items-center gap-1 md:gap-1.5 text-[9.5px] md:text-xs font-semibold text-[#FAF5E8]">
                <span className="tabular-nums">4.8</span>
                <Star className="h-2.5 w-2.5 md:h-3.5 md:w-3.5 fill-[#E5B84B] text-[#E5B84B]" aria-hidden="true" />
                <span className="font-normal text-[#A9A295]">Google Maps</span>
              </div>

              <a
                href={CLINIC_INFO.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 md:mt-3 inline-flex w-full items-center justify-center gap-1 md:gap-1.5 rounded-md md:rounded-lg bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-2 py-1 md:px-3 md:py-2 text-[9.5px] md:text-xs font-semibold text-[#09090B] transition-all hover:brightness-110"
              >
                <ExternalLink className="h-2.5 w-2.5 md:h-3.5 md:w-3.5" aria-hidden="true" />
                <span>Open in Maps</span>
              </a>
            </div>
          </div>

          {/* Right Column: Title (PC), Founder Portrait & Bio (Brief on Mobile), Hours & Contact */}
          <div
            data-testid="about-info-card"
            className="flex flex-col justify-between rounded-xl md:rounded-2xl border border-[#D4AF37]/35 bg-[#131318] p-3 md:p-8 col-span-12 md:col-span-7"
          >
            <div>
              <h2 className="hidden md:block font-serif-display text-3xl md:text-4xl font-semibold text-[#FAF5E8] uppercase tracking-tight">
                ABOUT SAVE THE PAWS
              </h2>

              <div className="md:mt-5 flex flex-row items-center gap-3 md:gap-5">
                <div className="h-[72px] w-[72px] sm:h-28 sm:w-32 md:h-40 md:w-44 shrink-0 overflow-hidden rounded-lg md:rounded-xl border border-[#D4AF37]/40 bg-[#1B1B21]">
                  {!founderImgFailed ? (
                    <img
                      src={CLINIC_INFO.founder.image}
                      alt={CLINIC_INFO.founder.name}
                      referrerPolicy="no-referrer"
                      onError={() => setFounderImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#18181D] text-xs font-semibold text-[#E5B84B]">
                      Clinic Founder
                    </div>
                  )}
                </div>
                <p className="md:hidden text-[11px] leading-snug text-[#CFC9BD]">
                  <strong className="font-semibold text-[#F4D57B]">
                    Meet the Founders — {CLINIC_INFO.founder.name}:
                  </strong>{' '}
                  Stress-free veterinary diagnostics and a trusted neighborhood pet store in Santoshpur—known for gentle hands, transparent guidance, and hygienic suites.
                </p>
                <p className="hidden md:block text-sm leading-relaxed text-[#CFC9BD]">
                  <strong className="font-semibold text-[#F4D57B]">
                    Meet the Founders — {CLINIC_INFO.founder.name}:
                  </strong>{' '}
                  {CLINIC_INFO.founder.bio}
                </p>
              </div>

              {/* Hours Schedule Panel */}
              <div className="mt-2.5 md:mt-6 rounded-lg md:rounded-xl border border-[#D4AF37]/25 bg-[#0B0B0E] p-2.5 md:p-5">
                <div className="flex flex-wrap items-center justify-between gap-1 md:gap-2 border-b border-[#D4AF37]/20 pb-1.5 md:pb-3">
                  <div className="flex items-center gap-1.5 md:gap-2 text-[11px] md:text-sm font-semibold text-[#FAF5E8]">
                    <Clock className="h-3.5 w-3.5 md:h-4 md:w-4 text-[#E5B84B] shrink-0" aria-hidden="true" />
                    <span>{CLINIC_INFO.hoursSummary}</span>
                  </div>
                  <span className="hidden sm:inline text-[10px] md:text-[11px] text-[#A9A295]">
                    {CLINIC_INFO.hoursHolidayNote}
                  </span>
                </div>

                <div className="mt-1.5 md:mt-3 grid grid-cols-2 md:grid-cols-4 gap-x-2 md:gap-x-4 gap-y-1 md:gap-y-2">
                  {CLINIC_INFO.dailyHours.map((item) => (
                    <div key={item.day} className="text-[10px] md:text-xs leading-tight">
                      <span className="font-semibold text-[#F4D57B]">{item.day}:</span>{' '}
                      <span className="text-[#CFC9BD] tabular-nums">{item.hours}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Contact Strip */}
            <div className="mt-2.5 md:mt-6 grid grid-cols-1 md:grid-cols-2 gap-1.5 md:gap-4 border-t border-[#D4AF37]/25 pt-2 md:pt-5">
              <div className="flex items-start gap-2 text-[10.5px] md:text-sm text-[#CFC9BD]">
                <MapPin className="mt-0.5 h-3.5 w-3.5 md:h-4 md:w-4 shrink-0 text-[#E5B84B]" aria-hidden="true" />
                <a
                  href={CLINIC_INFO.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#F4D57B] hover:underline leading-snug"
                >
                  {CLINIC_INFO.address}
                </a>
              </div>

              <div className="flex flex-col gap-1 md:gap-2 text-[10.5px] md:text-sm text-[#CFC9BD]">
                <a
                  href={`tel:${CLINIC_INFO.phoneDial}`}
                  className="inline-flex items-center gap-1.5 md:gap-2 font-medium text-[#FAF5E8] hover:text-[#F4D57B] tabular-nums"
                >
                  <Phone className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0 text-[#E5B84B]" aria-hidden="true" />
                  <span>+91 {CLINIC_INFO.phoneDisplay}</span>
                </a>
                <a
                  href={`mailto:${CLINIC_INFO.email}`}
                  className="inline-flex items-center gap-1.5 md:gap-2 hover:text-[#F4D57B]"
                >
                  <Mail className="h-3.5 w-3.5 md:h-4 md:w-4 shrink-0 text-[#E5B84B]" aria-hidden="true" />
                  <span>{CLINIC_INFO.email}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      <PersianCatStage sectionRef={sectionRef} targetSelector='[data-testid="about-info-card"]' />
    </section>
  );
};
