import React, { useState } from 'react';
import { ArrowLeft, Calendar, Clock, Sparkles, User } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface BlogPageProps {
  onBackHome: () => void;
  onBookService: () => void;
}

interface BlogPost {
  id: string;
  title: string;
  category: string;
  author: string;
  date: string;
  readTime: string;
  excerpt: string;
  content: string[];
  image: string;
}

const BLOG_POSTS: BlogPost[] = [
  {
    id: 'post-1',
    title: 'Essential Puppy & Kitten Vaccination Schedule in Santoshpur, Kolkata',
    category: 'Preventive Care',
    author: 'Save The Paws Vet Team',
    date: 'November 24, 2026',
    readTime: '4 min read',
    excerpt: 'Protect your new furry family member with cold-chain-verified core immunizations against parvovirus, distemper, rabies, and feline panleukopenia.',
    content: [
      'Bringing home a new puppy or kitten is one of life’s greatest joys. However, building robust immunity against infectious diseases is the most crucial first step in their health journey.',
      'At Save The Paws in Santoshpur, Kolkata, we follow strict cold-chain immunization protocols. Puppies typically begin their core DHPPiL vaccinations around 6 to 8 weeks of age, with booster shots administered every 3 to 4 weeks until 16 weeks.',
      'For kittens, core FVRCP vaccinations start at 8 weeks. Rabies vaccination is administered alongside annual boosters to ensure lifelong protection against dangerous viral pathogens.',
      'Consult our veterinary team today to schedule your pet’s custom vaccination card and get automated booster alerts.'
    ],
    image: '/assets/aistudio/Vaccination_ab75cd41.webp',
  },
  {
    id: 'post-2',
    title: 'Choosing the Right Nutrition: Royal Canin, Pedigree, and Specialized Diets',
    category: 'Pet Nutrition',
    author: 'Dr. Santoshpur Vet Clinic',
    date: 'November 18, 2026',
    readTime: '5 min read',
    excerpt: 'A comprehensive guide to selecting vet-approved dry and wet food for Persian cats, Labrador retrievers, Indian pariahs, and growing puppies.',
    content: [
      'Proper nutrition is the cornerstone of lifelong vitality. Whether you share your home with a fluffy Persian cat requiring specialized hairball and brachycephalic jaw kibble, or an active Labrador retriever needing joint support, ingredient quality matters immensely.',
      'Our vet-curated store in Santoshpur stocks 100% genuine brands including Royal Canin, Pedigree, Whiskas, Drools, Farmina N&D, and Orijen. High-protein diets support muscle tone, while omega fatty acids nourish a glossy, shedding-free coat.',
      'Drop by our physical store or consult our veterinary nutritionists for personalized diet charts tailored to your pet’s age, weight, and lifestyle.'
    ],
    image: '/assets/products/cat-royal-canin-persian.webp',
  },
  {
    id: 'post-3',
    title: 'Summer & Monsoon Pet Care: Tick Prevention and Coat Hygiene',
    category: 'Grooming & Hygiene',
    author: 'Lead Grooming Specialist',
    date: 'November 10, 2026',
    readTime: '4 min read',
    excerpt: 'Beat humidity-driven tick infestations, fungal ear infections, and tangled mats with herbal baths and professional grooming.',
    content: [
      'Kolkata’s humid climate brings seasonal challenges for dogs and cats, particularly ticks, fleas, and moist dermatitis.',
      'Regular brushing with deshedding tools, medicated herbal baths (such as Himalaya Erina-EP shampoo), and timely deworming protect your pets from severe skin discomfort.',
      'Our hygienic grooming suites at Save The Paws provide stress-free baths, nail clipping, sanitary trims, and ear cleaning in a gentle, caring environment.'
    ],
    image: '/assets/aistudio/Grooming_73e02d94.webp',
  },
  {
    id: 'post-4',
    title: 'Stress-Free Veterinary Visits: What to Expect at Save The Paws',
    category: 'Clinic Experience',
    author: 'Clinic Director',
    date: 'October 28, 2026',
    readTime: '3 min read',
    excerpt: 'Why transparent guidance, gentle handling, and clean treatment suites make us Santoshpur’s most trusted neighborhood clinic.',
    content: [
      'Many pets experience anxiety when visiting a clinic. At Save The Paws, we prioritize calm handling, soothing lighting, and patient veterinary diagnostics.',
      'From nose-to-tail general consultations to sterile soft-tissue surgeries and boarding, our team treats every dog and cat with the same affection and respect we give our own pets.',
      'We believe in transparent communication—explaining diagnoses clearly and offering budget-friendly treatment plans without unnecessary procedures.'
    ],
    image: '/assets/aistudio/General_Consultation_83a002be.webp',
  },
];

