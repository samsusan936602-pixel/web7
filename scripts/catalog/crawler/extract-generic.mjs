import * as cheerio from 'cheerio';

const LIMITS = Object.freeze({
  html: 2_000_000, scripts: 64, scriptBytes: 1_000_000, aggregateScriptBytes: 1_500_000,
  graphNodes: 128, depth: 20, offers: 256, variants: 256, images: 256, evidencePerField: 128
});
const SCALAR_FIELDS = ['title', 'description', 'sku', 'price', 'currency', 'url', 'supplierProductId', 'productType', 'vendor'];
const RESOLVED_FIELDS = [...SCALAR_FIELDS, 'tags', 'options'];
const EVIDENCE_STATE = Symbol('evidenceState');

function emptyResult(warnings = []) {
  return {
    fields: { title: null, description: null, sku: null, price: null, priceScale: null, currency: null, url: null,
      supplierProductId: null, productType: null, vendor: null, tags: [] },
    options: [], variants: [], images: [], evidence: {}, warnings
  };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value) {
  return typeof value === 'string' && value.length > 0;
}

function safeUrl(value, pageUrl) {
  if (!isText(value)) return null;
  try {
    const url = new URL(value.trim(), pageUrl);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch { return null; }
}

function warnOnce(warnings, code, extra = {}) {
  if (!warnings.some((warning) => warning.code === code && warning.field === extra.field)) {
    warnings.push({ code, ...extra });
  }
}

function addCandidate(result, field, source, path, value, metadata = {}) {
  const state = result[EVIDENCE_STATE];
  const count = state.counts.get(field) ?? 0;
  if (count >= LIMITS.evidencePerField) {
    state.truncated.add(field);
    warnOnce(result.warnings, 'evidence-limit', { field });
    warnOnce(result.warnings, 'truncated-evidence', { field });
    return false;
  }
  state.counts.set(field, count + 1);
  (result.evidence[field] ??= []).push({ source, path, value, ...metadata });
  return true;
}

function markTruncated(result, field) {
  result[EVIDENCE_STATE].truncated.add(field);
  warnOnce(result.warnings, 'truncated-evidence', { field });
}

function markAllScalars(result) {
  for (const field of RESOLVED_FIELDS) markTruncated(result, field);
}

function markVariantScalars(result) {
  for (const field of ['sku', 'price', 'currency']) markTruncated(result, field);
}

function collectProductNodes(value, rootPath, state, depth = 0) {
  if (depth > LIMITS.depth) {
    warnOnce(state.warnings, 'traversal-depth-limit');
    markAllScalars(state.result);
    return [];
  }
  if (Array.isArray(value)) {
    const nodes = [];
    for (let index = 0; index < value.length; index += 1) {
      if (state.graphNodes >= LIMITS.graphNodes) {
        warnOnce(state.warnings, 'graph-node-limit');
        markAllScalars(state.result);
        break;
      }
      state.graphNodes += 1;
      nodes.push(...collectProductNodes(value[index], `${rootPath}[${index}]`, state, depth + 1));
    }
    return nodes;
  }
  if (!isRecord(value)) return [];
  const types = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
  const result = types.includes('Product') ? [{ product: value, path: rootPath }] : [];
  if (value['@graph'] !== undefined) {
    result.push(...collectProductNodes(value['@graph'], `${rootPath}.@graph`, state, depth + 1));
  }
  return result;
}

function embeddedProduct(parsed) {
  if (!isRecord(parsed)) return null;
  if (isRecord(parsed.product)) {
    const product = parsed.product;
    const identified = product.type === 'product' || product['@type'] === 'Product'
      || isText(product.id) || Number.isFinite(product.id)
      || Array.isArray(product.variants) || isRecord(product.offers) || Array.isArray(product.offers);
    return identified ? { product, path: '$.product' } : null;
  }
  const marker = parsed.type === 'product' || parsed['@type'] === 'Product';
  return marker && (isText(parsed.id) || Number.isFinite(parsed.id)) ? { product: parsed, path: '$' } : null;
}

function addImage(value, pageUrl, source, path, result) {
  if (result.images.length >= LIMITS.images) {
    warnOnce(result.warnings, 'image-limit');
    return;
  }
  const rawUrl = typeof value === 'string' ? value : isRecord(value) ? value.url ?? value.src : null;
  const url = safeUrl(rawUrl, pageUrl);
  if (!url) return;
  const numericWidth = isRecord(value) ? Number(value.width) : NaN;
  const width = Number.isFinite(numericWidth) && numericWidth >= 0 ? numericWidth : null;
  if (!addCandidate(result, 'images', source, path, value)) {
    warnOnce(result.warnings, 'image-limit');
    return;
  }
  result.images.push({ url, width, source, path });
}

function readJsonLdProduct(product, basePath, source, pageUrl, result) {
  for (const [field, key] of [['title', 'name'], ['description', 'description'], ['sku', 'sku']]) {
    if (isText(product[key])) addCandidate(result, field, source, `${basePath}.${key}`, product[key]);
  }
  const offers = Array.isArray(product.offers) ? product.offers : product.offers === undefined ? [] : [product.offers];
  if (offers.length > LIMITS.offers) {
    warnOnce(result.warnings, 'offer-limit');
    for (const field of ['price', 'currency', 'url']) markTruncated(result, field);
  }
  offers.slice(0, LIMITS.offers).forEach((offer, index) => {
    if (!isRecord(offer)) return;
    const offerPath = `${basePath}.offers[${index}]`;
    if (isText(offer.price) || Number.isFinite(offer.price)) {
      addCandidate(result, 'price', source, `${offerPath}.price`, offer.price, { scale: 'major' });
    }
    if (isText(offer.priceCurrency)) addCandidate(result, 'currency', source, `${offerPath}.priceCurrency`, offer.priceCurrency);
    const url = safeUrl(offer.url, pageUrl);
    if (url) addCandidate(result, 'url', source, `${offerPath}.url`, url);
  });
  const imageValues = Array.isArray(product.image) ? product.image : product.image === undefined ? [] : [product.image];
  imageValues.forEach((image, index) => addImage(image, pageUrl, source, `${basePath}.image[${index}]`, result));
}

function readEmbeddedProduct(product, basePath, source, pageUrl, result) {
  for (const [field, key] of [['title', 'title'], ['description', 'description'], ['sku', 'sku']]) {
    if (isText(product[key])) addCandidate(result, field, source, `${basePath}.${key}`, product[key]);
  }
  const productUrl = safeUrl(product.url, pageUrl);
  if (productUrl) addCandidate(result, 'url', source, `${basePath}.url`, productUrl);
  if (isText(product.id) || Number.isFinite(product.id)) addCandidate(result, 'supplierProductId', source, `${basePath}.id`, product.id);
  const productTypeKey = isText(product.product_type) ? 'product_type'
    : isText(product.type) && product.type !== 'product' ? 'type' : null;
  if (productTypeKey) addCandidate(result, 'productType', source, `${basePath}.${productTypeKey}`, product[productTypeKey]);
  if (isText(product.vendor)) addCandidate(result, 'vendor', source, `${basePath}.vendor`, product.vendor);
  if (Array.isArray(product.tags) && product.tags.every(isText)) {
    addCandidate(result, 'tags', source, `${basePath}.tags`, [...product.tags]);
  }
  const optionDefinitions = [];
  if (Array.isArray(product.options)) {
    for (let index = 0; index < product.options.length; index += 1) {
      const option = product.options[index];
      if (!isRecord(option) || !isText(option.name) || !Array.isArray(option.values) || !option.values.every(isText)) continue;
      const numericPosition = Number(option.position ?? index + 1);
      if (!Number.isInteger(numericPosition) || numericPosition < 1) continue;
      optionDefinitions.push({ name: option.name, position: numericPosition, values: [...option.values] });
    }
    if (optionDefinitions.length === product.options.length && optionDefinitions.length > 0) {
      for (let index = 0; index < optionDefinitions.length; index += 1) {
        addCandidate(result, 'options', source, `${basePath}.options[${index}]`, optionDefinitions[index], { set: optionDefinitions });
      }
    }
  }
  if (Array.isArray(product.variants)) {
    for (let index = 0; index < product.variants.length; index += 1) {
      if (result.variants.length >= LIMITS.variants) {
        warnOnce(result.warnings, 'variant-limit');
        markVariantScalars(result);
        break;
      }
      const variant = product.variants[index];
      if (!isRecord(variant)) continue;
      const path = `${basePath}.variants[${index}]`;
      const price = isText(variant.price) || Number.isFinite(variant.price) ? variant.price : null;
      const currency = isText(variant.currency) ? variant.currency : null;
      const extracted = {
        id: isText(variant.id) || Number.isFinite(variant.id) ? variant.id : null,
        title: isText(variant.title) ? variant.title : null,
        sku: isText(variant.sku) ? variant.sku : null,
        price, priceScale: price === null ? null : 'minor', currency,
        available: typeof variant.available === 'boolean' ? variant.available : null,
        options: {}
      };
      for (const definition of optionDefinitions) {
        const key = `option${definition.position}`;
        if (!isText(variant[key])) continue;
        if (addCandidate(result, 'variantOptions', source, `${path}.${key}`, variant[key], { name: definition.name })) {
          extracted.options[definition.name] = variant[key];
        }
      }
      if (!addCandidate(result, 'variants', source, path, variant)) {
        warnOnce(result.warnings, 'variant-limit');
        markVariantScalars(result);
        break;
      }
      result.variants.push(extracted);
      if (price !== null) addCandidate(result, 'price', source, `${path}.price`, price, { scale: 'minor' });
      if (currency !== null) addCandidate(result, 'currency', source, `${path}.currency`, currency);
    }
  }
  const images = Array.isArray(product.images) ? product.images : [];
  images.forEach((image, index) => addImage(image, pageUrl, source, `${basePath}.images[${index}]`, result));
}

function resolveScalars(result) {
  for (const field of RESOLVED_FIELDS) {
    const candidates = result.evidence[field] ?? [];
    if (result[EVIDENCE_STATE].truncated.has(field)) {
      if (field === 'tags') result.fields.tags = [];
      else if (field === 'options') result.options = [];
      else result.fields[field] = null;
      if (field === 'price') result.fields.priceScale = null;
      continue;
    }
    const identities = new Set(candidates.map(({ value, scale, set }) =>
      JSON.stringify([typeof (set ?? value), set ?? value, scale ?? null])));
    if (identities.size > 1) {
      if (field === 'tags') result.fields.tags = [];
      else if (field === 'options') result.options = [];
      else result.fields[field] = null;
      if (field === 'price') result.fields.priceScale = null;
      warnOnce(result.warnings, 'conflicting-evidence', { field, message: `Conflicting ${field} evidence remains unresolved.` });
    } else if (candidates.length > 0) {
      if (field === 'options') result.options = candidates[0].set;
      else result.fields[field] = candidates[0].value;
      if (field === 'price') result.fields.priceScale = candidates[0].scale;
    }
  }
}

export function extractGenericProduct(html, pageUrl) {
  if (typeof html !== 'string') html = '';
  if (html.length > LIMITS.html || Buffer.byteLength(html, 'utf8') > LIMITS.html) {
    return emptyResult([{ code: 'html-too-large' }]);
  }
  const result = emptyResult();
  Object.defineProperty(result, EVIDENCE_STATE, {
    value: { counts: new Map(), truncated: new Set() }
  });
  const $ = cheerio.load(html);
  const state = { result, warnings: result.warnings, graphNodes: 0, aggregateBytes: 0 };
  const scripts = $('script').filter((_, element) => ['application/ld+json', 'application/json'].includes($(element).attr('type'))).toArray();
  if (scripts.length > LIMITS.scripts) {
    warnOnce(result.warnings, 'script-count-limit');
    markAllScalars(result);
  }

  scripts.slice(0, LIMITS.scripts).forEach((element, scriptIndex) => {
    const type = $(element).attr('type');
    const text = $(element).text();
    const textBytes = Buffer.byteLength(text, 'utf8');
    if (text.length > LIMITS.scriptBytes || textBytes > LIMITS.scriptBytes) {
      warnOnce(result.warnings, 'script-too-large');
      markAllScalars(result);
      return;
    }
    if (state.aggregateBytes + textBytes > LIMITS.aggregateScriptBytes) {
      warnOnce(result.warnings, 'aggregate-script-bytes-limit');
      markAllScalars(result);
      return;
    }
    state.aggregateBytes += textBytes;
    let parsed;
    try { parsed = JSON.parse(text); } catch { return; }
    const source = type === 'application/ld+json' ? 'json-ld' : 'embedded-json';
    if (type === 'application/ld+json') {
      for (const { product, path } of collectProductNodes(parsed, '$', state)) {
        readJsonLdProduct(product, `scripts[${scriptIndex}].${path}`, source, pageUrl, result);
      }
    } else {
      const identified = embeddedProduct(parsed);
      if (identified) readEmbeddedProduct(identified.product, `scripts[${scriptIndex}].${identified.path}`, source, pageUrl, result);
    }
  });
  resolveScalars(result);
  result.images.sort((a, b) => (b.width ?? -1) - (a.width ?? -1));
  return result;
}
