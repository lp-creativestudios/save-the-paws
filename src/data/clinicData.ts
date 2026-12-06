export type ServiceId =
  | 'general-consultation'
  | 'vaccination'
  | 'deworming'
  | 'grooming'
  | 'surgery'
  | 'boarding';

export interface ClinicService {
  id: ServiceId;
  name: string;
  shortDescription: string;
  fullDescription: string;
  duration: string;
  suitability: string;
  included: string[];
  image: string;
  iconKey: ServiceId;
}

export interface StatMetric {
  id: string;
  value: string;
  label: string;
  detail: string;
}

export interface GoogleReview {
  id: string;
  reviewer: string;
  profilePhoto: string;
  rating: number;
  text: string;
}

export interface PetBrandLogo {
  name: string;
  tagline: string;
}

export const CLINIC_INFO = {
  name: 'Save The Paws',
  phoneDisplay: '98044 42232',
  phoneDial: '+919804442232',
  whatsappUrl: 'https://wa.me/919804442232',
  // Temporary WhatsApp recipient for Booking & Pickup Order confirmations (swap to client's number later)
  bookingOrdersWhatsappNumber: '916290449737',
  bookingOrdersWhatsappDisplay: '+91 6290449737',
  email: 'savethepaws2026@gmail.com',
  address:
    'Block - B, Mollargate Rd, beside Kasturi Memorial Hospital, Santoshpur Govt Colony, Rampur, Santoshpur, Kolkata, Maheshtala, West Bengal 700142',
  shortAddress:
    'Block - B, Mollargate Rd, beside Kasturi Memorial Hospital, Santoshpur, Kolkata 700142',
  hoursSummary: '9:30 AM – 2:00 PM & 6:30 PM – 10:30 PM · Open Daily',
  hoursHolidayNote: 'Hours on public holidays (such as Guru Nanak Gurpurab) may differ.',
  dailyHours: [
    { day: 'Sun', hours: '9:30 AM – 2 PM, 6:30 – 10:30 PM' },
    { day: 'Mon', hours: '9:30 AM – 2 PM, 6:30 – 10:30 PM' },
    { day: 'Tue', hours: '9:30 AM – 2 PM, 6:30 – 10:30 PM' },
    { day: 'Wed', hours: '9:30 AM – 2 PM, 6:30 – 10:30 PM' },
    { day: 'Thu', hours: '9:30 AM – 2 PM, 6:30 – 10:30 PM' },
    { day: 'Fri', hours: '9:30 AM – 2 PM, 6:30 – 10:30 PM' },
    { day: 'Sat', hours: '9:30 AM – 2 PM, 6:30 – 10:30 PM' },
  ],
  facebookUrl: 'https://www.facebook.com/p/Save-The-Paws-61589501282617/',
  instagramUrl: 'https://www.instagram.com/savethepawsofficial/',
  googleMapsUrl:
    'https://www.google.com/maps/place/Save+the+paws/@22.5154993,88.2685218,17z/data=!3m1!4b1!4m6!3m5!1s0x3a027baad539b6a1:0x5ac7be0723e65f61!8m2!3d22.5154993!4d88.2711021!16s%2Fg%2F11vj90dtcg?entry=ttu&g_ep=EgoyMDI2MTEyMi4wIKXMDSoASAFQAw%3D%3D',
  mapEmbedUrl:
    'https://www.google.com/maps?q=22.5154993,88.2711021&z=16&output=embed',
  heroImage: '/assets/aistudio/Hero_Banner_1635dacb.webp',
  founder: {
    name: 'Save The Paws Founder & Veterinary Team',
    role: 'Clinic Director & Lead Veterinary Care · Santoshpur, Kolkata',
    bio: 'Founded with a singular dedication to ethical, stress-free companion care in Santoshpur, Save The Paws pairs experienced veterinary diagnostics with an authentic neighborhood pet store. Pet parents know us for gentle hands, transparent guidance, hygienic treatment suites, and genuine affection for every dog and cat who walks through our doors.',
    image: '/assets/founder-portrait.webp',
  },
};

export const HERO_STATS: StatMetric[] = [
  {
    id: 'legacy',
    value: '4',
    label: 'Years of Legacy',
    detail: 'Trusted veterinary care & pet nutrition in Santoshpur',
  },
  {
    id: 'brands',
    value: '50+',
    label: 'Certified Brands',
    detail: 'Vet-approved nutrition, treats & care essentials',
  },
  {
    id: 'rating',
    value: '4.8 ★',
    label: 'Google Rating',
    detail: 'Verified 5-star care on Google Maps',
  },
  {
    id: 'pets',
    value: '1200+',
    label: 'Happy Pets',
    detail: 'Dogs and cats treated, groomed & boarded',
  },
];

