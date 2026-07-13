import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { buildConceptProducts } from "./generate.mjs";
import {
  CONCEPT_CATEGORIES,
  validateConceptCatalog,
} from "./validate-concepts.mjs";

const PRODUCTS_PATH = new URL("../../../data/catalog/concepts/products.json", import.meta.url);
const IMAGES_PATH = new URL("../../../data/catalog/concepts/image-manifest.json", import.meta.url);
const SEMANTIC_REVIEW_PATH = new URL("../../../data/catalog/concepts/semantic-review.json", import.meta.url);
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const VALIDATOR_PATH = fileURLToPath(new URL("./validate-concepts.mjs", import.meta.url));

async function readJson(url) {
  return JSON.parse(await readFile(url, "utf8"));
}

test("the rejected authoring archive remains intact and generates no sellable concepts", async () => {
  const rawProducts = await readJson(PRODUCTS_PATH);
  const imageManifest = await readJson(IMAGES_PATH);
  const semanticReviews = await readJson(SEMANTIC_REVIEW_PATH);
  const products = buildConceptProducts(rawProducts, imageManifest, semanticReviews);
  const { errors, summary } = validateConceptCatalog(products, imageManifest, { minimumPerCategory: 0 });

  assert.deepEqual(errors, []);
  assert.equal(rawProducts.length, 160);
  assert.equal(imageManifest.length, 160);
  assert.equal(semanticReviews.length, 160);
  assert.equal(summary.total, 0);
  assert.equal(products.length, 0);
  for (const category of CONCEPT_CATEGORIES) {
    assert.equal(summary.categories[category], 0, `${category} must have zero sellable products`);
  }

  const handles = rawProducts.map(({ handle }) => handle);
  const imageIds = imageManifest.map(({ id }) => id);
  const imageHashes = imageManifest.map(({ sha256 }) => sha256);
  const manifestById = new Map(imageManifest.map((image) => [image.id, image]));

  assert.equal(new Set(handles).size, handles.length, "product handles must be unique");
  assert.equal(new Set(imageIds).size, imageIds.length, "image IDs must be unique");
  assert.equal(new Set(imageHashes).size, imageHashes.length, "image hashes must be unique");
  assert.equal(rawProducts.every(({ handle, imageIds: productImageIds }) =>
    Array.isArray(productImageIds) && productImageIds.length >= 1 && productImageIds.every((imageId) =>
      manifestById.get(imageId)?.productHandle === handle
    )), true, "every archived product image must resolve to its own manifest record");
  assert.equal(semanticReviews.every(({ decision }) => decision === "rejected"), true);
});

test("the concept CLI validates the authoring dataset through the generator", () => {
  const result = spawnSync(process.execPath, [
    VALIDATOR_PATH,
    "data/catalog/concepts/products.json",
  ], { cwd: ROOT, encoding: "utf8" });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PASS products=0 categories=\{"Fountain Pens":0,"Inks":0,"Ballpoint & Rollerball Pens":0,"Paper":0,"Desk Accessories":0,"Leather Accessories":0,"Refills & Converters":0,"Gift Sets":0\}/);
});
