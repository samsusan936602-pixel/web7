import * as cheerio from 'cheerio';

const LIMITS = Object.freeze({
  html: 3 * 1024 * 1024, scripts: 64, scriptBytes: 1_000_000, aggregateScriptBytes: 1_500_000,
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
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && !url.hash ? url.href : null;
  } catch { return null; }
}

function canonicalShopifyVariantId(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : null;
}

function selectsKnownShopifyVariant(observed, requested, offerUrl, variantIds) {
  if (offerUrl !== true || requested.search !== '' || observed.origin !== requested.origin ||
      observed.pathname !== requested.pathname) return false;
  const keys = [...observed.searchParams.keys()];
  const variantId = observed.searchParams.get('variant');
  return keys.length === 1 && keys[0] === 'variant' && variantIds.has(variantId) &&
    observed.search === `?variant=${variantId}`;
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

function addImage(value, pageUrl, source, path, result, binding = {}) {
  if (result.images.length >= LIMITS.images) {
    warnOnce(result.warnings, 'image-limit');
    return;
  }
  const rawUrl = typeof value === 'string' ? value : isRecord(value) ? value.url ?? value.src : null;
  const url = safeUrl(rawUrl, pageUrl);
  if (!url) return;
  const numericWidth = isRecord(value) ? Number(value.width) : NaN;
  const width = Number.isFinite(numericWidth) && numericWidth >= 0 ? numericWidth : null;
  if (!addCandidate(result, 'images', source, path, value, binding)) {
    warnOnce(result.warnings, 'image-limit');
    return;
  }
  result.images.push({ url, width, source, path, ...binding });
}

function readJsonLdProduct(product, basePath, source, pageUrl, result) {
  for (const [field, key] of [['title', 'name'], ['description', 'description'], ['sku', 'sku']]) {
    if (isText(product[key])) addCandidate(result, field, source, `${basePath}.${key}`, product[key]);
  }
  const productUrl = safeUrl(product.url, pageUrl);
  if (product.url !== undefined && !productUrl) warnOnce(result.warnings, 'invalid-product-page-url');
  if (productUrl) addCandidate(result, 'url', source, `${basePath}.url`, productUrl, { canonicalProductUrl: true });
  const offers = Array.isArray(product.offers) ? product.offers : product.offers === undefined ? [] : [product.offers];
  if (offers.length > LIMITS.offers) {
    warnOnce(result.warnings, 'offer-limit');
    for (const field of ['price', 'currency', 'url']) markTruncated(result, field);
  }
  const offerUrls = [];
  offers.slice(0, LIMITS.offers).forEach((offer, index) => {
    if (!isRecord(offer)) return;
    const offerPath = `${basePath}.offers[${index}]`;
    if (isText(offer.price) || Number.isFinite(offer.price)) {
      addCandidate(result, 'price', source, `${offerPath}.price`, offer.price, { scale: 'major' });
    }
    if (isText(offer.priceCurrency)) addCandidate(result, 'currency', source, `${offerPath}.priceCurrency`, offer.priceCurrency);
    const url = safeUrl(offer.url, pageUrl);
    if (offer.url !== undefined && !url) warnOnce(result.warnings, 'invalid-product-page-url');
    if (url) {
      offerUrls.push(url);
      addCandidate(result, 'url', source, `${offerPath}.url`, url, { canonicalProductUrl: true, offerUrl: true });
    }
  });
  const imageValues = Array.isArray(product.image) ? product.image : product.image === undefined ? [] : [product.image];
  const requestedUrl = new URL(pageUrl).href;
  const exactOfferProductUrl = offerUrls.length > 0 && offerUrls.every((url) => url === requestedUrl) ? requestedUrl : null;
  const imageBinding = productUrl ? { productUrl } : exactOfferProductUrl ? { productUrl: exactOfferProductUrl } : {};
  imageValues.forEach((image, index) => addImage(image, pageUrl, source, `${basePath}.image[${index}]`, result, imageBinding));
}

function readEmbeddedProduct(product, basePath, source, pageUrl, result) {
  for (const [field, key] of [['title', 'title'], ['description', 'description'], ['sku', 'sku']]) {
    if (isText(product[key])) addCandidate(result, field, source, `${basePath}.${key}`, product[key]);
  }
  const productUrl = safeUrl(product.url, pageUrl);
  if (product.url !== undefined && !productUrl) warnOnce(result.warnings, 'invalid-product-page-url');
  if (productUrl) addCandidate(result, 'url', source, `${basePath}.url`, productUrl, { canonicalProductUrl: true });
  if (isText(product.id) || Number.isFinite(product.id)) addCandidate(result, 'supplierProductId', source, `${basePath}.id`, product.id);
  const productTypeKey = isText(product.product_type) ? 'product_type'
    : isText(product.type) && product.type !== 'product' ? 'type' : null;
  if (productTypeKey) addCandidate(result, 'productType', source, `${basePath}.${productTypeKey}`, product[productTypeKey]);
  if (isText(product.vendor)) addCandidate(result, 'vendor', source, `${basePath}.vendor`, product.vendor);
  if (Array.isArray(product.tags) && product.tags.every(isText)) {
    addCandidate(result, 'tags', source, `${basePath}.tags`, [...product.tags]);
  }
  const optionsPresent = Object.prototype.hasOwnProperty.call(product, 'options');
  const variantsPresent = Object.prototype.hasOwnProperty.call(product, 'variants');
  const rawOptions = Array.isArray(product.options) ? product.options : [];
  const optionDefinitions = [];
  const optionNames = new Set();
  const optionPositions = new Set();
  let matrixValid = !(optionsPresent && !Array.isArray(product.options));
  for (let index = 0; index < rawOptions.length; index += 1) {
    const option = rawOptions[index];
    const position = isRecord(option) ? Number(option.position ?? index + 1) : NaN;
    const normalizedName = isRecord(option) && isText(option.name) ? option.name.trim().toLocaleLowerCase('en-US') : '';
    const valid = isRecord(option) && isText(option.name) && normalizedName.length > 0
      && Number.isInteger(position) && position > 0
      && Array.isArray(option.values) && option.values.length > 0 && option.values.every(isText)
      && !optionNames.has(normalizedName) && !optionPositions.has(position);
    if (!valid) matrixValid = false;
    else {
      optionNames.add(normalizedName);
      optionPositions.add(position);
      optionDefinitions.push({ name: option.name, position, values: [...option.values] });
    }
  }
  if (optionDefinitions.some((definition, index) => definition.position !== index + 1)) matrixValid = false;
  const variantOptionMaps = [];
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (rawOptions.length > 0 && (!variantsPresent || !Array.isArray(product.variants) || variants.length === 0)) matrixValid = false;
  for (let index = 0; index < variants.length; index += 1) {
    const variant = variants[index];
    const map = {};
    if (!isRecord(variant)) {
      matrixValid = false;
      variantOptionMaps.push(map);
      continue;
    }
    const optionEntries = Object.entries(variant).filter(([key]) => /^option\d+$/.test(key));
    if (optionEntries.length > 0 && rawOptions.length === 0) matrixValid = false;
    for (const [key, value] of optionEntries) {
      if (!addCandidate(result, 'variantOptions', source, `${basePath}.variants[${index}].${key}`, value)) matrixValid = false;
    }
    for (const definition of optionDefinitions) {
      const value = variant[`option${definition.position}`];
      if (!isText(value) || !definition.values.includes(value)) matrixValid = false;
      else map[definition.name] = value;
    }
    if (optionEntries.some(([key]) => !optionPositions.has(Number(key.slice(6))))) matrixValid = false;
    variantOptionMaps.push(map);
  }
  if (!matrixValid) warnOnce(result.warnings, 'invalid-option-matrix', { field: 'options' });
  for (let index = 0; index < rawOptions.length; index += 1) {
    if (!addCandidate(result, 'options', source, `${basePath}.options[${index}]`, rawOptions[index],
      matrixValid ? { set: optionDefinitions } : { invalid: true })) matrixValid = false;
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
        options: matrixValid ? variantOptionMaps[index] : {}
      };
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
  const imageBinding = isText(product.id) || Number.isFinite(product.id) ? { supplierProductId: product.id }
    : productUrl ? { productUrl } : {};
  images.forEach((image, index) => addImage(image, pageUrl, source, `${basePath}.images[${index}]`, result, imageBinding));
}

function resolveScalars(result) {
  for (const field of RESOLVED_FIELDS) {
    const candidates = result.evidence[field] ?? [];
    if (result[EVIDENCE_STATE].truncated.has(field)) {
      if (field === 'tags') result.fields.tags = [];
      else if (field === 'options') {
        result.options = [];
        for (const variant of result.variants) variant.options = {};
      }
      else result.fields[field] = null;
      if (field === 'price') result.fields.priceScale = null;
      continue;
    }
    const identities = new Set(candidates.map(({ value, scale, set }) =>
      JSON.stringify([typeof (set ?? value), set ?? value, scale ?? null])));
    if (field === 'options' && candidates.some(({ invalid }) => invalid)) {
      result.options = [];
      for (const variant of result.variants) variant.options = {};
    } else if (identities.size > 1) {
      if (field === 'tags') result.fields.tags = [];
      else if (field === 'options') {
        result.options = [];
        for (const variant of result.variants) variant.options = {};
      }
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
  const requested = new URL(pageUrl);
  const variantIds = new Set(result.variants.map(({ id }) => canonicalShopifyVariantId(id)).filter(Boolean));
  for (const evidence of result.evidence.url ?? []) {
    const observed = new URL(evidence.value);
    if (selectsKnownShopifyVariant(observed, requested, evidence.offerUrl, variantIds)) {
      evidence.declaredUrl = evidence.value;
      evidence.value = requested.href;
    }
  }
  resolveScalars(result);
  if (result.warnings.some(({ code }) => code === 'invalid-product-page-url')) {
    return emptyResult([{ code: 'invalid-product-page-url' }]);
  }
  const canonicalUrls = (result.evidence.url ?? []).filter(({ canonicalProductUrl }) => canonicalProductUrl);
  for (const { value, declaredUrl, offerUrl } of canonicalUrls) {
    const canonicalUrl = declaredUrl ?? value;
    const observed = new URL(canonicalUrl);
    if (observed.href !== requested.href && !selectsKnownShopifyVariant(observed, requested, offerUrl, variantIds)) {
      return emptyResult([{ code: 'product-page-mismatch' }]);
    }
  }
  result.images.sort((a, b) => (b.width ?? -1) - (a.width ?? -1));
  return result;
}
