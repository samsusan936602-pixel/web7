import { extractGenericProduct } from '../extract-generic.mjs';

const TYPE_MAP = new Map([
  ['Fountain Pen', 'Fountain Pens'],
  ['Fountain Pen Ink', 'Inks'],
  ['Rollerball Pen', 'Ballpoint & Rollerball Pens'],
  ['Notebook', 'Paper'],
  ['Inkwell', 'Desk Accessories'],
  ['Leather Pen Case', 'Leather Accessories'],
  ['Fountain Pen Converter', 'Refills & Converters'],
  ['Pen and Ink Gift Set', 'Gift Sets']
]);

const IP_RULES = [
  { signal: 'harry-potter', pattern: /harry[\s_-]+potter/i },
  { signal: 'batman', pattern: /\bbatman\b/i },
  { signal: 'lord-of-the-rings', pattern: /(?:the[\s_-]+)?lord[\s_-]+of[\s_-]+the[\s_-]+rings/i },
  { signal: 'collaboration', pattern: /\bcollab(?:oration)?\b|\bwarner[\s_-]+bros\b|\blicensed\b/i }
];

function values(value) {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

function observationsFor(evidence) {
  const observations = [];
  for (const field of ['title', 'vendor', 'tags', 'url']) {
    for (const value of values(evidence?.[field])) {
      if (typeof value !== 'string') continue;
      let inspected = value;
      if (field === 'url') {
        try { inspected = new URL(value).pathname; } catch { continue; }
      }
      for (const rule of IP_RULES) {
        if (rule.pattern.test(inspected)) observations.push({ field, value: inspected, signal: rule.signal });
      }
    }
  }
  return observations;
}

export function classifyFerrisProduct(evidence = {}) {
  const sourceType = typeof evidence.productType === 'string' ? evidence.productType : null;
  const observations = observationsFor(evidence);
  const category = TYPE_MAP.get(sourceType) ?? null;
  if (!category) {
    return { status: 'needs-input', category: null, sourceType, reason: 'unmapped-source-type', observations };
  }
  return { status: 'reviewable', category, sourceType, reason: null, observations };
}

function unresolved(generic) {
  return generic.warnings.some(({ code }) => code === 'conflicting-evidence' || code === 'invalid-option-matrix'
    || code.includes('limit') || code.includes('truncated') || code === 'html-too-large');
}

function canonicalSupplierProductId(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : null;
}

function unresolvedMediaIdentity(generic) {
  return generic.warnings.some(({ code, field }) =>
    code === 'html-too-large' || code === 'invalid-product-page-url' || code === 'product-page-mismatch' ||
    code.includes('limit') || code.includes('truncated') ||
    (code === 'conflicting-evidence' && ['title', 'supplierProductId', 'url'].includes(field))
  );
}

export function parseFerrisWheelPressProduct({ html, pageUrl, retrievedAt }) {
  const genericEvidence = extractGenericProduct(html, pageUrl);
  const productType = genericEvidence.fields.productType;
  const productId = genericEvidence.fields.supplierProductId;
  const canonicalProductId = canonicalSupplierProductId(productId);
  const canonicalPageUrl = new URL(pageUrl).href;
  const boundImages = genericEvidence.images.filter((image) =>
    image.productUrl === canonicalPageUrl ||
    (canonicalProductId !== null && canonicalSupplierProductId(image.supplierProductId) === canonicalProductId)
  );
  const hasUnresolvedEvidence = unresolved(genericEvidence);
  let decision = classifyFerrisProduct({
    productType,
    title: genericEvidence.fields.title,
    vendor: genericEvidence.fields.vendor,
    tags: genericEvidence.fields.tags,
    url: pageUrl
  });
  if (hasUnresolvedEvidence || !genericEvidence.fields.title || !productId) {
    decision = {
      status: 'needs-input', category: null, sourceType: productType,
      reason: 'unresolved-generic-evidence', observations: decision.observations
    };
  }
  const variants = genericEvidence.variants.map((variant) => ({
    id: variant.id,
    title: variant.title,
    sku: variant.sku,
    options: { ...variant.options },
    price: variant.price,
    priceScale: variant.priceScale,
    currency: variant.currency,
    available: variant.available
  }));
  return {
    status: decision.status,
    category: decision.category,
    mediaEligible: Boolean(typeof genericEvidence.fields.title === 'string' && genericEvidence.fields.title.trim() &&
      canonicalProductId !== null && boundImages.length > 0 && !unresolvedMediaIdentity(genericEvidence)),
    decision,
    supplier: { name: 'Ferris Wheel Press', productId },
    source: { url: pageUrl, retrievedAt },
    product: {
      title: genericEvidence.fields.title,
      description: genericEvidence.fields.description,
      sku: genericEvidence.fields.sku,
      price: genericEvidence.fields.price,
      priceScale: genericEvidence.fields.priceScale,
      currency: genericEvidence.fields.currency,
      variants,
      images: boundImages.map((image) => ({ ...image })),
      specifications: []
    },
    evidence: genericEvidence,
    genericEvidence
  };
}
