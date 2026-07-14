import { extractGenericProduct } from '../extract-generic.mjs';

const TYPE_MAP = new Map([
  ['Fountain Pen', 'Fountain Pens'], ['Rollerball Pen', 'Ballpoint & Rollerball Pens'],
  ['Ballpoint Pen', 'Ballpoint & Rollerball Pens'], ['Fountain Pen Ink', 'Inks'], ['Ink', 'Inks'],
  ['Notebook', 'Paper'], ['Paper Goods', 'Paper'], ['Inkwell', 'Desk Accessories'],
  ['Leather Pen Case', 'Leather Accessories'], ['Leather Product', 'Leather Accessories'],
  ['Fountain Pen Converter', 'Refills & Converters'], ['Refill', 'Refills & Converters'],
  ['Pen and Ink Gift Set', 'Gift Sets'], ['Gift Set', 'Gift Sets'], ['Pen & Ink Set', 'Gift Sets']
]);

function canonicalSupplierProductId(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : null;
}

function unresolved(generic) {
  return generic.warnings.some(({ code }) => code === 'conflicting-evidence' || code === 'invalid-option-matrix'
    || code.includes('limit') || code.includes('truncated') || code === 'html-too-large');
}

function unresolvedMediaIdentity(generic) {
  return generic.warnings.some(({ code, field }) =>
    code === 'html-too-large' || code === 'invalid-product-page-url' || code === 'product-page-mismatch' ||
    code.includes('limit') || code.includes('truncated') ||
    (code === 'conflicting-evidence' && ['title', 'supplierProductId', 'url', 'vendor'].includes(field))
  );
}

export function parseShopifyRetailProduct({ html, pageUrl, retrievedAt }) {
  const genericEvidence = extractGenericProduct(html, pageUrl);
  const productType = genericEvidence.fields.productType;
  const productId = genericEvidence.fields.supplierProductId;
  const canonicalProductId = canonicalSupplierProductId(productId);
  const supplierName = typeof genericEvidence.fields.vendor === 'string' && genericEvidence.fields.vendor.trim()
    ? genericEvidence.fields.vendor : null;
  const variantsMalformed = genericEvidence.variants.length === 0 || genericEvidence.variants.some((variant) =>
    canonicalSupplierProductId(variant.id) === null || typeof variant.title !== 'string' || !variant.title.trim());
  const canonicalPageUrl = new URL(pageUrl).href;
  const boundImages = genericEvidence.images.filter((image) => image.productUrl === canonicalPageUrl ||
    (canonicalProductId !== null && canonicalSupplierProductId(image.supplierProductId) === canonicalProductId));
  const category = TYPE_MAP.get(productType) ?? null;
  let decision = category
    ? { status: 'reviewable', category, sourceType: productType, reason: null, observations: [] }
    : { status: 'needs-input', category: null, sourceType: productType, reason: 'unmapped-source-type', observations: [] };
  if (unresolved(genericEvidence) || variantsMalformed || !genericEvidence.fields.title || canonicalProductId === null || supplierName === null) {
    decision = { status: 'needs-input', category: null, sourceType: productType,
      reason: 'unresolved-generic-evidence', observations: [] };
  }
  const variants = genericEvidence.variants.map((variant) => ({
    id: variant.id, title: variant.title, sku: variant.sku, options: { ...variant.options },
    price: variant.price, priceScale: variant.priceScale, currency: variant.currency, available: variant.available
  }));
  return {
    status: decision.status,
    category: decision.category,
    mediaEligible: Boolean(genericEvidence.fields.title && canonicalProductId !== null && supplierName !== null &&
      !variantsMalformed && boundImages.length > 0 && !unresolvedMediaIdentity(genericEvidence)),
    decision,
    supplier: { name: supplierName, productId },
    source: { url: pageUrl, retrievedAt },
    product: {
      title: genericEvidence.fields.title, description: genericEvidence.fields.description,
      sku: genericEvidence.fields.sku, price: genericEvidence.fields.price,
      priceScale: genericEvidence.fields.priceScale, currency: genericEvidence.fields.currency,
      variants, images: boundImages.map((image) => ({ ...image })), specifications: []
    },
    evidence: genericEvidence,
    genericEvidence
  };
}
