import test from 'node:test';
import assert from 'node:assert/strict';
import { STORE_PRODUCTS } from '../data/storeData';
import { sanitizeStoredProducts } from './cart';
import {
  buildCatalogJsonLd,
  buildProductJsonLd,
  resolveProductSeo,
} from './seo';

test('resolveProductSeo returns custom SEO Meta Title and Description when configured', () => {
  const product = {
    ...STORE_PRODUCTS[0],
    seoMetaTitle: 'Buy Drools Puppy Chicken & Egg Dog Food Online | Save The Paws',
    seoMetaDescription:
      'Shop vet-approved Drools Chicken & Egg Puppy Dry Dog Food in Kolkata. Balanced growth formula with fast store pickup.',
  };

  const seo = resolveProductSeo(product, '1.2 kg Pack');
  assert.equal(
    seo.title,
    'Buy Drools Puppy Chicken & Egg Dog Food Online | Save The Paws'
  );
  assert.equal(
    seo.description,
    'Shop vet-approved Drools Chicken & Egg Puppy Dry Dog Food in Kolkata. Balanced growth formula with fast store pickup.'
  );
});

test('resolveProductSeo builds clean fallback title and truncated description when custom fields are empty', () => {
  const product = {
    ...STORE_PRODUCTS[0],
    seoMetaTitle: '   ',
    seoMetaDescription: '',
    description:
      'Complete and balanced daily nutrition for growing puppies with real chicken and egg as primary protein sources. Packed with essential amino acids, vitamins, and minerals for strong skeletal and muscle development.',
  };

  const seo = resolveProductSeo(product, '4 kg Pack');
  assert.equal(
    seo.title,
    `${product.brand} ${product.name} (4 kg Pack) | Save The Paws`
  );
  assert.ok(seo.description.length <= 160);
  assert.ok(seo.description.endsWith('...'));
});

test('buildProductJsonLd and buildCatalogJsonLd embed custom SEO metadata and keep custom fields through sanitizeStoredProducts', () => {
  const customized = {
    ...STORE_PRODUCTS[0],
    seoMetaTitle: 'Custom Drools Puppy Food Title',
    seoMetaDescription: 'Custom Drools Puppy Food Meta Description for Search Engines.',
  };

  const sanitized = sanitizeStoredProducts([customized], STORE_PRODUCTS);
  assert.equal(sanitized[0].seoMetaTitle, 'Custom Drools Puppy Food Title');
  assert.equal(
    sanitized[0].seoMetaDescription,
    'Custom Drools Puppy Food Meta Description for Search Engines.'
  );

  const productSchema = buildProductJsonLd(
    sanitized[0],
    sanitized[0],
    'https://savethepaws.example/store?product=drools-puppy-chicken-egg'
  );
  assert.equal(productSchema['@type'], 'Product');
  assert.equal(productSchema.name, 'Custom Drools Puppy Food Title');
  assert.equal(
    productSchema.description,
    'Custom Drools Puppy Food Meta Description for Search Engines.'
  );

  const catalogSchema = buildCatalogJsonLd(sanitized, 'https://savethepaws.example/');
  assert.equal(catalogSchema['@type'], 'ItemList');
  const firstEntry = (catalogSchema.itemListElement as Array<{ item: { name: string; description: string } }>)[0];
  assert.equal(firstEntry.item.name, 'Custom Drools Puppy Food Title');
  assert.equal(
    firstEntry.item.description,
    'Custom Drools Puppy Food Meta Description for Search Engines.'
  );
});