export const CLINIC_SERVICES: ClinicService[] = [
  {
    id: 'general-consultation',
    name: 'General Consultation',
    shortDescription:
      'Comprehensive nose-to-tail checkups, diagnostics, and personalized nutrition advice from caring vets.',
    fullDescription:
      'Thorough physical examinations covering coat, eyes, ears, dental health, heart, and digestive wellness—paired with clear, practical diet and preventive guidance tailored to your pet’s age and breed.',
    duration: '25–30 mins',
    suitability: 'Dogs & Cats · All Ages',
    included: [
      'Full vitals & physical examination',
      'Skin, ear, and dental health check',
      'Personalized diet & lifestyle chart',
      'Follow-up recovery guidance',
    ],
    image: '/assets/aistudio/General_Consultation_83a002be.webp',
    iconKey: 'general-consultation',
  },
  {
    id: 'vaccination',
    name: 'Vaccination',
    shortDescription:
      'Safe, temperature-controlled puppy, kitten, and annual booster immunization protocols.',
    fullDescription:
      'Complete core and lifestyle immunization plans for puppies, kittens, and adult companions using cold-chain-verified vaccines, complete with documented health cards and automated booster reminders.',
    duration: '15–20 mins',
    suitability: 'Puppies, Kittens & Adult Pets',
    included: [
      'Pre-vaccine wellness check',
      'DHPPiL, Rabies & FVRCP protocols',
      'Official stamped vaccination booklet',
      'Post-shot comfort monitoring',
    ],
    image: '/assets/aistudio/Vaccination_ab75cd41.webp',
    iconKey: 'vaccination',
  },
  {
    id: 'deworming',
    name: 'Deworming',
    shortDescription:
      'Gentle internal parasite prevention and seasonal tick-and-flea protection schedules.',
    fullDescription:
      'Weight-calibrated oral and topical parasite control designed to protect puppies, kittens, and adult pets from roundworms, tapeworms, hookworms, and seasonal external parasites.',
    duration: '15 mins',
    suitability: 'Dogs & Cats · From 2 Weeks+',
    included: [
      'Accurate body-weight dosing',
      'Broad-spectrum intestinal protection',
      'Tick & flea prevention planning',
      'Gut-friendly probiotic advice',
    ],
    image: '/assets/aistudio/Deworming_bfe52c46.webp',
    iconKey: 'deworming',
  },
  {
    id: 'grooming',
    name: 'Grooming',
    shortDescription:
      'Calm, hygienic herbal baths, breed styling, nail trimming, and ear care without harsh stress.',
    fullDescription:
      'Warm-water medicated or botanical baths, gentle blow-drying, mat detangling, sanitary trims, paw pad conditioning, and nail clipping inside sanitized, calm grooming bays.',
    duration: '60–90 mins',
    suitability: 'All Dog & Cat Breeds',
    included: [
      'Coat-specific shampoo & conditioner',
      'Gentle brushing & de-shedding',
      'Nail clipping & paw balm care',
      'Ear cleaning & sanitary trim',
    ],
    image: '/assets/aistudio/Grooming_73e02d94.webp',
    iconKey: 'grooming',
  },
  {
    id: 'surgery',
    name: 'Surgery',
    shortDescription:
      'Sterile soft-tissue procedures, spay/neuter care, wound repair, and attentive post-op recovery.',
    fullDescription:
      'Modern, strictly sanitized surgical care performed with pre-anesthetic screening, continuous vitals monitoring, pain management, and supportive recovery check-ins.',
    duration: 'By Assessment',
    suitability: 'Dogs & Cats · Pre-Op Cleared',
    included: [
      'Pre-surgical blood & fitness screening',
      'Sterile theatre & vitals monitoring',
      'Spay, neuter & soft-tissue procedures',
      'Post-op dressing & pain management',
    ],
    image: '/assets/service-surgery.webp',
    iconKey: 'surgery',
  },
  {
    id: 'boarding',
    name: 'Boarding',
    shortDescription:
      'Clean, climate-comfortable stays with fresh meals, supervised play, and on-site vet oversight.',
    fullDescription:
      'Rest easy while traveling—your pet enjoys hygienic individual suites, scheduled meal routines, gentle walks, separate quiet cat zones, and immediate veterinary attention on site.',
    duration: 'Day Care & Overnight',
    suitability: 'Vaccinated Dogs & Cats',
    included: [
      'Separate calm dog & cat quarters',
      'Fresh customized meal schedules',
      'Daily photo updates for pet parents',
      '24/7 clinical supervision protocol',
    ],
    image: '/assets/aistudio/Temporary_Stay_7ed810a9.webp',
    iconKey: 'boarding',
  },
];

