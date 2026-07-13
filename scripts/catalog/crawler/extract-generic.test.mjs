import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractGenericProduct } from './extract-generic.mjs';

const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const script = (type, value) => `<script type="${type}">${JSON.stringify(value)}</script>`;

test('extracts typed JSON-LD facts with indexed provenance and major-unit price metadata', async () => {
  const result = extractGenericProduct(await fixture('product-jsonld.html'), 'https://shop.example/products/archive-notebook');
  assert.deepEqual(result.fields, {
    title: 'Archive Notebook', description: 'Thread-bound notebook', sku: 'NB-01',
    price: '18.00', priceScale: 'major', currency: 'USD',
    url: 'https://shop.example/products/archive-notebook',
    supplierProductId: null, productType: null, vendor: null, tags: []
  });
  assert.equal(result.evidence.title[0].path, 'scripts[0].$.name');
  assert.equal(result.evidence.price[0].path, 'scripts[0].$.offers[0].price');
  assert.equal(result.evidence.price[0].scale, 'major');
  assert.deepEqual(result.warnings, []);
});

test('normalizes image URLs, keeps indexed provenance, and selects highest explicit width first', async () => {
  const result = extractGenericProduct(await fixture('product-jsonld.html'), 'https://shop.example/products/archive-notebook');
  assert.equal(result.images[0].url, 'https://shop.example/notebook-1200.jpg');
  assert.equal(result.images[1].url, 'https://cdn.example.com/notebook-600.jpg');
  assert.deepEqual(result.evidence.images.map(({ path }) => path), [
    'scripts[0].$.image[0]', 'scripts[0].$.image[1]'
  ]);
});

test('does not create product evidence from an image result alone', () => {
  const html = script('application/ld+json', {
    '@context': 'https://schema.org', '@type': 'ImageObject',
    contentUrl: 'https://cdn.example.com/orphan-product.jpg', name: 'Orphan product image'
  });
  const result = extractGenericProduct(html, 'https://images.example.com/search?q=notebook');
  assert.equal(result.fields.title, null);
  assert.equal(result.fields.supplierProductId, null);
  assert.deepEqual(result.images, []);
  assert.deepEqual(result.evidence, {});
});

test('fails product facts and images closed when embedded canonical URL names another page', () => {
  const html = script('application/json', { product: {
    id: 42, title: 'Different Product', url: '/products/different-product',
    images: [{ src: '/media/different-product.jpg', width: 1800 }]
  } });
  const result = extractGenericProduct(html, 'https://shop.example/products/requested-product');
  assert.equal(result.fields.title, null);
  assert.equal(result.fields.supplierProductId, null);
  assert.deepEqual(result.images, []);
  assert.equal(result.warnings.some(({ code }) => code === 'product-page-mismatch'), true);
});

test('fails all facts closed when any JSON-LD Product names a different canonical page', () => {
  const html = script('application/ld+json', { '@graph': [
    { '@type': 'Product', name: 'Requested', url: 'https://shop.example/products/requested-product', image: '/media/requested.jpg' },
    { '@type': 'Product', name: 'Other', url: 'https://shop.example/products/other-product', image: '/media/other.jpg' }
  ] });
  const result = extractGenericProduct(html, 'https://shop.example/products/requested-product');
  assert.equal(result.fields.title, null);
  assert.deepEqual(result.images, []);
  assert.deepEqual(result.warnings, [{ code: 'product-page-mismatch' }]);
});

test('fails all facts closed when any JSON-LD Offer URL names a different product page', () => {
  const html = script('application/ld+json', {
    '@type': 'Product', name: 'Requested', url: 'https://shop.example/products/requested-product',
    image: '/media/requested.jpg', offers: [
      { price: '10.00', url: 'https://shop.example/products/requested-product' },
      { price: '10.00', url: 'https://shop.example/products/other-product' }
    ]
  });
  const result = extractGenericProduct(html, 'https://shop.example/products/requested-product');
  assert.equal(result.fields.title, null);
  assert.deepEqual(result.images, []);
  assert.deepEqual(result.warnings, [{ code: 'product-page-mismatch' }]);
});

