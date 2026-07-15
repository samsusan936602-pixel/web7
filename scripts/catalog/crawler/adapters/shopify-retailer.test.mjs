import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { parseShopifyRetailProduct } from './shopify-retailer.mjs';

const fixture = (name) => readFile(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const shopify = (product) => `<script type="application/json">${JSON.stringify({ product })}</script>`;
const pageUrl = 'https://retailer.example/products/test-product';
const retrievedAt = '2026-07-14T04:00:00.000Z';

function product(overrides = {}) {
  return {
    id: 950001, title: 'Test Retail Product', vendor: 'Test Supplier', product_type: 'Notebook', url: pageUrl,
    options: [{ name: 'Style', position: 1, values: ['Default'] }],
    variants: [{ id: 950002, title: 'Default', sku: 'TEST-RETAIL-001', option1: 'Default', price: 1200,
      currency: 'USD', available: true }],
    images: [{ src: 'https://retailer.example/cdn/shop/files/test-product-front.jpg' },
      { src: 'https://retailer.example/cdn/shop/files/test-product-back.jpg' }],
    ...overrides
  };
}

test('parses stable retail identity without approving images', async () => {
  const result = parseShopifyRetailProduct({ html: await fixture('atlas-product.html'),
    pageUrl: 'https://www.atlasstationers.com/products/test-notebook', retrievedAt });
  assert.equal(result.supplier.name, 'Imperfect Concepts');
  assert.equal(result.category, 'Paper');
  assert.equal(result.mediaEligible, true);
  assert.equal(result.product.images.length, 2);
  assert.deepEqual(result.product.specifications, []);
  assert.equal(result.product.variants[0].sku, 'TEST-ATLAS-NOTEBOOK');
  for (const field of ['description', 'sku', 'price', 'currency']) {
    const value = result.product[field];
    if (value === null || value === undefined) continue;
    assert.equal(result.genericEvidence.evidence[field].some((item) => item.value === value &&
      typeof item.source === 'string' && typeof item.path === 'string'), true, field);
  }
  assert.equal(result.genericEvidence.evidence.price.some((item) =>
    item.value === result.product.price && item.scale === result.product.priceScale), true, 'priceScale');
});

test('parses a second retailer without using the retailer as the supplier', async () => {
  const result = parseShopifyRetailProduct({ html: await fixture('truphae-product.html'),
    pageUrl: 'https://www.truphaeinc.com/products/test-fountain-pen', retrievedAt });
  assert.equal(result.supplier.name, 'LAMY');
  assert.equal(result.category, 'Fountain Pens');
  assert.equal(result.status, 'reviewable');
  assert.equal(result.product.images.length, 2);
});

test('fails closed on conflicting product roots', () => {
  const html = shopify(product()) + shopify(product({ id: 950003, title: 'Different Test Product' }));
  const result = parseShopifyRetailProduct({ html, pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.equal(result.mediaEligible, false);
});

test('rejects a noncanonical supplier identity', () => {
  const result = parseShopifyRetailProduct({ html: shopify(product({ id: '0950001' })), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.mediaEligible, false);
});

test('requires a parsed supplier brand', () => {
  const result = parseShopifyRetailProduct({ html: shopify(product({ vendor: undefined })), pageUrl, retrievedAt });
  assert.equal(result.supplier.name, null);
  assert.equal(result.status, 'needs-input');
  assert.equal(result.mediaEligible, false);
});

test('leaves an unknown product type in needs-input', () => {
  const result = parseShopifyRetailProduct({ html: shopify(product({ product_type: 'Mystery Object' })), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.category, null);
  assert.equal(result.decision.reason, 'unmapped-source-type');
  assert.equal(result.mediaEligible, true);
});

test('fails closed on a malformed variant option matrix', () => {
  const result = parseShopifyRetailProduct({ html: shopify(product({
    options: [{ name: 'Style', position: 1, values: ['Default'] }],
    variants: [{ id: 950002, title: 'Other', sku: 'TEST-MALFORMED', option1: 'Other' }]
  })), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.deepEqual(result.product.variants[0].options, {});
});

test('fails closed when the variants collection is structurally malformed', () => {
  const result = parseShopifyRetailProduct({ html: shopify(product({ options: [], variants: 'malformed' })),
    pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.deepEqual(result.product.variants, []);
  assert.equal(result.mediaEligible, false);
});

test('fails closed on duplicate canonical variant IDs with conflicting facts', () => {
  const result = parseShopifyRetailProduct({ html: shopify(product({ options: [], variants: [
    { id: 950002, title: 'Default', sku: 'TEST-DUPLICATE-A' },
    { id: 950002, title: 'Conflicting', sku: 'TEST-DUPLICATE-B' }
  ] })), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.equal(result.mediaEligible, false);
});

test('fails closed on inconsistent variant collections across repeated product roots', () => {
  const first = product({ options: [], variants: [
    { id: 950002, title: 'First', sku: 'TEST-ROOT-FIRST' }
  ] });
  const second = product({ options: [], variants: [
    { id: 950003, title: 'Second', sku: 'TEST-ROOT-SECOND' }
  ] });
  const result = parseShopifyRetailProduct({ html: shopify(first) + shopify(second), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.equal(result.mediaEligible, false);
});

test('fails closed when a repeated matching product root has an empty variant collection', () => {
  const complete = product({ options: [], variants: [
    { id: 950002, title: 'Complete', sku: 'TEST-ROOT-COMPLETE' }
  ] });
  const empty = product({ options: [], variants: [] });
  const result = parseShopifyRetailProduct({ html: shopify(complete) + shopify(empty), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.equal(result.mediaEligible, false);
});

test('fails closed when a repeated matching product root has a malformed variant collection', () => {
  const complete = product({ options: [], variants: [
    { id: 950002, title: 'Complete', sku: 'TEST-ROOT-COMPLETE' }
  ] });
  const malformed = product({ options: [], variants: 'malformed' });
  const result = parseShopifyRetailProduct({ html: shopify(complete) + shopify(malformed), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.equal(result.mediaEligible, false);
});

test('keeps only images individually bound to the requested product', () => {
  const unrelated = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: 'Other Product',
    image: 'https://retailer.example/cdn/shop/files/other-product.jpg' })}</script>`;
  const result = parseShopifyRetailProduct({ html: shopify(product()) + unrelated, pageUrl, retrievedAt });
  assert.deepEqual(result.product.images.map(({ url }) => url), [
    'https://retailer.example/cdn/shop/files/test-product-front.jpg',
    'https://retailer.example/cdn/shop/files/test-product-back.jpg'
  ]);
});

test('fails closed when generic extraction reaches an image limit', () => {
  const images = Array.from({ length: 257 }, (_, index) => ({
    src: `https://retailer.example/cdn/shop/files/test-product-${index}.jpg`
  }));
  const result = parseShopifyRetailProduct({ html: shopify(product({ images })), pageUrl, retrievedAt });
  assert.equal(result.status, 'needs-input');
  assert.equal(result.mediaEligible, false);
  assert.equal(result.genericEvidence.warnings.some(({ code }) => code === 'image-limit'), true);
});
