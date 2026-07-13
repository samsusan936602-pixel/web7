import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateRightsNote } from "./image-rights-policy.mjs";

const CATEGORIES = ["Fountain Pens", "Inks", "Ballpoint & Rollerball Pens", "Paper", "Desk Accessories", "Leather Accessories", "Refills & Converters", "Gift Sets"];
const CURRENCIES = new Set(["USD", "CAD", "EUR", "GBP", "AUD", "JPY"]);
const RIGHTS = ["unverified", "supplier-authorized", "manufacturer-authorized", "licensed-library", "merchant-owned"];
const SKU_PATTERN = /^SP-(LW|JR|PL|DW|GS)-[A-Z0-9-]+$/;

export function validateCatalog(catalog, { allowEmpty = false } = {}) {
  const errors = [];
  const handles = new Set();
  const skus = new Set();
  const ids = new Set();

  if (!Array.isArray(catalog)) return ["catalog must be an array"];
  if (!catalog.length && !allowEmpty) errors.push("catalog must not be empty");

  for (const [productIndex, product] of catalog.entries()) {
    const at = `product[${productIndex}]`;
    requireText(product.id, `${at}.id`, errors);
    if (ids.has(product.id)) errors.push(`${at}.id duplicate product ID: ${product.id}`);
    ids.add(product.id);
    requireText(product.handle, `${at}.handle`, errors);
    if (handles.has(product.handle)) errors.push(`${at}.handle duplicate handle: ${product.handle}`);
    handles.add(product.handle);
    if (!CATEGORIES.includes(product.category)) errors.push(`${at}.category unsupported category: ${product.category}`);
    for (const field of ["title", "vendor", "supplierProductId", "sourceProductUrl", "sourceRetrievedAt", "sourceEvidencePath", "safetyEvidencePath", "rightsNote", "description"]) {
      requireText(product[field], `${at}.${field}`, errors);
    }
    if (!isHttpUrl(product.sourceProductUrl)) errors.push(`${at}.sourceProductUrl must be an HTTP(S) URL`);
    for (const field of ["sourceEvidencePath", "safetyEvidencePath"]) {
      if (typeof product[field] === "string" && product[field].trim() && !fs.existsSync(path.resolve(product[field]))) {
        errors.push(`${at}.${field} must resolve to an auditable evidence file`);
      }
    }
    validateEvidence(product, at, errors);
    requireArray(product.materials, `${at}.materials`, errors);
    requireArray(product.specifications, `${at}.specifications`, errors);
    for (const [index, specification] of (product.specifications ?? []).entries()) {
      requireText(specification?.label, `${at}.specifications[${index}].label`, errors);
      requireText(specification?.value, `${at}.specifications[${index}].value`, errors);
    }
    if (!Array.isArray(product.sourceWarnings)) errors.push(`${at}.sourceWarnings must be an array`);
    if (!Array.isArray(product.safetyNotes)) errors.push(`${at}.safetyNotes must be an array`);
    if (Array.isArray(product.sourceWarnings) && product.sourceWarnings.length && !(product.safetyNotes?.length)) {
      errors.push(`${at}.safetyNotes required because source warnings are declared`);
    }

    requireArray(product.images, `${at}.images`, errors);
    errors.push(...validateRightsNote(product, at));
    const imageIds = new Set();
    for (const [imageIndex, image] of (product.images ?? []).entries()) {
      const imageAt = `${at}.images[${imageIndex}]`;
      for (const field of ["id", "src", "localPath", "alt", "mimeType", "sha256", "sourceUrl"]) {
        requireText(image?.[field], `${imageAt}.${field}`, errors);
      }
      if (imageIds.has(image?.id)) errors.push(`${imageAt}.id duplicate image ID: ${image?.id}`);
      imageIds.add(image?.id);
      if (!RIGHTS.includes(image?.rightsBasis)) errors.push(`${imageAt}.rightsBasis unsupported rightsBasis: ${image?.rightsBasis}`);
      if (!isHttpUrl(image?.sourceUrl)) errors.push(`${imageAt}.sourceUrl must be an HTTP(S) URL`);
      if (!Number.isInteger(image?.width) || image.width <= 0 || !Number.isInteger(image?.height) || image.height <= 0) {
        errors.push(`${imageAt} width and height must be positive integers`);
      }
    }

    requireArray(product.variants, `${at}.variants`, errors);
    for (const [variantIndex, variant] of (product.variants ?? []).entries()) {
      const variantAt = `${at}.variants[${variantIndex}]`;
      for (const field of ["id", "sku", "supplierSku", "title"]) requireText(variant?.[field], `${variantAt}.${field}`, errors);
      if (variant?.sku && (!SKU_PATTERN.test(variant.sku) || variant.sku.length > 48)) errors.push(`${variantAt}.sku invalid SKU format or length`);
      if (variant?.sku && skus.has(variant.sku)) errors.push(`${variantAt}.sku duplicate SKU: ${variant.sku}`);
      if (variant?.sku) skus.add(variant.sku);
      if (!variant?.options || typeof variant.options !== "object" || Array.isArray(variant.options) || !Object.keys(variant.options).length) {
        errors.push(`${variantAt}.options must contain at least one option`);
      } else {
        for (const [name, value] of Object.entries(variant.options)) {
          if (!name.trim() || typeof value !== "string" || !value.trim()) errors.push(`${variantAt}.option ${name || "<empty>"} has an empty value`);
        }
      }
      if (typeof variant?.price !== "number" || !Number.isFinite(variant.price) || variant.price < 0) errors.push(`${variantAt}.price must be a finite non-negative number`);
      if (typeof variant?.currency !== "string" || !CURRENCIES.has(variant.currency)) errors.push(`${variantAt}.currency must be a supported uppercase ISO 4217 code`);
      if (variant?.compareAtPrice !== undefined && (typeof variant.compareAtPrice !== "number" || !Number.isFinite(variant.compareAtPrice) || variant.compareAtPrice < variant.price)) {
        errors.push(`${variantAt}.compareAtPrice, when present, must be finite and at least price`);
      }
      if (typeof variant?.available !== "boolean") errors.push(`${variantAt}.available must be boolean`);
      if (!variant?.imageId || !imageIds.has(variant.imageId)) errors.push(`${variantAt}.imageId must map to a product image`);
    }
  }
  return errors;
}