test('fails all facts closed when a Product or Offer declares a non-canonical URL', () => {
  for (const product of [
    { '@type': 'Product', name: 'Requested', url: 'javascript:alert(1)', image: '/media/requested.jpg' },
    { '@type': 'Product', name: 'Requested', offers: { price: '10.00', url: 'file:///other-product' }, image: '/media/requested.jpg' }
  ]) {
    const result = extractGenericProduct(script('application/ld+json', product), 'https://shop.example/products/requested-product');
    assert.equal(result.fields.title, null);
    assert.deepEqual(result.images, []);
    assert.deepEqual(result.warnings, [{ code: 'invalid-product-page-url' }]);
  }
});

test('accepts only an exact canonical Product and Offer href including its query', () => {
  const pageUrl = 'https://shop.example/products/requested-product?variant=blue';
  const matching = extractGenericProduct(script('application/ld+json', {
    '@type': 'Product', name: 'Requested', url: pageUrl, image: '/media/requested.jpg',
    offers: { price: '10.00', url: pageUrl }
  }), pageUrl);
  assert.equal(matching.fields.title, 'Requested');
  assert.deepEqual(matching.warnings, []);

  for (const product of [
    { '@type': 'Product', name: 'Wrong query', url: 'https://shop.example/products/requested-product?variant=red' },
    { '@type': 'Product', name: 'Wrong offer query', url: pageUrl,
      offers: { price: '10.00', url: 'https://shop.example/products/requested-product?variant=red' } }
  ]) {
    const result = extractGenericProduct(script('application/ld+json', product), pageUrl);
    assert.equal(result.fields.title, null);
    assert.deepEqual(result.images, []);
    assert.deepEqual(result.warnings, [{ code: 'product-page-mismatch' }]);
  }
});

test('accepts a base product page when an Offer URL selects an extracted Shopify variant', () => {
  const pageUrl = 'https://shop.example/products/requested-product';
  const variantId = 42657305067614;
  const html = script('application/ld+json', {
    '@type': 'Product', name: 'Requested', url: pageUrl,
    offers: { url: `${pageUrl}?variant=${variantId}` }
  }) + script('application/json', { product: {
    id: 42, title: 'Requested', product_type: 'Fountain Pen', vendor: 'Example Works', tags: [],
    options: [{ name: 'Nib', position: 1, values: ['Fine'] }],
    variants: [{ id: variantId, title: 'Fine', option1: 'Fine', available: true }]
  } });

  const result = extractGenericProduct(html, pageUrl);

  assert.equal(result.fields.title, 'Requested');
  assert.equal(result.fields.supplierProductId, 42);
  assert.equal(result.fields.url, pageUrl);
  const offerEvidence = result.evidence.url.find(({ offerUrl }) => offerUrl === true);
  assert.deepEqual(offerEvidence, {
    source: 'json-ld', path: 'scripts[0].$.offers[0].url', value: pageUrl,
    canonicalProductUrl: true, offerUrl: true, declaredUrl: `${pageUrl}?variant=${variantId}`
  });
  assert.deepEqual(result.warnings, []);
});

