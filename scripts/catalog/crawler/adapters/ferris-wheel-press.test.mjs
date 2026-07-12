import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { classifyFerrisProduct, parseFerrisWheelPressProduct } from './ferris-wheel-press.mjs';

const fixture = (name) => readFile(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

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
      status: 'reviewable', category, sourceType: productType, reason: null
    });
  }
  assert.deepEqual(classifyFerrisProduct({ productType: 'Creative Tools' }), {
    status: 'needs-input', category: null, sourceType: 'Creative Tools',
    reason: 'unmapped-source-type'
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
  assert.equal(parsed.supplier.productId, '6657699184734');
  assert.equal(parsed.source.retrievedAt, '2026-07-13T08:00:00Z');
  assert.equal(parsed.product.sku, 'CRSL-F-MB');
  assert.deepEqual(parsed.product.specifications, []);
  assert.deepEqual(parsed.product.variants, [
    { id: 101, title: 'Fine Nib', sku: 'CRSL-F-MB', options: { Nib: 'Fine' }, price: 2200, priceScale: 'minor', currency: 'USD', available: true },
    { id: 102, title: 'Medium Nib', sku: 'CRSL-M-MB', options: { Nib: 'Medium' }, price: 2200, priceScale: 'minor', currency: 'USD', available: false }
  ]);
  assert.deepEqual(parsed.product.images.map(({ url }) => url), [
    'https://cdn.shopify.com/s/files/1/0001/carousel-original-2400.jpg',
    'https://cdn.shopify.com/s/files/1/0001/carousel-original-1200.jpg'
  ]);
  assert.equal(parsed.evidence, parsed.genericEvidence);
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

test('fails closed when generic evidence is conflicting or truncated', () => {
  const conflicting = `<script type="application/ld+json">{"@type":"Product","name":"A"}</script><script type="application/ld+json">{"@type":"Product","name":"B"}</script>`;
  const parsed = parseFerrisWheelPressProduct({ html: conflicting, pageUrl: 'https://ferriswheelpress.com/products/a', retrievedAt: '2026-07-13' });
  assert.equal(parsed.status, 'needs-input');
  assert.equal(parsed.decision.reason, 'unresolved-generic-evidence');
  assert.equal(parsed.genericEvidence.warnings[0].code, 'conflicting-evidence');
});

test('blocks named IP and collaboration signals with auditable evidence', async () => {
  const named = ['Harry Potter', 'Batman', 'The Lord of the Rings'];
  for (const title of named) {
    const result = classifyFerrisProduct({ productType: 'Pen and Ink Gift Set', title });
    assert.equal(result.status, 'blocked');
    assert.equal(result.reason, 'licensed-or-third-party-ip');
    assert.equal(result.exclusions[0].field, 'title');
    assert.equal(result.exclusions[0].value, title);
  }
  for (const evidence of [
    { productType: 'Fountain Pen', vendor: 'Warner Bros. x Ferris Wheel Press' },
    { productType: 'Fountain Pen', tags: ['collaboration'] },
    { productType: 'Fountain Pen', url: 'https://ferriswheelpress.com/products/batman-gotham' }
  ]) assert.equal(classifyFerrisProduct(evidence).status, 'blocked');

  const licensed = parseFerrisWheelPressProduct({
    html: await fixture('fwp-licensed-product.html'),
    pageUrl: 'https://ferriswheelpress.com/products/warner-bros-harry-potter-set', retrievedAt: '2026-07-13'
  });
  assert.equal(licensed.status, 'blocked');
  assert.equal(licensed.decision.exclusions.some(({ field }) => field === 'title'), true);
  assert.notEqual(licensed.genericEvidence.fields.title, null);
  assert.equal(classifyFerrisProduct({ productType: 'Fountain Pen', title: 'The Carousel Fountain Pen - Malibu Blush', vendor: 'Ferris Wheel Press' }).status, 'reviewable');
});

test('does not downgrade an observed IP exclusion when other evidence conflicts', () => {
  const html = `<script type="application/ld+json">{"@type":"Product","name":"Batman Fountain Pen","description":"Source Type: Fountain Pen; Supplier Product ID: 7"}</script>
    <script type="application/ld+json">{"@type":"Product","name":"Batman Pen","description":"Source Type: Fountain Pen; Supplier Product ID: 7"}</script>`;
  const parsed = parseFerrisWheelPressProduct({ html, pageUrl: 'https://ferriswheelpress.com/products/batman', retrievedAt: '2026-07-13' });
  assert.equal(parsed.status, 'blocked');
  assert.equal(parsed.decision.reason, 'licensed-or-third-party-ip');
  assert.equal(parsed.genericEvidence.warnings.some(({ code }) => code === 'conflicting-evidence'), true);
});
