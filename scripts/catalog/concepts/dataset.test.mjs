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
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const VALIDATOR_PATH = fileURLToPath(new URL("./validate-concepts.mjs", import.meta.url));

async function readJson(url) {
  return JSON.parse(await readFile(url, "utf8"));
}

test("the local concept dataset has 20 unique, image-backed products per category", async () => {
  const rawProducts = await readJson(PRODUCTS_PATH);
  const imageManifest = await readJson(IMAGES_PATH);
  const products = buildConceptProducts(rawProducts, imageManifest);
  const { errors, summary } = validateConceptCatalog(products.map((product) => ({
    ...product,
    images: product.images.map(({ id }) => id),
  })), imageManifest);

  assert.deepEqual(errors, []);
  assert.equal(summary.total >= 160, true);
  for (const category of CONCEPT_CATEGORIES) {
    assert.equal(summary.categories[category] >= 20, true, `${category} must have at least 20 products`);
  }

  const handles = products.map(({ handle }) => handle);
  const imageIds = imageManifest.map(({ id }) => id);
  const imageHashes = imageManifest.map(({ sha256 }) => sha256);
  const skus = products.flatMap(({ variants }) => variants.map(({ sku }) => sku));

  assert.equal(new Set(handles).size, handles.length, "product handles must be unique");
  assert.equal(new Set(imageIds).size, imageIds.length, "image IDs must be unique");
  assert.equal(new Set(imageHashes).size, imageHashes.length, "image hashes must be unique");
  assert.equal(new Set(skus).size, skus.length, "local SKUs must be unique");
  assert.equal(products.every(({ images }) => images.length >= 1), true, "every product must have an image");
});

test("the concept CLI validates the authoring dataset through the generator", () => {
  const result = spawnSync(process.execPath, [
    VALIDATOR_PATH,
    "data/catalog/concepts/products.json",
  ], { cwd: ROOT, encoding: "utf8" });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PASS products=160/);
});
