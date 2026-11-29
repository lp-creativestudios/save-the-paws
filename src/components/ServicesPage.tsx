import React, { useRef, useState } from 'react';
import { ArrowLeft, Check, Clock, Phone, Stethoscope } from 'lucide-react';
import { CLINIC_INFO, CLINIC_SERVICES, type ClinicService, type ServiceId } from '../data/clinicData';
import { PeekingKittenButton } from './PeekingKittenButton';
import { PersianCatStage } from './PersianCatStage';

interface ServicesPageProps {
  services?: ClinicService[];
  onBackHome: () => void;
  onBookService: (serviceId: ServiceId) => void;
  onOpenStore: () => void;
}

export const ServicesPage: React.FC<ServicesPageProps> = ({
  services = CLINIC_SERVICES,
  onBackHome,
  onBookService,
  onOpenStore,
}) => {
  const servicesPageRef = useRef<HTMLElement | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  return (
    <main ref={servicesPageRef} className="relative bg-[#09090B] min-h-[80vh] overflow-hidden">
      {/* Store Front Background Image */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden flex items-center justify-center" aria-hidden="true">
        <img
          src="/assets/aistudio/Store_front_8e2f20e2.png"
          alt="Save The Paws Store Front"
          className="h-full w-full object-contain opacity-30 md:opacity-40"
        />
        <div className="absolute inset-0 bg-[#09090B]/82" />
      </div>

      {/* Page Header */}
      <div data-testid="services-header-box" className="relative z-10 border-b border-[#D4AF37]/25 bg-[#101014]/92 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 md:px-8 py-8 md:py-12">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#E5B84B] hover:text-[#F4D57B] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </button>

          <div className="mt-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h1 className="font-serif-display text-3xl sm:text-4xl md:text-5xl font-semibold text-[#FAF5E8] uppercase tracking-tight">
                VETERINARY &amp; GROOMING SERVICES
              </h1>
              <p className="mt-2.5 md:mt-3 max-w-2xl text-sm md:text-base leading-relaxed text-[#C7C1B5]">
                Thoughtful, hygienic care for dogs and cats at every stage of life. Select any
                service below to book your appointment with preselected clinic details.
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-2.5 md:gap-3 pt-10 sm:pt-11 shrink-0">
              <a
                href={`tel:${CLINIC_INFO.phoneDial}`}
                className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-[#16161B] px-4 py-2 md:px-5 md:py-2.5 text-xs font-semibold text-[#F4D57B] hover:bg-[#D4AF37]/15 tabular-nums whitespace-nowrap"
              >
                <Phone className="h-3.5 w-3.5 text-[#E5B84B]" />
                <span>+91 {CLINIC_INFO.phoneDisplay}</span>
              </a>
              <PeekingKittenButton label="Open Store" onClick={onOpenStore} size="sm" />
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Service Cards */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 md:px-8 py-8 md:py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
          {services.map((service) => {
            const imgBroken = brokenImages[service.id];
            return (
              <article
                key={service.id}
                className="flex flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#131318] shadow-lg"
              >
                <div className="aspect-[16/9] w-full overflow-hidden bg-[#1D1D24]">
                  {!imgBroken ? (
                    <img
                      src={service.image}
                      alt={service.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImages((prev) => ({ ...prev, [service.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#18181D] text-[#E5B84B]">
                      <Stethoscope className="h-12 w-12" />
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-5 md:p-7">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#E5B84B]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#E5B84B]" aria-hidden="true" />
                        {service.duration}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#B5AFA2]">{service.suitability}</span>
                    </div>

                    <h2 className="mt-2 font-serif-display text-xl md:text-2xl font-semibold text-[#FAF5E8]">
                      {service.name}
                    </h2>
                    <p className="mt-2 md:mt-2.5 text-xs md:text-sm leading-relaxed text-[#CFC9BD]">
                      {service.fullDescription}
                    </p>

                    <ul className="mt-4 space-y-1.5 md:space-y-2 border-t border-[#D4AF37]/20 pt-3.5 md:pt-4">
                      {service.included.map((item: string) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-xs md:text-sm text-[#D6D0C4]"
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#E5B84B]" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-5 md:mt-6 pt-2">
                    <button
                      type="button"
                      onClick={() => onBookService(service.id)}
                      className="w-full rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 md:py-3 text-sm font-semibold text-[#09090B] transition-all hover:brightness-110 cursor-pointer"
                    >
                      Book Now
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Clinic Visit Preparation Strip */}
        <div className="mt-8 md:mt-12 rounded-2xl border border-[#D4AF37]/30 bg-[#111115] p-5 md:p-8">
          <h3 className="font-serif-display text-lg md:text-xl font-semibold text-[#F4D57B] uppercase tracking-tight">
            PREPARING FOR YOUR CLINIC VISIT
          </h3>
          <p className="mt-2 md:mt-2.5 max-w-4xl text-xs md:text-sm leading-relaxed text-[#CFC9BD]">
            Please bring prior vaccination booklets, lab reports, or current supplement names for
            continuity of care. Dogs should arrive on a secure collar or harness and cats inside a
            ventilated carrier during our daily clinic windows (9:30 AM – 2:00 PM and 6:30 PM –
            10:30 PM on Mollargate Road, Santoshpur).
          </p>
        </div>
      </div>

      <PersianCatStage sectionRef={servicesPageRef} targetSelector='[data-testid="services-header-box"]' />
    </main>
  );
};