test('rejects non-canonical or unbound Shopify Offer variant selectors', () => {
  const pageUrl = 'https://shop.example/products/requested-product';
  const cases = [
    { label: 'null ID', id: null, offerUrl: `${pageUrl}?variant=null` },
    { label: 'non-decimal ID', id: 'foo', offerUrl: `${pageUrl}?variant=foo` },
    { label: 'non-canonical decimal ID', id: '01', offerUrl: `${pageUrl}?variant=01` },
    { label: 'zero ID', id: 0, offerUrl: `${pageUrl}?variant=0` },
    { label: 'negative ID', id: -1, offerUrl: `${pageUrl}?variant=-1` },
    { label: 'unsafe numeric ID', id: Number.MAX_SAFE_INTEGER + 1, offerUrl: `${pageUrl}?variant=${Number.MAX_SAFE_INTEGER + 1}` },
    { label: 'unknown ID', id: 123, offerUrl: `${pageUrl}?variant=124` },
    { label: 'duplicate selector', id: 123, offerUrl: `${pageUrl}?variant=123&variant=123` },
    { label: 'extra parameter', id: 123, offerUrl: `${pageUrl}?variant=123&utm_source=test` },
    { label: 'encoded key', id: 123, offerUrl: `${pageUrl}?%76ariant=123` },
    { label: 'encoded value', id: 123, offerUrl: `${pageUrl}?variant=%31%32%33` }
  ];
  for (const { label, id, offerUrl } of cases) {
    const html = script('application/ld+json', {
      '@type': 'Product', name: 'Requested', url: pageUrl, offers: { url: offerUrl }
    }) + script('application/json', { product: {
      id: 42, title: 'Requested', options: [{ name: 'Nib', position: 1, values: ['Fine'] }],
      variants: [{ id, title: 'Fine', option1: 'Fine' }]
    } });
    const result = extractGenericProduct(html, pageUrl);
    assert.equal(result.fields.title, null, label);
    assert.deepEqual(result.warnings, [{ code: 'product-page-mismatch' }], label);
  }
});

test('rejects credential-bearing and fragment-bearing Product and Offer canonical URLs', () => {
  for (const product of [
    { '@type': 'Product', name: 'Credentials', url: 'https://user:pass@shop.example/products/requested-product' },
    { '@type': 'Product', name: 'Fragment', url: 'https://shop.example/products/requested-product#details' },
    { '@type': 'Product', name: 'Offer credentials', url: 'https://shop.example/products/requested-product',
      offers: { price: '10.00', url: 'https://user:pass@shop.example/products/requested-product' } },
    { '@type': 'Product', name: 'Offer fragment', url: 'https://shop.example/products/requested-product',
      offers: { price: '10.00', url: 'https://shop.example/products/requested-product#buy' } }
  ]) {
    const result = extractGenericProduct(script('application/ld+json', product), 'https://shop.example/products/requested-product');
    assert.equal(result.fields.title, null);
    assert.deepEqual(result.images, []);
    assert.deepEqual(result.warnings, [{ code: 'invalid-product-page-url' }]);
  }
});

test('extracts identified Shopify product variants with minor-unit price metadata', async () => {
  const result = extractGenericProduct(await fixture('product-variants.html'), 'https://shop.example/products/folio');
  assert.equal(result.fields.title, 'Canvas Folio');
  assert.equal(result.fields.sku, null);
  assert.equal(result.fields.price, null); // variants disagree
  assert.deepEqual(result.variants[0], {
    id: 101, title: 'A5 / Natural', sku: null, price: 2400, priceScale: 'minor', currency: 'USD', available: true,
    options: { Size: 'A5', Color: 'Natural' }
  });
  assert.equal(result.evidence.variants[0].path, 'scripts[0].$.product.variants[0]');
  assert.equal(result.evidence.price[0].scale, 'minor');
});

test('extracts public Shopify identity, reviewed metadata, and multi-axis option provenance', async () => {
  const result = extractGenericProduct(await fixture('product-variants.html'), 'https://shop.example/products/folio');
  assert.equal(result.fields.supplierProductId, 987654321);
  assert.equal(result.fields.productType, 'Leather Pen Case');
  assert.equal(result.fields.vendor, 'Example Works');
  assert.deepEqual(result.fields.tags, ['folio', 'own-brand']);
  assert.deepEqual(result.options, [
    { name: 'Size', position: 1, values: ['A5', 'A4'] },
    { name: 'Color', position: 2, values: ['Natural', 'Black'] }
  ]);
  assert.equal(result.evidence.supplierProductId[0].path, 'scripts[0].$.product.id');
  assert.equal(result.evidence.productType[0].path, 'scripts[0].$.product.product_type');
  assert.equal(result.evidence.vendor[0].path, 'scripts[0].$.product.vendor');
  assert.equal(result.evidence.tags[0].path, 'scripts[0].$.product.tags');
  assert.equal(result.evidence.options[0].path, 'scripts[0].$.product.options[0]');
  assert.equal(result.evidence.variantOptions[0].path, 'scripts[0].$.product.variants[0].option1');
});

