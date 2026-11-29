import type { StoreProduct } from '../data/storeData';

export interface SeoMetadata {
  title: string;
  description: string;
}

export const DEFAULT_SITE_SEO: SeoMetadata = {
  title: 'Save The Paws — Veterinary Clinic & Pet Store in Santoshpur, Kolkata',
  description:
    'Compassionate veterinary consultations, vaccinations, grooming, surgery, boarding, and curated dog & cat nutrition at Save The Paws in Santoshpur, Kolkata.',
};

export const STORE_CATALOG_SEO: SeoMetadata = {
  title: 'Save The Paws Megastore — Dog & Cat Food, Treats & Care in Kolkata',
  description:
    'Shop authentic Drools, Farmina, Me-O, Pedigree, Purina, Royal Canin, Sheba, Signature, TopTail, and Whiskas pet food and supplements at Save The Paws.',
};

export function resolveProductSeo(
  product: StoreProduct,
  activeUnit?: string
): SeoMetadata {
  const customTitle = product.seoMetaTitle?.trim();
  const customDescription = product.seoMetaDescription?.trim();
  const unitLabel = activeUnit?.trim() || product.unit;

  const fallbackTitle = `${product.brand} ${product.name}${unitLabel ? ` (${unitLabel})` : ''} | Save The Paws`;
  const rawDesc = product.description.trim();
  const fallbackDescription =
    rawDesc.length > 160 ? `${rawDesc.slice(0, 157).trimEnd()}...` : rawDesc;

  return {
    title: customTitle || fallbackTitle,
    description: customDescription || fallbackDescription,
  };
}

export function buildProductJsonLd(
  product: StoreProduct,
  resolved: StoreProduct,
  canonicalUrl?: string
): Record<string, unknown> {
  const seo = resolveProductSeo(product, resolved.unit);
  const isSoldOut = product.badge === 'Sold Out';
  const availability = isSoldOut
    ? 'https://schema.org/OutOfStock'
    : 'https://schema.org/InStock';

  const offers =
    product.variants && product.variants.length > 1
      ? product.variants.map((variant) => ({
          '@type': 'Offer',
          name: variant.unit,
          priceCurrency: 'INR',
          price: String(variant.price),
          availability,
          ...(canonicalUrl ? { url: canonicalUrl } : {}),
        }))
      : {
          '@type': 'Offer',
          priceCurrency: 'INR',
          price: String(resolved.price),
          availability,
          ...(canonicalUrl ? { url: canonicalUrl } : {}),
        };

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: seo.title,
    description: seo.description,
    brand: {
      '@type': 'Brand',
      name: product.brand,
    },
    image: resolved.image,
    sku: product.id,
    category: `${product.petCategory} - ${product.subCategory}`,
    offers,
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: String(product.rating),
      reviewCount: String(product.reviewsCount),
    },
  };
}

export function buildCatalogJsonLd(
  products: StoreProduct[],
  baseUrl?: string
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: STORE_CATALOG_SEO.title,
    description: STORE_CATALOG_SEO.description,
    numberOfItems: products.length,
    itemListElement: products.slice(0, 30).map((product, index) => {
      const seo = resolveProductSeo(product);
      const itemUrl = baseUrl
        ? `${baseUrl}?product=${encodeURIComponent(product.id)}`
        : undefined;
      return {
        '@type': 'ListItem',
        position: index + 1,
        item: {
          '@type': 'Product',
          name: seo.title,
          description: seo.description,
          brand: {
            '@type': 'Brand',
            name: product.brand,
          },
          ...(itemUrl ? { url: itemUrl } : {}),
          offers: {
            '@type': 'Offer',
            priceCurrency: 'INR',
            price: String(product.price),
            availability:
              product.badge === 'Sold Out'
                ? 'https://schema.org/OutOfStock'
                : 'https://schema.org/InStock',
          },
        },
      };
    }),
  };
}

function upsertMetaTag(
  attribute: 'name' | 'property',
  key: string,
  content: string
) {
  let el = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`
  );
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attribute, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applyDocumentSeo(options: {
  title: string;
  description: string;
  canonicalUrl?: string;
  jsonLd?: Record<string, unknown> | null;
}) {
  if (typeof document === 'undefined') return;

  document.title = options.title;
  upsertMetaTag('name', 'description', options.description);
  upsertMetaTag('property', 'og:title', options.title);
  upsertMetaTag('property', 'og:description', options.description);
  upsertMetaTag('name', 'twitter:title', options.title);
  upsertMetaTag('name', 'twitter:description', options.description);

  const resolvedUrl =
    options.canonicalUrl ||
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}${window.location.search}`
      : undefined);

  if (resolvedUrl) {
    upsertMetaTag('property', 'og:url', resolvedUrl);
    let canonicalEl = document.head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]'
    );
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', resolvedUrl);
  }

  const scriptId = 'stp-dynamic-seo-jsonld';
  const existingScript = document.getElementById(scriptId);
  if (options.jsonLd) {
    const scriptEl =
      existingScript ||
      (() => {
        const el = document.createElement('script');
        el.id = scriptId;
        el.setAttribute('type', 'application/ld+json');
        document.head.appendChild(el);
        return el;
      })();
    scriptEl.textContent = JSON.stringify(options.jsonLd);
  } else if (existingScript) {
    existingScript.remove();
  }
}
