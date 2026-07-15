import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { classifyFerrisProduct, parseFerrisWheelPressProduct } from './ferris-wheel-press.mjs';

const fixture = (name) => readFile(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const shopify = (product) => `<script type="application/json">${JSON.stringify({ product })}</script>`;

test('parses the sanitized current public HTML shape and records licensed IP observations', async () => {
  const html = await fixture('fwp-current-public-html.html');
  const result = parseFerrisWheelPressProduct({ html, pageUrl: 'https://ferriswheelpress.com/products/the-complete-dabbler',
    retrievedAt: '2026-07-13T00:00:00.000Z' });
  assert.equal(result.product.title, 'The Harry Potter Complete Dabbler');
  assert.equal(result.supplier.productId, 7679989284958);
  assert.equal(result.status, 'needs-input');
  assert.equal(result.category, null);
  assert.equal(result.decision.reason, 'unresolved-generic-evidence');
  assert.equal(result.decision.observations.some(({ field }) => field === 'title'), true);
  assert.equal(result.mediaEligible, true);
});

const TYPES = new Map([
  ['Fountain Pen', 'Fountain Pens'],
  ['Fountain Pen Ink', 'Inks'],
  ['Rollerball Pen', 'Ballpoint & Rollerball Pens'],
  ['Notebook', 'Paper'],
  ['Inkwell', 'Desk Accessories'],
  ['Leather Pen Case', 'Leather Accessories'],
  ['Fountain Pen Converter', 'Refills & Converters'],
  ['Pen and Ink Gift Set', 'Gift Sets']
]);

test('maps only the eight reviewed Ferris Wheel Press source types', () => {
  for (const [productType, category] of TYPES) {
    assert.deepEqual(classifyFerrisProduct({ productType }), {
      status: 'reviewable', category, sourceType: productType, reason: null, observations: []
    });
  }
  assert.deepEqual(classifyFerrisProduct({ productType: 'Creative Tools' }), {
    status: 'needs-input', category: null, sourceType: 'Creative Tools',
    reason: 'unmapped-source-type', observations: []
  });
  assert.equal(classifyFerrisProduct({ productType: ' fountain pen ' }).status, 'needs-input');
});

test('preserves generic supplier evidence without inventing specifications', async () => {
  const parsed = parseFerrisWheelPressProduct({
    html: await fixture('fwp-own-brand-product.html'),
    pageUrl: 'https://ferriswheelpress.com/products/carousel-fountain-pen',
    retrievedAt: '2026-07-13T08:00:00Z'
  });
  assert.equal(parsed.status, 'reviewable');
  assert.equal(parsed.category, 'Fountain Pens');
  assert.equal(parsed.supplier.name, 'Ferris Wheel Press');
  assert.equal(parsed.supplier.productId, 6657699184734);
  assert.equal(parsed.source.retrievedAt, '2026-07-13T08:00:00Z');
  assert.equal(parsed.product.sku, 'CRSL-F-MB');
  assert.deepEqual(parsed.product.specifications, []);
  assert.deepEqual(parsed.product.variants, [
    { id: 101, title: 'Fine / Gold', sku: 'CRSL-F-MB', options: { 'Nib Size': 'Fine', Trim: 'Gold' }, price: 2200, priceScale: 'minor', currency: 'USD', available: true },
    { id: 102, title: 'Medium / Silver', sku: 'CRSL-M-MB', options: { 'Nib Size': 'Medium', Trim: 'Silver' }, price: 2200, priceScale: 'minor', currency: 'USD', available: false }
  ]);
  assert.deepEqual(parsed.product.images.map(({ url }) => url), [
    'https://cdn.shopify.com/s/files/1/0001/carousel-original-2400.jpg',
    'https://cdn.shopify.com/s/files/1/0001/carousel-original-1200.jpg'
  ]);
  assert.equal(parsed.evidence, parsed.genericEvidence);
  for (const field of ['description', 'sku', 'price', 'currency']) {
    const value = parsed.product[field];
    if (value === null || value === undefined) continue;
    assert.equal(parsed.genericEvidence.evidence[field].some((item) => item.value === value &&
      typeof item.source === 'string' && typeof item.path === 'string'), true, field);
  }
  assert.equal(parsed.genericEvidence.evidence.price.some((item) =>
    item.value === parsed.product.price && item.scale === parsed.product.priceScale), true, 'priceScale');
});

test('leaves an unreviewed source type in needs-input', async () => {
  const parsed = parseFerrisWheelPressProduct({
    html: await fixture('fwp-unmapped-product.html'),
    pageUrl: 'https://ferriswheelpress.com/products/creative-tool', retrievedAt: '2026-07-13'
  });
  assert.equal(parsed.status, 'needs-input');
  assert.equal(parsed.category, null);
  assert.equal(parsed.decision.reason, 'unmapped-source-type');
});

test('collects pending media for a stable product identity without approving an unmapped source type', () => {
  const parsed = parseFerrisWheelPressProduct({
    html: shopify({
      id: 7626997497950, title: 'Dawn of Passage', product_type: 'Writing Ink',
      images: [{ src: 'https://ferriswheelpress.com/cdn/shop/files/dawn-of-passage.jpg' }],
      variants: [{ id: 42657305067614, title: 'Default Title' }]
    }),
    pageUrl: 'https://ferriswheelpress.com/products/dawn-of-passage', retrievedAt: '2026-07-14T00:00:00.000Z'
  });
  assert.equal(parsed.status, 'needs-input');
  assert.equal(parsed.category, null);
  assert.equal(parsed.decision.reason, 'unmapped-source-type');
  assert.equal(parsed.mediaEligible, true);
});

test('does not collect media for a non-canonical supplier product identity', () => {
  for (const id of [null, 'foo', '01', 0, -1, Number.MAX_SAFE_INTEGER + 1]) {
    const parsed = parseFerrisWheelPressProduct({
      html: shopify({
        id, title: 'Unsafe Identity', product_type: 'Fountain Pen',
        images: [{ src: 'https://ferriswheelpress.com/cdn/shop/files/unsafe.jpg' }],
        variants: [{ id: 1, title: 'Default Title' }]
      }),
      pageUrl: 'https://ferriswheelpress.com/products/unsafe-identity', retrievedAt: '2026-07-14T00:00:00.000Z'
    });
    assert.equal(parsed.mediaEligible, false, String(id));
  }
});

test('collects only images individually bound to the requested product identity', () => {
  const pageUrl = 'https://ferriswheelpress.com/products/bound-product';
  const embedded = shopify({
    id: 42, title: 'Bound Product', product_type: 'Writing Ink',
    images: [{ src: 'https://ferriswheelpress.com/cdn/shop/files/bound.jpg' }],
    variants: [{ id: 101, title: 'Default Title' }]
  });
  const unbound = `<script type="application/ld+json">${JSON.stringify({
    '@type': 'Product', name: 'Bound Product',
    image: 'https://ferriswheelpress.com/cdn/shop/files/unbound.jpg'
  })}</script>`;

  const mixed = parseFerrisWheelPressProduct({
    html: embedded + unbound, pageUrl, retrievedAt: '2026-07-14T00:00:00.000Z'
  });
  assert.deepEqual(mixed.product.images.map(({ url }) => url), [
    'https://ferriswheelpress.com/cdn/shop/files/bound.jpg'
  ]);
  assert.equal(mixed.mediaEligible, true);

  const unboundOnly = parseFerrisWheelPressProduct({
    html: shopify({ id: 42, title: 'Bound Product', product_type: 'Writing Ink',
      variants: [{ id: 101, title: 'Default Title' }] }) + unbound,
    pageUrl, retrievedAt: '2026-07-14T00:00:00.000Z'
  });
  assert.deepEqual(unboundOnly.product.images, []);
  assert.equal(unboundOnly.mediaEligible, false);
});

test('fails closed when generic evidence is conflicting or truncated', () => {
  const conflicting = `<script type="application/ld+json">{"@type":"Product","name":"A"}</script><script type="application/ld+json">{"@type":"Product","name":"B"}</script>`;
  const parsed = parseFerrisWheelPressProduct({ html: conflicting, pageUrl: 'https://ferriswheelpress.com/products/a', retrievedAt: '2026-07-13' });
  assert.equal(parsed.status, 'needs-input');
  assert.equal(parsed.decision.reason, 'unresolved-generic-evidence');
  assert.equal(parsed.genericEvidence.warnings[0].code, 'conflicting-evidence');
  assert.equal(parsed.mediaEligible, false);
});

test('records named IP and collaboration signals as non-blocking observations', () => {
  const named = ['Harry Potter', 'Batman', 'The Lord of the Rings'];
  for (const title of named) {
    const result = classifyFerrisProduct({ productType: 'Pen and Ink Gift Set', title });
    assert.equal(result.status, 'reviewable');
    assert.equal(result.reason, null);
    assert.equal(result.observations[0].field, 'title');
    assert.equal(result.observations[0].value, title);
  }
  for (const evidence of [
    { productType: 'Fountain Pen', vendor: 'Warner Bros. x Ferris Wheel Press' },
    { productType: 'Fountain Pen', tags: ['collaboration'] },
    { productType: 'Fountain Pen', url: 'https://ferriswheelpress.com/products/batman-gotham' }
  ]) {
    const result = classifyFerrisProduct(evidence);
    assert.equal(result.status, 'reviewable');
    assert.equal(result.observations.length > 0, true);
  }

  assert.equal(classifyFerrisProduct({ productType: 'Fountain Pen', title: 'The Carousel Fountain Pen - Malibu Blush', vendor: 'Ferris Wheel Press' }).status, 'reviewable');
});

test('keeps licensed IP crawlable and records non-blocking observations', async () => {
  const result = parseFerrisWheelPressProduct({
    html: await fixture('fwp-licensed-product.html'),
    pageUrl: 'https://ferriswheelpress.com/products/warner-bros-harry-potter-set',
    retrievedAt: '2026-07-13T00:00:00.000Z'
  });
  assert.equal(result.status, 'reviewable');
  assert.equal(result.category, 'Gift Sets');
  assert.equal(result.decision.reason, null);
  assert.equal(result.decision.observations.some(({ field }) => field === 'title'), true);
  assert.equal(result.decision.observations.some(({ signal }) => signal === 'collaboration'), true);
});

test('keeps conflicting evidence fail-closed when the title also has an IP signal', () => {
  const html = `<script type="application/ld+json">{"@type":"Product","name":"Batman Fountain Pen","description":"A gloss pen."}</script>
    <script type="application/ld+json">{"@type":"Product","name":"Batman Pen","description":"A gloss pen."}</script>`;
  const parsed = parseFerrisWheelPressProduct({ html, pageUrl: 'https://ferriswheelpress.com/products/batman', retrievedAt: '2026-07-13' });
  assert.equal(parsed.status, 'needs-input');
  assert.equal(parsed.decision.reason, 'unresolved-generic-evidence');
  assert.equal(parsed.genericEvidence.warnings.some(({ code }) => code === 'conflicting-evidence'), true);
});

test('records vendor-only and tag-only collaboration evidence end to end', () => {
  const base = { id: 7, title: 'Quiet Fountain Pen', product_type: 'Fountain Pen', variants: [{ id: 1, title: 'Default Title' }] };
  const vendorOnly = parseFerrisWheelPressProduct({
    html: shopify({ ...base, vendor: 'Warner Bros.', tags: [] }),
    pageUrl: 'https://ferriswheelpress.com/products/quiet-pen', retrievedAt: '2026-07-13'
  });
  assert.equal(vendorOnly.status, 'reviewable');
  assert.equal(vendorOnly.decision.observations.some(({ field }) => field === 'vendor'), true);

  const tagOnly = parseFerrisWheelPressProduct({
    html: shopify({ ...base, vendor: 'Ferris Wheel Press', tags: ['licensed collaboration'] }),
    pageUrl: 'https://ferriswheelpress.com/products/quiet-pen', retrievedAt: '2026-07-13'
  });
  assert.equal(tagOnly.status, 'reviewable');
  assert.equal(tagOnly.decision.observations.some(({ field }) => field === 'tags'), true);

  const control = parseFerrisWheelPressProduct({
    html: shopify({ ...base, vendor: 'Ferris Wheel Press', tags: ['own-brand'] }),
    pageUrl: 'https://ferriswheelpress.com/products/quiet-pen', retrievedAt: '2026-07-13'
  });
  assert.equal(control.status, 'reviewable');
});

test('matches IP only in the canonical product pathname, never query or fragment text', () => {
  const control = classifyFerrisProduct({
    productType: 'Fountain Pen', title: 'Quiet Pen', vendor: 'Ferris Wheel Press', tags: [],
    url: 'https://ferriswheelpress.com/products/quiet-pen?utm_campaign=batman#harry-potter'
  });
  assert.equal(control.status, 'reviewable');
  const licensed = classifyFerrisProduct({
    productType: 'Fountain Pen', title: 'Quiet Pen', vendor: 'Ferris Wheel Press', tags: [],
    url: 'https://ferriswheelpress.com/products/warner-bros-batman-pen?variant=1'
  });
  assert.equal(licensed.status, 'reviewable');
  assert.equal(licensed.observations[0].value, '/products/warner-bros-batman-pen');
});

test('keeps an invalid or partial source option matrix in needs-input', () => {
  const html = shopify({
    id: 8, title: 'Malformed Fountain Pen', product_type: 'Fountain Pen', vendor: 'Ferris Wheel Press', tags: ['own-brand'],
    options: [{ name: 'Nib', position: 1, values: ['Fine'] }, { name: 'Trim', position: 2, values: ['Gold'] }],
    variants: [{ id: 1, title: 'Medium / Gold', option1: 'Medium', option2: 'Gold', price: 2200, currency: 'USD', available: true }]
  });
  const parsed = parseFerrisWheelPressProduct({
    html, pageUrl: 'https://ferriswheelpress.com/products/malformed-pen', retrievedAt: '2026-07-13'
  });
  assert.equal(parsed.status, 'needs-input');
  assert.equal(parsed.decision.reason, 'unresolved-generic-evidence');
  assert.deepEqual(parsed.product.variants[0].options, {});
  assert.equal(parsed.genericEvidence.warnings.some(({ code }) => code === 'invalid-option-matrix'), true);
});