function requireText(value, field, errors) {
  if (typeof value !== "string" || !value.trim()) errors.push(`${field} is required`);
}

function requireArray(value, field, errors) {
  if (!Array.isArray(value) || value.length === 0) errors.push(`${field} must be a non-empty array`);
}

function isHttpUrl(value) {
  if (typeof value !== "string" || !value) return false;
  try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
}

function readJson(filePath) {
  try { return JSON.parse(fs.readFileSync(path.resolve(filePath), "utf8")); }
  catch { return undefined; }
}

function validateEvidence(product, at, errors) {
  if (!product.sourceEvidencePath || !product.safetyEvidencePath) return;
  const source = readJson(product.sourceEvidencePath);
  const response = source?.responses?.find((entry) =>
    entry.handle === product.handle &&
    String(entry.fields?.id) === String(product.supplierProductId) &&
    entry.factPage === product.sourceProductUrl
  );
  if (!response) errors.push(`${at}.source evidence does not match handle, supplierProductId, and sourceProductUrl`);

  const safety = readJson(product.safetyEvidencePath);
  const audit = safety?.products?.find((entry) =>
    entry.handle === product.handle &&
    String(entry.supplierProductId) === String(product.supplierProductId) &&
    entry.sourceProductUrl === product.sourceProductUrl &&
    entry.sourceEvidencePath === product.sourceEvidencePath
  );
  if (!audit || !["no-warnings-observed", "warnings-observed"].includes(audit.decision) || !Array.isArray(audit.warnings)) {
    errors.push(`${at}.safety evidence does not semantically match the product and source evidence`);
    return;
  }
  if (audit.decision === "no-warnings-observed" && audit.warnings.length) {
    errors.push(`${at}.safety evidence decision conflicts with recorded warnings`);
  }
  if (audit.decision === "warnings-observed" && !audit.warnings.length) {
    errors.push(`${at}.safety evidence must record observed warning text`);
  }
  if (JSON.stringify(product.sourceWarnings) !== JSON.stringify(audit.warnings)) {
    errors.push(`${at}.sourceWarnings must exactly match audited safety evidence warnings`);
  }
  if (audit.warnings.length && !(product.safetyNotes?.length)) {
    errors.push(`${at}.safetyNotes required because audited safety evidence contains warnings`);
  }
}

function summarize(catalog) {
  const variants = catalog.reduce((sum, product) => sum + (product.variants?.length ?? 0), 0);
  const images = catalog.reduce((sum, product) => sum + (product.images?.length ?? 0), 0);
  const totals = Object.fromEntries(CATEGORIES.map((category) => [category, 0]));
  for (const product of catalog) if (categoryOwn(totals, product.category)) totals[product.category] += 1;
  return `products=${catalog.length} variants=${variants} images=${images} categories=${JSON.stringify(totals)}`;
}

function categoryOwn(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
  const allowEmpty = process.argv.includes("--allow-empty");
  const input = process.argv.slice(2).find((argument) => argument !== "--allow-empty");
  const catalogPath = path.resolve(input ?? "data/catalog/normalized/products.json");
  let catalog;
  try { catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8")); }
  catch (error) { console.error(`FAIL unable to read catalog: ${error.message}`); process.exitCode = 1; }
  if (catalog) {
    const errors = validateCatalog(catalog, { allowEmpty });
    if (errors.length) {
      for (const error of errors) console.error(`ERROR ${error}`);
      console.error(`FAIL ${summarize(catalog)} validation-errors=${errors.length}`);
      process.exitCode = 1;
    } else console.log(`PASS ${summarize(catalog)} validation-errors=0`);
  }
}