test('rejects malformed Shopify metadata and option values instead of coercing them', () => {
  const product = {
    id: {}, title: 'Malformed', product_type: ['Pen'], vendor: 7, tags: 'tag',
    options: [{ name: 'Size', position: 1, values: 'A5' }],
    variants: [{ id: 1, title: 'Bad', option1: { value: 'A5' } }]
  };
  const result = extractGenericProduct(script('application/json', { product }), 'https://shop.example/products/bad');
  assert.equal(result.fields.supplierProductId, null);
  assert.equal(result.fields.productType, null);
  assert.equal(result.fields.vendor, null);
  assert.deepEqual(result.fields.tags, []);
  assert.deepEqual(result.options, []);
  assert.equal(result.variants.every((variant) => Object.keys(variant.options).length === 0), true);
  assert.deepEqual(result.variants[0].options, {});
});

test('fails new identity and metadata fields closed on conflict and truncation', () => {
  const first = { product: { id: 1, title: 'P', product_type: 'Fountain Pen', vendor: 'Own', tags: ['own'], options: [{ name: 'Nib', values: ['Fine'] }], variants: [{ id: 1, option1: 'Fine' }] } };
  const second = { product: { id: 2, title: 'P', product_type: 'Ink', vendor: 'Other', tags: ['licensed'], options: [{ name: 'Size', values: ['10 ml'] }], variants: [{ id: 2, option1: '10 ml' }] } };
  const result = extractGenericProduct(script('application/json', first) + script('application/json', second), 'https://shop.example/products/p');
  for (const field of ['supplierProductId', 'productType', 'vendor']) assert.equal(result.fields[field], null);
  assert.deepEqual(result.fields.tags, []);
  assert.deepEqual(result.options, []);
  assert.equal(result.variants.every((variant) => Object.keys(variant.options).length === 0), true);
  for (const field of ['supplierProductId', 'productType', 'vendor', 'tags', 'options']) {
    assert.equal(result.warnings.some((warning) => warning.code === 'conflicting-evidence' && warning.field === field), true);
  }

  const scripts = Array.from({ length: 65 }, (_, index) => script('application/json', {
    product: { id: index, title: 'P', product_type: 'Fountain Pen', vendor: 'Own', tags: ['own'], options: [{ name: 'Nib', values: ['Fine'] }] }
  })).join('');
  const truncated = extractGenericProduct(scripts, 'https://shop.example/products/p');
  for (const field of ['supplierProductId', 'productType', 'vendor', 'tags', 'options']) {
    const value = field === 'options' ? truncated.options : truncated.fields[field];
    assert.deepEqual(value, ['tags', 'options'].includes(field) ? [] : null);
    assert.equal(truncated.warnings.some((warning) => warning.code === 'truncated-evidence' && warning.field === field), true);
  }
});

test('rejects the entire option matrix when valid and malformed definitions are mixed', () => {
  const product = {
    id: 1, title: 'Mixed definitions',
    options: [{ name: 'Nib', position: 1, values: ['Fine'] }, { name: 'Trim', position: 2, values: 'Gold' }],
    variants: [{ id: 1, title: 'Fine / Gold', option1: 'Fine', option2: 'Gold' }]
  };
  const result = extractGenericProduct(script('application/json', { product }), 'https://shop.example/products/mixed');
  assert.deepEqual(result.options, []);
  assert.deepEqual(result.variants[0].options, {});
  assert.equal(result.warnings.some(({ code }) => code === 'invalid-option-matrix'), true);
  assert.deepEqual(result.evidence.options.map(({ path }) => path), [
    'scripts[0].$.product.options[0]', 'scripts[0].$.product.options[1]'
  ]);
  assert.deepEqual(result.evidence.variantOptions.map(({ path }) => path), [
    'scripts[0].$.product.variants[0].option1', 'scripts[0].$.product.variants[0].option2'
  ]);
});

