import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

function variantsDifferVisually(product) {
  const imageIds = new Set(
    (Array.isArray(product?.variants) ? product.variants : [])
      .map((variant) => variant?.imageId)
      .filter(text),
  );
  return imageIds.size > 1;
}

export function buildSemanticProductEvidence(rawProducts, imageManifest) {
  if (!Array.isArray(rawProducts)) throw new TypeError("rawProducts must be an array");
  if (!Array.isArray(imageManifest)) throw new TypeError("imageManifest must be an array");
  const imagesById = new Map(imageManifest.map((image) => [image?.id, image]));
  return rawProducts.map((product) => ({
    ...product,
    sourceProductUrl: imagesById.get(product?.imageIds?.[0])?.sourcePageUrl ?? "",
    variants: (Array.isArray(product?.imageIds) ? product.imageIds : []).map((imageId) => ({ imageId })),
  }));
}

export function validateSemanticReview(reviews, products, imageManifest) {
  const errors = [];
  const records = Array.isArray(reviews) ? reviews : [];
  const productRecords = Array.isArray(products) ? products : [];
  const images = Array.isArray(imageManifest) ? imageManifest : [];
  if (!Array.isArray(reviews)) errors.push("semantic review must be an array");
  if (!Array.isArray(products)) errors.push("products must be an array");
  if (!Array.isArray(imageManifest)) errors.push("image manifest must be an array");

  const productsByHandle = new Map(productRecords.map((product) => [product?.handle, product]));
  const imagesById = new Map(images.map((image) => [image?.id, image]));
  const reviewKeys = new Set();
  const summary = { total: records.length, approved: 0, rejected: 0 };

  for (const [index, review] of records.entries()) {
    const at = "reviews[" + index + "]";
    if (!review || typeof review !== "object" || Array.isArray(review)) {
      errors.push(at + " must be an object");
      continue;
    }

    for (const field of ["productHandle", "imageId", "reviewer", "reviewedAt", "observedSubject"]) {
      if (!text(review[field])) errors.push(at + "." + field + " is required");
    }
    for (const field of ["sourceProductUrl", "sourceImageUrl"]) {
      if (!httpUrl(review[field])) errors.push(at + "." + field + " must be an HTTP(S) URL");
    }
    for (const field of ["exactProductMatch", "exactVariantMatch"]) {
      if (typeof review[field] !== "boolean") errors.push(at + "." + field + " must be boolean");
    }
    if (!Array.isArray(review.rejectionReasons)) {
      errors.push(at + ".rejectionReasons must be an array");
    } else if (review.rejectionReasons.some((reason) => !text(reason))) {
      errors.push(at + ".rejectionReasons must contain non-empty reason codes");
    }

    if (review.decision === "approved") summary.approved += 1;
    else if (review.decision === "rejected") summary.rejected += 1;
    else errors.push(at + ".decision must be approved or rejected");

    const key = review.productHandle + "\u0000" + review.imageId;
    if (reviewKeys.has(key)) errors.push(at + " duplicates review for product and image");
    reviewKeys.add(key);

    const product = productsByHandle.get(review.productHandle);
    const image = imagesById.get(review.imageId);
    if (!product) errors.push(at + ".productHandle references missing product: " + review.productHandle);
    if (!image) errors.push(at + ".imageId references missing image: " + review.imageId);
    else if (image.productHandle !== review.productHandle) {
      errors.push(at + ".imageId belongs to another product");
    }
    if (product && review.sourceProductUrl !== product.sourceProductUrl) {
      errors.push(at + ".sourceProductUrl must equal the product record source");
    }
    if (image && review.sourceImageUrl !== image.sourceUrl) {
      errors.push(at + ".sourceImageUrl must equal the image manifest source");
    }

    if (review.decision === "approved") {
      if (review.exactProductMatch !== true) {
        errors.push(at + ".exactProductMatch must be true for an approval");
      }
      if (variantsDifferVisually(product) && review.exactVariantMatch !== true) {
        errors.push(at + ".exactVariantMatch must be true when variants differ visually");
      }
      if (Array.isArray(review.rejectionReasons) && review.rejectionReasons.length > 0) {
        errors.push(at + ".rejectionReasons must be empty for an approval");
      }
    } else if (review.decision === "rejected" && Array.isArray(review.rejectionReasons) && review.rejectionReasons.length === 0) {
      errors.push(at + ".rejectionReasons must identify why the review was rejected");
    }
  }

  return { errors, summary };
}

async function main() {
  const root = process.cwd();
  const reviewPath = process.argv[2] ?? "data/catalog/concepts/semantic-review.json";
  const [reviews, rawProducts, images] = await Promise.all([
    readFile(path.resolve(root, reviewPath), "utf8").then(JSON.parse),
    readFile(path.join(root, "data/catalog/concepts/products.json"), "utf8").then(JSON.parse),
    readFile(path.join(root, "data/catalog/concepts/image-manifest.json"), "utf8").then(JSON.parse),
  ]);
  const products = buildSemanticProductEvidence(rawProducts, images);
  const result = validateSemanticReview(reviews, products, images);
  if (result.errors.length > 0) {
    console.error("FAIL reviews=" + result.summary.total + " approved=" + result.summary.approved + " rejected=" + result.summary.rejected);
    for (const error of result.errors) console.error("- " + error);
    process.exitCode = 1;
  } else {
    console.log("PASS reviews=" + result.summary.total + " approved=" + result.summary.approved + " rejected=" + result.summary.rejected);
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
