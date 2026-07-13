import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildSemanticProductEvidence,
  validateSemanticReview,
} from "./validate-semantic-review.mjs";

export const CONCEPT_CATEGORIES = [
  "Fountain Pens",
  "Inks",
  "Ballpoint & Rollerball Pens",
  "Paper",
  "Desk Accessories",
  "Leather Accessories",
  "Refills & Converters",
  "Gift Sets",
];

const HANDLE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LOCAL_SKU = /^SP-LOCAL-[A-Z0-9]+(?:-[A-Z0-9]+)*$/;
const HASH = /^[a-f0-9]{64}$/;
const MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function httpUrl(value) {
  if (!text(value)) return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function validateImage(image, index, errors, imageIds, hashes) {
  const at = "images[" + index + "]";
  if (!image || typeof image !== "object" || Array.isArray(image)) {
    errors.push(at + " must be an object");
    return;
  }
  for (const field of ["id", "productHandle", "sourceUrl", "sourcePageUrl", "licenseId", "licenseUrl", "localPath", "src", "alt"]) {
    if (!text(image[field])) errors.push(at + "." + field + " is required");
  }
  for (const field of ["sourceUrl", "sourcePageUrl", "licenseUrl"]) {
    if (!httpUrl(image[field])) errors.push(at + "." + field + " must be an HTTP(S) URL");
  }
  if (imageIds.has(image.id)) errors.push(at + ".id duplicate image id: " + image.id);
  imageIds.add(image.id);
  if (!HASH.test(image.sha256 ?? "")) errors.push(at + ".sha256 must be a lowercase SHA-256");
  else if (hashes.has(image.sha256)) errors.push(at + ".sha256 duplicate image hash: " + image.sha256);
  hashes.add(image.sha256);
  if (!Number.isInteger(image.width) || image.width <= 0) errors.push(at + ".width must be a positive integer");
  if (!Number.isInteger(image.height) || image.height <= 0) errors.push(at + ".height must be a positive integer");
  if (!MIMES.has(image.mimeType)) errors.push(at + ".mimeType is unsupported");
  if (image.visualReview !== "passed") errors.push(at + ".visualReview must be passed");
}

function validateVariants(product, at, errors, variantIds, skus) {
  if (!Array.isArray(product.variants) || product.variants.length === 0) {
    errors.push(at + ".variants must contain at least one variant");
    return;
  }

  for (const [index, variant] of product.variants.entries()) {
    const variantAt = at + ".variants[" + index + "]";
    if (!text(variant.id)) errors.push(variantAt + ".id is required");
    else if (variantIds.has(variant.id)) errors.push(variantAt + ".id duplicate variant id: " + variant.id);
    variantIds.add(variant.id);
    if (!LOCAL_SKU.test(variant.sku ?? "")) errors.push(variantAt + ".sku must start with SP-LOCAL-");
    else if (skus.has(variant.sku)) errors.push(variantAt + ".sku duplicate local SKU: " + variant.sku);
    skus.add(variant.sku);
    if (!text(variant.title)) errors.push(variantAt + ".title is required");
    if (!variant.options || typeof variant.options !== "object" || Array.isArray(variant.options)) {
      errors.push(variantAt + ".options must be an object");
    } else if (Object.entries(variant.options).some(([name, value]) => !text(name) || !text(value))) {
      errors.push(variantAt + ".options must contain non-empty names and values");
    }
    if (!Number.isFinite(variant.price) || variant.price <= 0) errors.push(variantAt + ".price must be a positive number");
    if (variant.currency !== "USD") errors.push(variantAt + ".currency must be USD");
    if (typeof variant.available !== "boolean") errors.push(variantAt + ".available must be boolean");
  }

  if (product.variants.length > 1) {
    const names = new Set(product.variants.flatMap((variant) => Object.keys(variant.options ?? {})));
    const meaningful = [...names].some((name) =>
      new Set(product.variants.map((variant) => variant.options?.[name])).size > 1
    );
    if (!meaningful) errors.push(at + ".variants must define at least one meaningful option");
  }
}

export function validateConceptCatalog(catalog, imageManifest, options = {}) {
  let minimumPerCategory = options.minimumPerCategory ?? 20;
  const errors = [];
  const products = Array.isArray(catalog) ? catalog : [];
  const images = Array.isArray(imageManifest) ? imageManifest : [];
  if (!Array.isArray(catalog)) errors.push("catalog must be an array");
  if (!Array.isArray(imageManifest)) errors.push("image manifest must be an array");
  if (!Number.isInteger(minimumPerCategory) || minimumPerCategory < 0) {
    errors.push("minimumPerCategory must be a non-negative integer");
    minimumPerCategory = 20;
  }

  const summary = {
    total: products.length,
    categories: Object.fromEntries(CONCEPT_CATEGORIES.map((category) => [category, 0])),
  };
  const imageIds = new Set();
  const hashes = new Set();
  const imagesById = new Map();
  images.forEach((image, index) => {
    validateImage(image, index, errors, imageIds, hashes);
    if (image && text(image.id) && !imagesById.has(image.id)) imagesById.set(image.id, image);
  });

  const semanticReview = options.semanticReview;
  let approvedReviewKeys;
  if (semanticReview !== undefined) {
    const semanticResult = validateSemanticReview(semanticReview, products, images);
    errors.push(...semanticResult.errors.map((error) => "semanticReview: " + error));
    approvedReviewKeys = new Set(
      (Array.isArray(semanticReview) ? semanticReview : [])
        .filter((review) => review?.decision === "approved" && review.exactProductMatch === true)
        .map((review) => review.productHandle + "\u0000" + review.imageId),
    );
  }

  const ids = new Set();
  const handles = new Set();
  const variantIds = new Set();
  const skus = new Set();

  for (const [index, product] of products.entries()) {
    const at = "products[" + index + "]";
    if (!product || typeof product !== "object" || Array.isArray(product)) {
      errors.push(at + " must be an object");
      continue;
    }
    if (product.catalogStatus !== "local-concept") errors.push(at + ".catalogStatus must be local-concept");
    for (const field of ["id", "handle", "title", "sourceProductUrl", "sourceRetrievedAt", "rightsNote", "description"]) {
      if (!text(product[field])) errors.push(at + "." + field + " is required");
    }
    if (!httpUrl(product.sourceProductUrl)) errors.push(at + ".sourceProductUrl must be an HTTP(S) URL");
    if (!HANDLE.test(product.handle ?? "")) errors.push(at + ".handle must be lowercase kebab-case");
    if (ids.has(product.id)) errors.push(at + ".id duplicate product id: " + product.id);
    ids.add(product.id);
    if (handles.has(product.handle)) errors.push(at + ".handle duplicate product handle: " + product.handle);
    handles.add(product.handle);
    if (!CONCEPT_CATEGORIES.includes(product.category)) errors.push(at + ".category unsupported category: " + product.category);
    else summary.categories[product.category] += 1;
    if (product.vendor !== "SLOW PAPER") errors.push(at + ".vendor must be SLOW PAPER");
    for (const field of ["materials", "safetyNotes", "specifications", "tags", "images"]) {
      if (!Array.isArray(product[field])) errors.push(at + "." + field + " must be an array");
    }
    if (Array.isArray(product.images) && product.images.length === 0) errors.push(at + ".images must contain at least one image id");
    for (const imageId of Array.isArray(product.images) ? product.images : []) {
      if (!text(imageId)) errors.push(at + ".images contains an invalid image id");
      const image = imagesById.get(imageId);
      if (!image) errors.push(at + ".images references missing image: " + imageId);
      else if (image.productHandle !== product.handle) errors.push(at + ".images " + imageId + " belongs to another product");
      if (approvedReviewKeys && !approvedReviewKeys.has(product.handle + "\u0000" + imageId)) {
        errors.push(at + ".images " + imageId + " requires an approved exact-product semantic review");
      }
    }
    validateVariants(product, at, errors, variantIds, skus);
  }

  for (const category of CONCEPT_CATEGORIES) {
    const count = summary.categories[category];
    if (count < minimumPerCategory) {
      errors.push(category + " requires at least " + minimumPerCategory + " products; received " + count);
    }
  }

  return { errors, summary };
}

async function main() {
  const input = process.argv[2];
  if (!input) throw new Error("concept catalog path is required");
  const root = process.cwd();
  let products = JSON.parse(await readFile(path.resolve(root, input), "utf8"));
  const images = JSON.parse(await readFile(path.join(root, "data/catalog/concepts/image-manifest.json"), "utf8"));
  const semanticReview = JSON.parse(await readFile(path.join(root, "data/catalog/concepts/semantic-review.json"), "utf8"));
  let authoringSemanticErrors = [];
  if (Array.isArray(products) && products.some((product) => product?.catalogStatus !== "local-concept")) {
    const authoringEvidence = buildSemanticProductEvidence(products, images);
    authoringSemanticErrors = validateSemanticReview(semanticReview, authoringEvidence, images).errors;
    const { buildConceptProducts } = await import("./generate.mjs");
    products = buildConceptProducts(products, images, semanticReview);
  }
  const validationProducts = Array.isArray(products) ? products.map((product) => ({
    ...product,
    images: Array.isArray(product?.images)
      ? product.images.map((image) => typeof image === "string" ? image : image?.id)
      : product?.images,
  })) : products;
  const productHandles = new Set(
    (Array.isArray(validationProducts) ? validationProducts : []).map((product) => product?.handle),
  );
  const catalogSemanticReview = semanticReview.filter((review) => productHandles.has(review?.productHandle));
  const result = validateConceptCatalog(validationProducts, images, {
    minimumPerCategory: 0,
    semanticReview: catalogSemanticReview,
  });
  result.errors.unshift(...authoringSemanticErrors.map((error) => "semanticReview: " + error));
  const counts = JSON.stringify(result.summary.categories);
  if (result.errors.length) {
    console.error("FAIL products=" + result.summary.total + " categories=" + counts);
    for (const error of result.errors) console.error("- " + error);
    process.exitCode = 1;
  } else {
    console.log("PASS products=" + result.summary.total + " categories=" + counts);
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