test('rejects duplicate normalized option names and duplicate or non-positive positions atomically', () => {
  for (const options of [
    [{ name: 'Nib', position: 1, values: ['Fine'] }, { name: ' nib ', position: 2, values: ['Fine'] }],
    [{ name: 'Nib', position: 1, values: ['Fine'] }, { name: 'Trim', position: 1, values: ['Gold'] }],
    [{ name: 'Nib', position: 0, values: ['Fine'] }]
  ]) {
    const result = extractGenericProduct(script('application/json', {
      product: { id: 1, title: 'Duplicates', options, variants: [{ id: 1, option1: 'Fine', option2: 'Gold' }] }
    }), 'https://shop.example/products/duplicates');
    assert.deepEqual(result.options, []);
    assert.deepEqual(result.variants[0].options, {});
    assert.equal(result.warnings.some(({ code }) => code === 'invalid-option-matrix'), true);
  }
});

test('rejects undeclared values and missing or extra variant axes without a partial matrix', () => {
  const options = [{ name: 'Nib', position: 1, values: ['Fine'] }, { name: 'Trim', position: 2, values: ['Gold'] }];
  for (const variant of [
    { id: 1, option1: 'Medium', option2: 'Gold' },
    { id: 1, option1: 'Fine' },
    { id: 1, option1: 'Fine', option2: 'Gold', option3: 'Extra' }
  ]) {
    const result = extractGenericProduct(script('application/json', {
      product: { id: 1, title: 'Invalid variant', options, variants: [variant] }
    }), 'https://shop.example/products/invalid-variant');
    assert.deepEqual(result.options, []);
    assert.deepEqual(result.variants[0].options, {});
    assert.equal(result.warnings.some(({ code }) => code === 'invalid-option-matrix'), true);
  }
});

test('distinguishes absent options from a present malformed options container', () => {
  const absent = extractGenericProduct(script('application/json', {
    product: { id: 1, title: 'No options', variants: [{ id: 1, title: 'Default Title' }] }
  }), 'https://shop.example/products/no-options');
  assert.equal(absent.warnings.some(({ code }) => code === 'invalid-option-matrix'), false);

  const malformed = extractGenericProduct(script('application/json', {
    product: { id: 2, title: 'Bad options', options: 'bad', variants: [{ id: 2, title: 'Default Title' }] }
  }), 'https://shop.example/products/bad-options');
  assert.deepEqual(malformed.options, []);
  assert.deepEqual(malformed.variants[0].options, {});
  assert.equal(malformed.warnings.some(({ code }) => code === 'invalid-option-matrix'), true);
});

test('rejects an entire declared matrix when variants contains a non-record member', () => {
  const result = extractGenericProduct(script('application/json', {
    product: {
      id: 1, title: 'Mixed variants', options: [{ name: 'Nib', position: 1, values: ['Fine'] }],
      variants: [null, { id: 1, title: 'Fine', option1: 'Fine' }]
    }
  }), 'https://shop.example/products/mixed-variants');
  assert.deepEqual(result.options, []);
  assert.equal(result.variants.every((variant) => Object.keys(variant.options).length === 0), true);
  assert.equal(result.warnings.some(({ code }) => code === 'invalid-option-matrix'), true);
});

test('rejects declared options when variants are empty, absent, or malformed', () => {
  const options = [{ name: 'Nib', position: 1, values: ['Fine'] }];
  for (const product of [
    { id: 1, title: 'Empty', options, variants: [] },
    { id: 2, title: 'Absent', options },
    { id: 3, title: 'Malformed', options, variants: 'bad' }
  ]) {
    const result = extractGenericProduct(script('application/json', { product }), 'https://shop.example/products/incomplete');
    assert.deepEqual(result.options, []);
    assert.equal(result.warnings.some(({ code }) => code === 'invalid-option-matrix'), true);
  }
});

