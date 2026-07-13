import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CONCEPT_CATEGORIES,
  validateConceptCatalog,
} from "./validate-concepts.mjs";

const CATEGORY_CODES = new Map([
  ["Fountain Pens", "FP"],
  ["Inks", "INK"],
  ["Ballpoint & Rollerball Pens", "BRP"],
  ["Paper", "PAP"],
  ["Desk Accessories", "DSK"],
  ["Leather Accessories", "LTH"],
  ["Refills & Converters", "RFC"],
  ["Gift Sets", "GFT"],
]);

function token(handle) {
  return createHash("sha256").update(handle).digest("hex").slice(0, 8);
}

function variantCombinations(options) {
  if (!options || typeof options !== "object" || Array.isArray(options)) {
    throw new TypeError("options must be an object");
  }
  const names = Object.keys(options).sort();
  if (names.length === 0) return [{}];
  let combinations = [{}];
  for (const name of names) {
    const rawValues = options[name];
    if (!Array.isArray(rawValues) || rawValues.length < 1) {
      throw new TypeError(name + " must contain at least one option value");
    }
    const values = [...new Set(rawValues)].sort();
    if (values.length !== rawValues.length) throw new TypeError(name + " contains a duplicate option value");
    if (values.some((value) => typeof value !== "string" || !value.trim())) {
      throw new TypeError(name + " contains an invalid option value");
    }
    combinations = combinations.flatMap((combination) =>
      values.map((value) => ({ ...combination, [name]: value }))
    );
  }
  return combinations;
}

function buildVariants(raw, productId, code, identity) {
  const combinations = variantCombinations(raw.options ?? {});
  const baseSku = "SP-LOCAL-" + code + "-" + identity.toUpperCase();
  return combinations.map((options, index) => {
    const suffix = combinations.length === 1 ? "" : "-" + String(index + 1).padStart(2, "0");
    const values = Object.values(options);
    return {
      id: productId + (suffix ? suffix.toLowerCase() : "-default"),
      sku: baseSku + suffix,
      title: values.length ? values.join(" / ") : "Default",
      options,
      price: raw.price,
      currency: "USD",
      available: true,
    };
  });
}

function storefrontImage(record) {
  return {
    id: record.id,
    src: record.src,
    localPath: record.localPath,
    alt: record.alt,
    width: record.width,
    height: record.height,
    mimeType: record.mimeType,
    sha256: record.sha256,
    sourceUrl: record.sourceUrl,
    rightsBasis: "licensed-library",
    sourcePageUrl: record.sourcePageUrl,
    licenseId: record.licenseId,
    licenseUrl: record.licenseUrl,
    creator: record.creator,
    retrievedAt: record.retrievedAt,
  };
}

function isCommerceEligibleSourceRecord(record) {
  return record != null
    && !Object.hasOwn(record, "sourceKind")
    && !Object.hasOwn(record, "nonCommerce");
}

function hasOnlyCommerceEligibleImages(raw, imagesById) {
  if (!Array.isArray(raw?.imageIds)) return true;
  return raw.imageIds.every((imageId) => {
    const image = imagesById.get(imageId);
    return image === undefined || isCommerceEligibleSourceRecord(image);
  });
}

export function buildConceptProducts(rawProducts, imageManifest, semanticReviews) {
  if (!Array.isArray(rawProducts)) throw new TypeError("rawProducts must be an array");
  if (!Array.isArray(imageManifest)) throw new TypeError("imageManifest must be an array");
  if (!Array.isArray(semanticReviews)) throw new TypeError("semanticReviews must be an array");
  const approvedHandles = new Set(
    semanticReviews
      .filter((review) => review?.decision === "approved")
      .map((review) => review.productHandle),
  );
  const imagesById = new Map(imageManifest.map((record) => [record.id, record]));
  const draft = rawProducts
    .filter((raw) => isCommerceEligibleSourceRecord(raw))
    .filter((raw) => hasOnlyCommerceEligibleImages(raw, imagesById))
    .filter((raw) => approvedHandles.has(raw.handle))
    .map((raw) => {
      const code = CATEGORY_CODES.get(raw.category) ?? "UNK";
      const identity = token(String(raw.handle ?? ""));
      const id = "sp-local-" + code.toLowerCase() + "-" + identity;
      const firstImage = imagesById.get(raw.imageIds?.[0]);
      return {
        catalogStatus: "local-concept",
        id,
        handle: raw.handle,
        title: raw.title,
        category: raw.category,
        vendor: "SLOW PAPER",
        sourceProductUrl: firstImage?.sourcePageUrl ?? "",
        sourceRetrievedAt: firstImage?.retrievedAt ?? "",
        rightsNote: "Commercial-reuse image licence recorded; local concept preview only.",
        description: raw.description,
        materials: structuredClone(raw.materials ?? []),
        safetyNotes: structuredClone(raw.safetyNotes ?? []),
        specifications: structuredClone(raw.specifications ?? []),
        tags: structuredClone(raw.tags ?? []),
        images: structuredClone(raw.imageIds ?? []),
        variants: buildVariants(raw, id, code, identity),
      };
    });

  const validation = validateConceptCatalog(draft, imageManifest, { minimumPerCategory: 0 });
  if (validation.errors.length) {
    throw new Error("Concept generation failed:\n" + validation.errors.join("\n"));
  }

  return draft
    .map((product) => {
      const images = product.images.map((imageId) => storefrontImage(imagesById.get(imageId)));
      const defaultImageId = images[0]?.id;
      return {
        ...product,
        images,
        variants: product.variants.map((variant) => ({
          ...variant,
          ...(defaultImageId ? { imageId: defaultImageId } : {}),
        })),
      };
    })
    .sort((left, right) => {
      const category = CONCEPT_CATEGORIES.indexOf(left.category) - CONCEPT_CATEGORIES.indexOf(right.category);
      return category || (left.handle < right.handle ? -1 : left.handle > right.handle ? 1 : 0);
    });
}

export function renderConceptProducts(products) {
  return JSON.stringify(products, null, 2) + "\n";
}

async function main() {
  const root = process.cwd();
  const rawPath = path.join(root, "data/catalog/concepts/products.json");
  const manifestPath = path.join(root, "data/catalog/concepts/image-manifest.json");
  const semanticReviewPath = path.join(root, "data/catalog/concepts/semantic-review.json");
  const outputPath = path.join(root, "data/catalog/concepts/generated-products.json");
  const raw = JSON.parse(await readFile(rawPath, "utf8"));
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const semanticReviews = JSON.parse(await readFile(semanticReviewPath, "utf8"));
  const products = buildConceptProducts(raw, manifest, semanticReviews);
  await writeFile(outputPath, renderConceptProducts(products), "utf8");
  console.log("Generated concept products=" + products.length);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