export const BlogPage: React.FC<BlogPageProps> = ({ onBackHome, onBookService }) => {
  const [selectedPost, setSelectedPost] = useState<BlogPost | null>(null);

  React.useEffect(() => {
    if (!selectedPost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPost(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPost]);

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F5EFE6]">
      {/* Blog Hero Header */}
      <div className="border-b border-[#D4AF37]/30 bg-[#0E0E12] py-12 md:py-16">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-xs md:text-sm font-semibold text-[#F4D57B] hover:underline cursor-pointer mb-6"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </button>

          <div className="flex items-center gap-3">
            <BrandLogo variant="header" size={42} />
            <span className="text-xs font-semibold tracking-widest text-[#E5B84B] uppercase">
              Santoshpur Pet Care Journal
            </span>
          </div>

          <h1 className="mt-3 font-serif-display text-3xl md:text-5xl font-semibold tracking-tight text-[#FAF5E8] uppercase">
            Expert Veterinary Advice &amp; Tips
          </h1>
          <p className="mt-3 max-w-2xl text-sm md:text-base text-[#CFC9BD] leading-relaxed">
            Discover professional guides on pet nutrition, seasonal parasite prevention, vaccination protocols, and grooming from the veterinary team at Save The Paws, Kolkata.
          </p>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 md:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {BLOG_POSTS.map((post) => (
            <article
              key={post.id}
              className="group overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#131318] shadow-xl transition-all hover:border-[#E5B84B] hover:-translate-y-1"
            >
              <button
                type="button"
                onClick={() => setSelectedPost(post)}
                className="flex h-full w-full flex-col justify-between text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#E5B84B]"
              >
                <div className="w-full">
                  <div className="relative h-48 w-full overflow-hidden border-b border-[#D4AF37]/20 bg-[#0E0E12]">
                    <img
                      src={post.image}
                      alt={post.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#131318] via-transparent to-transparent" />
                  </div>

                  <div className="p-5 md:p-6 pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#A9A295]">
                      <span className="rounded-full bg-[#D4AF37]/15 px-3 py-1 font-semibold text-[#F4D57B] border border-[#D4AF37]/30">
                        {post.category}
                      </span>
                      <div className="flex items-center gap-1.5 tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-[#E5B84B]" />
                        <span>{post.readTime}</span>
                      </div>
                    </div>

                    <h2 className="mt-4 font-serif-display text-xl md:text-2xl font-semibold text-[#FAF5E8] group-hover:text-[#F4D57B] transition-colors leading-snug">
                      {post.title}
                    </h2>

                    <p className="mt-2.5 text-xs md:text-sm leading-relaxed text-[#CFC9BD] line-clamp-3">
                      {post.excerpt}
                    </p>
                  </div>
                </div>

                <div className="mt-6 w-full px-5 md:px-6 pb-5 md:pb-6">
                  <div className="flex items-center justify-between border-t border-[#D4AF37]/20 pt-4 text-xs text-[#A9A295]">
                    <div className="flex items-center gap-2">
                      <User className="h-3.5 w-3.5 text-[#E5B84B]" />
                      <span>{post.author}</span>
                    </div>
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <Calendar className="h-3.5 w-3.5 text-[#E5B84B]" />
                      <span>{post.date}</span>
                    </div>
                  </div>
                </div>
              </button>
            </article>
          ))}
        </div>

        {/* Call to Action Banner */}
        <div className="mt-16 rounded-2xl border border-[#D4AF37]/40 bg-gradient-to-r from-[#171720] via-[#101015] to-[#171720] p-6 md:p-10 text-center shadow-2xl">
          <Sparkles className="mx-auto h-8 w-8 text-[#E5B84B]" />
          <h3 className="mt-3 font-serif-display text-2xl md:text-3xl font-semibold text-[#FAF5E8]">
            Have Questions About Your Pet&apos;s Health?
          </h3>
          <p className="mt-2 max-w-xl mx-auto text-xs md:text-sm text-[#CFC9BD]">
            Book a consultation with our experienced veterinarians at Save The Paws, Santoshpur, Kolkata, for expert personalized care.
          </p>
          <button
            type="button"
            onClick={onBookService}
            className="mt-6 rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-8 py-3 text-sm font-bold text-[#09090B] hover:brightness-110 cursor-pointer shadow-lg"
          >
            Book Vet Consultation
          </button>
        </div>
      </main>

      {/* Article Reader Modal */}
      {selectedPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={selectedPost.title}
          onClick={() => setSelectedPost(null)}
        >
          <div
            className="relative w-full max-w-2xl rounded-2xl border border-[#D4AF37]/50 bg-[#121217] p-6 md:p-8 text-[#FAF5E8] shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedPost(null)}
              aria-label="Close article"
              className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/40 bg-[#18181E] text-[#F4D57B] hover:bg-[#D4AF37]/15 cursor-pointer"
            >
              ✕
            </button>

            <div className="mb-5 h-52 w-full overflow-hidden rounded-xl border border-[#D4AF37]/25 bg-[#0E0E12]">
              <img
                src={selectedPost.image}
                alt={selectedPost.title}
                className="h-full w-full object-cover"
              />
            </div>

            <span className="rounded-full bg-[#D4AF37]/15 px-3 py-1 text-xs font-semibold text-[#F4D57B] border border-[#D4AF37]/30">
              {selectedPost.category}
            </span>

            <h2 className="mt-3 font-serif-display text-2xl md:text-3xl font-semibold text-[#FAF5E8] leading-snug">
              {selectedPost.title}
            </h2>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#A9A295] border-b border-[#D4AF37]/25 pb-4">
              <span>By {selectedPost.author}</span>
              <span>•</span>
              <span>{selectedPost.date}</span>
              <span>•</span>
              <span>{selectedPost.readTime}</span>
            </div>

            <div className="mt-5 space-y-4 text-sm md:text-base leading-relaxed text-[#DCD6CA]">
              {selectedPost.content.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>

            <div className="mt-8 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedPost(null)}
                className="rounded-full bg-gradient-to-r from-[#E5B84B] to-[#C6982D] px-6 py-2.5 text-xs font-semibold text-[#09090B] hover:brightness-110 cursor-pointer"
              >
                Close Article
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