test('applies conflict policy to non-identity scalar facts across scripts and graph nodes', () => {
  const first = { '@graph': [{ '@type': 'Product', name: 'A', description: 'one', sku: 'S1', offers: { price: '20', priceCurrency: 'USD', url: '/item' } }] };
  const second = { '@type': 'Product', name: 'B', description: 'two', sku: 'S2', offers: { price: '21', priceCurrency: 'CAD', url: '/item' } };
  const result = extractGenericProduct(script('application/ld+json', first) + script('application/ld+json', second), 'https://shop.example/item');
  for (const field of ['title', 'description', 'sku', 'price', 'currency']) assert.equal(result.fields[field], null);
  assert.equal(result.fields.url, 'https://shop.example/item');
  assert.deepEqual(result.warnings.filter(({ code }) => code === 'conflicting-evidence').map(({ field }) => field).sort(),
    ['currency', 'description', 'price', 'sku', 'title']);
  assert.equal(result.evidence.title[0].path, 'scripts[0].$.@graph[0].name');
  assert.equal(result.evidence.title[1].path, 'scripts[1].$.name');
});

test('ignores non-scalar facts instead of stringifying them', () => {
  const product = { '@type': 'Product', name: { text: 'not scalar' }, description: ['no'], sku: { value: 'S' }, offers: { price: {}, priceCurrency: [] } };
  const result = extractGenericProduct(script('application/ld+json', product), 'https://shop.example/item');
  assert.equal(result.fields.title, null);
  assert.equal(result.fields.description, null);
  assert.equal(result.fields.sku, null);
  assert.equal(result.fields.price, null);
  assert.equal(result.fields.currency, null);
});

test('ignores unrelated hydration JSON and recognizes only marked product roots', () => {
  const hydration = script('application/json', { title: 'Site title', images: ['/tracking.png'], variants: [{ price: 1 }] });
  const marked = script('application/json', { type: 'product', id: 9, title: 'Marked', variants: [{ id: 1, price: 500, currency: 'USD' }] });
  const result = extractGenericProduct(hydration + marked, 'https://shop.example/item');
  assert.equal(result.fields.title, 'Marked');
  assert.equal(result.fields.price, 500);
  assert.equal(result.fields.priceScale, 'minor');
  assert.equal(result.evidence.title[0].path, 'scripts[1].$.title');
});

test('rejects an unmarked nested product-shaped hydration record', () => {
  const hydration = script('application/json', {
    product: { title: 'Analytics configuration', images: ['https://tracker.example/pixel.gif'] }
  });
  const result = extractGenericProduct(hydration, 'https://shop.example/item');
  assert.equal(result.fields.title, null);
  assert.deepEqual(result.images, []);
  assert.deepEqual(result.evidence, {});
});

test('keeps mixed major/minor price evidence unresolved even when numerically similar', () => {
  const ld = script('application/ld+json', { '@type': 'Product', name: 'P', offers: { price: '24.00', priceCurrency: 'USD' } });
  const embedded = script('application/json', { product: { id: 1, title: 'P', variants: [{ id: 1, price: 2400, currency: 'USD' }] } });
  const result = extractGenericProduct(ld + embedded, 'https://shop.example/item');
  assert.equal(result.fields.price, null);
  assert.equal(result.fields.priceScale, null);
  assert.equal(result.warnings.find(({ field }) => field === 'price').code, 'conflicting-evidence');
  assert.deepEqual(result.evidence.price.map(({ scale }) => scale), ['major', 'minor']);
});

test('rejects unsafe URLs and hostile JSON shapes', () => {
  const html = script('application/ld+json', { '@type': 'Product', name: 'Safe', image: ['javascript:x', 'data:image/png,x'], offers: { url: 'file:///x' } })
    + '<script type="application/json">{"__proto__":{"polluted":true},"product":[]}</script>';
  const result = extractGenericProduct(html, 'https://shop.example/item');
  assert.equal(result.fields.url, null);
  assert.deepEqual(result.images, []);
  assert.equal({}.polluted, undefined);
});

test('fails closed before Cheerio when HTML exceeds the input limit', () => {
  const result = extractGenericProduct('x'.repeat(3 * 1024 * 1024 + 1), 'https://shop.example/item');
  assert.equal(result.fields.title, null);
  assert.deepEqual(result.warnings.map(({ code }) => code), ['html-too-large']);
});

