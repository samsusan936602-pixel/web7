import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractGenericProduct } from './extract-generic.mjs';

const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

test('extracts JSON-LD Product and Offer facts with evidence paths', async () => {
  const result = extractGenericProduct(await fixture('product-jsonld.html'), 'https://shop.example/products/notebook');
  assert.deepEqual(result.fields, {
    title: 'Archive Notebook', description: 'Thread-bound notebook', sku: 'NB-01',
    price: '18.00', currency: 'USD', url: 'https://shop.example/products/archive-notebook'
  });
  assert.equal(result.evidence.title[0].path, '$.name');
  assert.equal(result.evidence.price[0].path, '$.offers.price');
  assert.equal(result.evidence.title[0].source, 'json-ld');
  assert.deepEqual(result.warnings, []);
});

test('normalizes image URLs and selects the explicitly highest-width image first', async () => {
  const result = extractGenericProduct(await fixture('product-jsonld.html'), 'https://shop.example/products/notebook');
  assert.equal(result.images[0].url, 'https://shop.example/notebook-1200.jpg');
  assert.equal(result.images[0].width, 1200);
  assert.equal(result.images[1].url, 'https://cdn.example.com/notebook-600.jpg');
  assert.equal(result.evidence.images[0].path, '$.image[0]');
});

test('extracts Shopify-style embedded variants without inventing missing SKU', async () => {
  const result = extractGenericProduct(await fixture('product-variants.html'), 'https://shop.example/products/folio');
  assert.equal(result.fields.title, 'Canvas Folio');
  assert.equal(result.fields.sku, null);
  assert.deepEqual(result.variants[0], {
    id: 101, title: 'Natural', sku: null, price: 2400, currency: 'USD', available: true
  });
  assert.equal(result.variants[1].sku, 'FOL-BLK');
  assert.equal(result.evidence.variants[0].path, '$.product.variants[0]');
  assert.equal(result.images[0].url, 'https://cdn.example.com/folio-1600.jpg');
});

test('leaves disagreeing prices and currencies unresolved and emits warnings', async () => {
  const result = extractGenericProduct(await fixture('product-conflict.html'), 'https://shop.example/products/conflict');
  assert.equal(result.fields.price, null);
  assert.equal(result.fields.currency, null);
  assert.deepEqual(result.warnings.map(({ field }) => field).sort(), ['currency', 'price']);
  assert.deepEqual(result.evidence.price.map(({ value }) => value), ['20.00', 2500]);
  assert.deepEqual(result.evidence.currency.map(({ value }) => value), ['USD', 'CAD']);
});

test('rejects non-http URLs from untrusted structured data', () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    '@type': 'Product', name: 'Safe title', image: ['javascript:alert(1)', 'data:image/png,x'],
    offers: { price: '1', priceCurrency: 'USD', url: 'file:///etc/passwd' }
  })}</script>`;
  const result = extractGenericProduct(html, 'https://shop.example/item');
  assert.equal(result.fields.url, null);
  assert.deepEqual(result.images, []);
  assert.equal(result.evidence.url, undefined);
});

test('ignores untrusted JSON shapes and prototype keys', () => {
  const html = '<script type="application/json">{"__proto__":{"polluted":true},"product":[],"variants":"not-an-array"}</script>';
  const result = extractGenericProduct(html, 'https://shop.example/item');
  assert.equal({}.polluted, undefined);
  assert.deepEqual(result.fields, {
    title: null, description: null, sku: null, price: null, currency: null, url: null
  });
  assert.deepEqual(result.variants, []);
});

test('skips oversized structured-data scripts', () => {
  const huge = JSON.stringify({ '@type': 'Product', name: 'x'.repeat(1_000_001) });
  const result = extractGenericProduct(`<script type="application/ld+json">${huge}</script>`, 'https://shop.example/item');
  assert.equal(result.fields.title, null);
  assert.equal(result.warnings[0].code, 'script-too-large');
});
