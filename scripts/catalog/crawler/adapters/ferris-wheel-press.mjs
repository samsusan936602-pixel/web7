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

function exclusionsFor(evidence) {
  const exclusions = [];
  for (const field of ['title', 'vendor', 'tags', 'url']) {
    for (const value of values(evidence?.[field])) {
      if (typeof value !== 'string') continue;
      for (const rule of IP_RULES) {
        if (rule.pattern.test(value)) exclusions.push({ field, value, signal: rule.signal });
      }
    }
  }
  return exclusions;
}

export function classifyFerrisProduct(evidence = {}) {
  const sourceType = typeof evidence.productType === 'string' ? evidence.productType : null;
  const exclusions = exclusionsFor(evidence);
  if (exclusions.length) {
    return { status: 'blocked', category: null, sourceType, reason: 'licensed-or-third-party-ip', exclusions };
  }
  const category = TYPE_MAP.get(sourceType) ?? null;
  if (!category) return { status: 'needs-input', category: null, sourceType, reason: 'unmapped-source-type' };
  return { status: 'reviewable', category, sourceType, reason: null };
}

function fact(description, label) {
  if (typeof description !== 'string') return null;
  const match = description.match(new RegExp(`(?:^|;)\\s*${label}:\\s*([^;]+)`, 'i'));
  return match?.[1]?.trim() || null;
}

function optionsFromTitle(title) {
  const match = typeof title === 'string' && title.match(/^(.+?)\s+Nib$/i);
  return match ? { Nib: match[1] } : title ? { Title: title } : {};
}

function unresolved(generic) {
  return generic.warnings.some(({ code }) => code === 'conflicting-evidence' || code.includes('limit') || code.includes('truncated') || code === 'html-too-large');
}

export function parseFerrisWheelPressProduct({ html, pageUrl, retrievedAt }) {
  const genericEvidence = extractGenericProduct(html, pageUrl);
  const productType = fact(genericEvidence.fields.description, 'Source Type');
  const productId = fact(genericEvidence.fields.description, 'Supplier Product ID');
  let decision = classifyFerrisProduct({
    productType, title: genericEvidence.fields.title, url: pageUrl
  });
  if (decision.status !== 'blocked' && (unresolved(genericEvidence) || !genericEvidence.fields.title || !productId)) {
    decision = {
      status: 'needs-input', category: null, sourceType: productType,
      reason: 'unresolved-generic-evidence'
    };
  }
  const variants = genericEvidence.variants.map((variant) => ({
    id: variant.id,
    title: variant.title,
    sku: variant.sku,
    options: optionsFromTitle(variant.title),
    price: variant.price,
    priceScale: variant.priceScale,
    currency: variant.currency,
    available: variant.available
  }));
  return {
    status: decision.status,
    category: decision.category,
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
      images: genericEvidence.images.map((image) => ({ ...image })),
      specifications: []
    },
    evidence: genericEvidence,
    genericEvidence
  };
}