test('accepts current Ferris HTML below the explicit 3 MiB ceiling', () => {
  const product = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'Product', name: 'Current Ferris Product',
    brand: { '@type': 'Brand', name: 'Ferris Wheel Press' },
    offers: [{ '@type': 'Offer', priceCurrency: 'USD', price: '22.00', url: 'https://ferriswheelpress.com/products/current' }],
    url: 'https://ferriswheelpress.com/products/current'
  })}</script>`;
  const html = `${product}<!--${'x'.repeat(2_040_000)}-->`;
  const result = extractGenericProduct(html, 'https://ferriswheelpress.com/products/current');
  assert.equal(result.fields.title, 'Current Ferris Product');
  assert.equal(result.fields.currency, 'USD');
  assert.equal(result.warnings.some(({ code }) => code === 'html-too-large'), false);
});

test('rejects HTML beyond the explicit 3 MiB ceiling', () => {
  const result = extractGenericProduct('x'.repeat(3 * 1024 * 1024 + 1), 'https://ferriswheelpress.com/products/current');
  assert.deepEqual(result.warnings.map(({ code }) => code), ['html-too-large']);
});

test('applies the HTML bound to UTF-8 bytes as well as characters', () => {
  const result = extractGenericProduct('界'.repeat(1_100_000), 'https://shop.example/item');
  assert.deepEqual(result.warnings.map(({ code }) => code), ['html-too-large']);
});

test('bounds aggregate scripts, graph nodes, variants, images, and traversal depth', () => {
  const manyScripts = Array.from({ length: 65 }, (_, i) => script('application/json', { product: { id: i, title: `P${i}` } })).join('');
  const scriptsResult = extractGenericProduct(manyScripts, 'https://shop.example/item');
  assert.equal(scriptsResult.warnings.some(({ code }) => code === 'script-count-limit'), true);
  assert.equal(scriptsResult.evidence.title.length <= 64, true);

  const padded = Array.from({ length: 4 }, (_, i) => script('application/json', {
    product: { id: i, title: `P${i}`, padding: 'x'.repeat(400_000) }
  })).join('');
  const aggregateResult = extractGenericProduct(padded, 'https://shop.example/item');
  assert.equal(aggregateResult.warnings.some(({ code }) => code === 'aggregate-script-bytes-limit'), true);

  const crowded = { '@type': 'Product', name: 'P', image: Array.from({ length: 257 }, (_, i) => `/i${i}.jpg`) };
  crowded.variants = Array.from({ length: 257 }, (_, i) => ({ id: i, price: i }));
  const graph = { '@graph': Array.from({ length: 129 }, (_, i) => ({ '@type': 'Product', name: `G${i}` })) };
  const result = extractGenericProduct(script('application/ld+json', crowded) + script('application/ld+json', graph), 'https://shop.example/item');
  assert.equal(result.images.length <= 256, true);
  assert.equal(result.warnings.some(({ code }) => code === 'image-limit'), true);
  assert.equal(result.warnings.some(({ code }) => code === 'graph-node-limit'), true);

  const variantProduct = { product: { id: 1, title: 'P', variants: Array.from({ length: 257 }, (_, i) => ({ id: i })) } };
  const variantResult = extractGenericProduct(script('application/json', variantProduct), 'https://shop.example/item');
  assert.equal(variantResult.variants.length, variantResult.evidence.variants.length);
  assert.equal(variantResult.variants.length <= 128, true);
  assert.equal(variantResult.warnings.some(({ code, field }) => code === 'truncated-evidence' && field === 'variants'), true);

  let deep = { '@type': 'Product', name: 'too deep' };
  for (let i = 0; i < 22; i += 1) deep = { '@graph': [deep] };
  assert.equal(extractGenericProduct(script('application/ld+json', deep), 'https://shop.example/item').fields.title, null);
});

test('caps JSON-LD offers and aggregate evidence candidates', () => {
  const offers = Array.from({ length: 20_000 }, (_, index) => ({
    price: String(index)
  }));
  const result = extractGenericProduct(script('application/ld+json', {
    '@type': 'Product', name: 'Offer flood', offers
  }), 'https://shop.example/item');
  assert.equal(result.evidence.price.length <= 256, true);
  assert.equal(Object.values(result.evidence).flat().length <= 1_024, true);
  assert.equal(result.warnings.some(({ code }) => code === 'offer-limit'), true);
  assert.equal(result.warnings.some(({ code }) => code === 'evidence-limit'), true);
});

test('does not resolve an early price when later offer evidence is truncated', () => {
  const offers = Array.from({ length: 20_000 }, (_, index) => ({ price: index === 19_999 ? '20' : '10' }));
  const result = extractGenericProduct(script('application/ld+json', {
    '@type': 'Product', name: 'Late conflict', offers
  }), 'https://shop.example/item');
  assert.equal(result.fields.price, null);
  assert.equal(result.fields.priceScale, null);
  assert.equal(result.warnings.some(({ code, field }) => code === 'truncated-evidence' && field === 'price'), true);
});

test('returns only images and variants that retain one-to-one provenance', () => {
  const product = {
    id: 1, title: 'Flood',
    images: Array.from({ length: 257 }, (_, index) => `/image-${index}.jpg`),
    variants: Array.from({ length: 257 }, (_, index) => ({ id: index, price: index, currency: 'USD' }))
  };
  const result = extractGenericProduct(script('application/json', { product }), 'https://shop.example/item');
  assert.equal(result.images.length, result.evidence.images.length);
  assert.equal(result.variants.length, result.evidence.variants.length);
  assert.equal(result.images.length <= 128, true);
  assert.equal(result.variants.length <= 128, true);
  assert.deepEqual(result.images.map(({ path }) => path), result.evidence.images.map(({ path }) => path));
  assert.deepEqual(result.variants.map((_, index) => result.evidence.variants[index].path),
    result.evidence.variants.map(({ path }) => path));
});

test('variant truncation leaves variant-derived scalar facts unresolved', () => {
  const variants = Array.from({ length: 257 }, (_, index) => ({
    id: index, sku: index === 256 ? 'LATE' : 'EARLY',
    price: index === 256 ? 2000 : 1000, currency: index === 256 ? 'CAD' : 'USD'
  }));
  const result = extractGenericProduct(script('application/json', {
    product: { id: 1, title: 'Variant flood', variants }
  }), 'https://shop.example/item');
  assert.equal(result.fields.price, null);
  assert.equal(result.fields.currency, null);
  assert.equal(result.fields.sku, null);
  for (const field of ['price', 'currency', 'sku']) {
    assert.equal(result.warnings.some((warning) => warning.code === 'truncated-evidence' && warning.field === field), true);
  }
});

test('graph-node truncation invalidates earlier scalar resolutions', () => {
  const graph = Array.from({ length: 129 }, (_, index) => ({
    '@type': 'Product', name: index === 128 ? 'Late conflict' : 'Early title'
  }));
  const result = extractGenericProduct(script('application/ld+json', { '@graph': graph }), 'https://shop.example/item');
  assert.equal(result.fields.title, null);
  assert.equal(result.warnings.some(({ code, field }) => code === 'truncated-evidence' && field === 'title'), true);
});

test('script-count and traversal skips invalidate potentially conflicting scalar facts', () => {
  const scripts = Array.from({ length: 65 }, (_, index) => script('application/ld+json', {
    '@type': 'Product', name: index === 64 ? 'Late conflict' : 'Early title'
  })).join('');
  const scriptResult = extractGenericProduct(scripts, 'https://shop.example/item');
  assert.equal(scriptResult.fields.title, null);
  assert.equal(scriptResult.warnings.some(({ code, field }) => code === 'truncated-evidence' && field === 'title'), true);

  let deep = { '@type': 'Product', name: 'Deep conflict' };
  for (let index = 0; index < 22; index += 1) deep = { '@graph': [deep] };
  const traversalResult = extractGenericProduct(
    script('application/ld+json', { '@type': 'Product', name: 'Early title' }) + script('application/ld+json', deep),
    'https://shop.example/item'
  );
  assert.equal(traversalResult.fields.title, null);
  assert.equal(traversalResult.warnings.some(({ code, field }) => code === 'truncated-evidence' && field === 'title'), true);
});