export const GOOGLE_REVIEWS: GoogleReview[] = [
  {
    id: 'rev-1',
    reviewer: 'Shmbhu Das',
    profilePhoto:
      'https://lh3.googleusercontent.com/a/ACg8ocIZFg8IGW75w76rpngEuHlTeeUByT8ZWWgevDsg9ndu7zw0OQ=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Doctor and shop owner very very good ,very kind and experienced 🥰 …',
  },
  {
    id: 'rev-2',
    reviewer: 'Aritra Baul',
    profilePhoto:
      'https://lh3.googleusercontent.com/a-/ALV-UjUQQGcyS6sUUeyK88warVynzX03Lgq5djinNcAWlqI4PNZmn0EM=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'They are very good at caring pets ,you can close your and come here! strongly suggested 👍 …',
  },
  {
    id: 'rev-3',
    reviewer: 'AYAN KANJI',
    profilePhoto:
      'https://lh3.googleusercontent.com/a-/ALV-UjWHsEteI5wXPKfNBcgU9PvL1wWF3dy27XdiypPcs-K-uiaZoBo6Cg=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Very good doctor support\nAnd very experience pet shop owner,🙏 …',
  },
  {
    id: 'rev-4',
    reviewer: 'Sweata Biswas',
    profilePhoto:
      'https://lh3.googleusercontent.com/a-/ALV-UjX01btpNg5tJTl0ggoUW02cmGAsAXDbB31McB9cTHe8jFtanyn7=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Good client for the paws. Healthcare facility is so good. Cleanliness and hygiene are well maintained.\nAlso, the staff is generally caring and friendly.',
  },
  {
    id: 'rev-5',
    reviewer: 'Badshah Khan',
    profilePhoto:
      'https://lh3.googleusercontent.com/a-/ALV-UjWBTMGYoufEBV9paBf5Pd8spreGK93oPmH_lqccYJ2wf3zRJgNTow=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Very good pet shop❤️',
  },
  {
    id: 'rev-6',
    reviewer: 'Harsh Rathaur',
    profilePhoto:
      'https://lh3.googleusercontent.com/a-/ALV-UjXIrXJ3M9ALsVnbJmEyTy5WQU8LocLABc_RRTZHfvvQrKb9ujlR=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Such a Good experience ❤️ And Good peoples',
  },
  {
    id: 'rev-7',
    reviewer: 'Munna Alam',
    profilePhoto:
      'https://lh3.googleusercontent.com/a/ACg8ocIAptTw9hoAUGnRAiFG4AkfxdYjKZrXb6ylSJQ8K4KnSor9wA=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Fantastic pet shop...♥️',
  },
  {
    id: 'rev-8',
    reviewer: 'Shabnam Parveen',
    profilePhoto:
      'https://lh3.googleusercontent.com/a/ACg8ocIP6OqdP9wOtzyOP19vM4sqehbfe3IoLc3I14Y9VMuuDdnZ_g=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Took Very good care of my pet. Good people, very friendly.',
  },
  {
    id: 'rev-9',
    reviewer: 'Musharat Nisha',
    profilePhoto:
      'https://lh3.googleusercontent.com/a/ACg8ocKZq1qiUcgFEWcmvmAe0tOYDGStAnlSkDXc4Bg2xh4s_K0zUQ=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'All good.and facilities available this shop. Thank you',
  },
  {
    id: 'rev-10',
    reviewer: 'Parbati Singh',
    profilePhoto:
      'https://lh3.googleusercontent.com/a-/ALV-UjVxpjlR1rY4gecDCGbZHkQmR_cOxJMSm6O18-frCwiYMsJHWpO9=w40-h40-p-rp-mo-br100',
    rating: 5,
    text: 'Best pet shop ... everything available.\nDoctor excellent 🙂\nVery good behaviour 🙂🫰 …',
  },
];

export const INDIAN_PET_BRANDS: PetBrandLogo[] = [
  { name: 'Royal Canin', tagline: 'Tailored Health Nutrition' },
  { name: 'Drools', tagline: 'Feed Real. Feed Clean.' },
  { name: 'Purina', tagline: 'Expert Pet Nutrition' },
  { name: 'Pedigree', tagline: 'Feed The Good' },
  { name: 'Himalaya', tagline: 'Wellness Since 1930' },
  { name: 'Whiskas', tagline: 'Balanced Feline Meals' },
  { name: 'Sheba', tagline: 'Gourmet Cat Entrees' },
  { name: 'Signature', tagline: 'Holistic Pet Diets' },
  { name: 'TopTail', tagline: 'Playful Pet Nutrition' },
  { name: 'Me-O', tagline: 'Complete Cat Care' },
  { name: 'Temptations', tagline: 'Irresistible Cat Treats' },
  { name: 'Kitty Yums', tagline: 'Complete Feline Meals' },
  { name: 'Avant Furst', tagline: 'Premium Pet Essentials' },
];

