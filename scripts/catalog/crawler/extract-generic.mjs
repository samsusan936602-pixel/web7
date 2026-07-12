import * as cheerio from 'cheerio';

const EMPTY_FIELDS = Object.freeze({
  title: null, description: null, sku: null, price: null, currency: null, url: null
});

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function safeUrl(value, pageUrl) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const resolved = new URL(value.trim(), pageUrl);
    return resolved.protocol === 'http:' || resolved.protocol === 'https:' ? resolved.href : null;
  } catch {
    return null;
  }
}

function addEvidence(evidence, field, source, path, value) {
  (evidence[field] ??= []).push({ source, path, value });
}

function asImage(value, pageUrl, source, path) {
  const rawUrl = typeof value === 'string' ? value : isRecord(value) ? value.url ?? value.src : null;
  const url = safeUrl(rawUrl, pageUrl);
  if (!url) return null;
  const width = isRecord(value) && Number.isFinite(Number(value.width)) ? Number(value.width) : null;
  return { url, width, source, path };
}

function productNodes(value, depth = 0) {
  if (depth > 20) return [];
  if (Array.isArray(value)) return value.flatMap((item) => productNodes(item, depth + 1));
  if (!isRecord(value)) return [];
  const nodes = value['@graph'] ? productNodes(value['@graph'], depth + 1) : [];
  const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
  return types.includes('Product') ? [value, ...nodes] : nodes;
}

export function extractGenericProduct(html, pageUrl) {
  const fields = { ...EMPTY_FIELDS };
  const variants = [];
  const images = [];
  const evidence = {};
  const warnings = [];
  const $ = cheerio.load(typeof html === 'string' ? html : '');
  const parseScript = (element, source) => {
    const text = $(element).text();
    if (text.length > 1_000_000) {
      warnings.push({ source, code: 'script-too-large', message: 'Structured-data script exceeds the parsing limit.' });
      return null;
    }
    try { return JSON.parse(text); } catch { return null; }
  };

  $('script[type="application/ld+json"]').each((scriptIndex, element) => {
    const parsed = parseScript(element, 'json-ld');
    if (parsed === null) return;
    for (const product of productNodes(parsed)) {
      const set = (field, key, path = `$.${key}`) => {
        const value = product[key];
        if (value === undefined || value === null) return;
        fields[field] ??= value;
        addEvidence(evidence, field, 'json-ld', path, value);
      };
      set('title', 'name'); set('description', 'description'); set('sku', 'sku');
      const offer = Array.isArray(product.offers) ? product.offers[0] : product.offers;
      if (isRecord(offer)) {
        for (const [field, key] of [['price', 'price'], ['currency', 'priceCurrency']]) {
          if (offer[key] !== undefined && offer[key] !== null) {
            fields[field] ??= offer[key];
            addEvidence(evidence, field, 'json-ld', `$.offers.${key}`, offer[key]);
          }
        }
        const url = safeUrl(offer.url, pageUrl);
        if (url) { fields.url ??= url; addEvidence(evidence, 'url', 'json-ld', '$.offers.url', offer.url); }
      }
      const rawImages = Array.isArray(product.image) ? product.image : product.image ? [product.image] : [];
      rawImages.forEach((value, index) => {
        const path = `$.image[${index}]`;
        const image = asImage(value, pageUrl, 'json-ld', path);
        if (image) { images.push(image); addEvidence(evidence, 'images', 'json-ld', path, value); }
      });
    }
  });

  $('script[type="application/json"]').each((scriptIndex, element) => {
    const parsed = parseScript(element, 'embedded-json');
    if (parsed === null) return;
    const product = isRecord(parsed?.product) ? parsed.product : parsed;
    if (!isRecord(product)) return;
    for (const [field, key] of [['title', 'title'], ['description', 'description']]) {
      if (product[key] !== undefined && product[key] !== null) {
        fields[field] ??= product[key];
        addEvidence(evidence, field, 'embedded-json', `$.product.${key}`, product[key]);
      }
    }
    if (Array.isArray(product.variants)) product.variants.forEach((value, index) => {
      if (!isRecord(value)) return;
      variants.push({
        id: value.id ?? null, title: value.title ?? null, sku: value.sku ?? null,
        price: value.price ?? null, currency: value.currency ?? null, available: value.available ?? null
      });
      addEvidence(evidence, 'variants', 'embedded-json', `$.product.variants[${index}]`, value);
      if (value.price !== undefined && value.price !== null) {
        addEvidence(evidence, 'price', 'embedded-json', `$.product.variants[${index}].price`, value.price);
      }
      if (value.currency !== undefined && value.currency !== null) {
        addEvidence(evidence, 'currency', 'embedded-json', `$.product.variants[${index}].currency`, value.currency);
      }
    });
    const rawImages = Array.isArray(product.images) ? product.images : [];
    rawImages.forEach((value, index) => {
      const path = `$.product.images[${index}]`;
      const image = asImage(value, pageUrl, 'embedded-json', path);
      if (image) { images.push(image); addEvidence(evidence, 'images', 'embedded-json', path, value); }
    });
  });

  for (const field of ['price', 'currency']) {
    const candidates = evidence[field] ?? [];
    const distinct = new Set(candidates.map(({ value }) => `${typeof value}:${String(value)}`));
    if (distinct.size > 1) {
      fields[field] = null;
      warnings.push({ field, code: 'conflicting-evidence', message: `Conflicting ${field} values remain unresolved.` });
    } else if (fields[field] === null && candidates.length === 1) {
      fields[field] = candidates[0].value;
    }
  }
  images.sort((a, b) => (b.width ?? -1) - (a.width ?? -1));
  return { fields, variants, images, evidence, warnings };
}
