import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import { validateCatalog } from "./validate-catalog.mjs";

const image = (id = "img-1") => ({
  id,
  src: "/products/test/01.jpg",
  localPath: "public/products/test/01.jpg",
  alt: "Test fountain pen on white.",
  width: 2000,
  height: 2000,
  mimeType: "image/jpeg",
  sha256: id.padEnd(64, "a"),
  sourceUrl: "https://drive.google.com/uc?id=official&export=download",
  rightsBasis: "supplier-authorized",
});

const product = (overrides = {}) => ({
  id: "sp-dw-0001",
  handle: "limited-edition-the-carousel-fountain-pen-malibu-blush",
  title: "The Carousel Fountain Pen — Malibu Blush",
  category: "Fountain Pens",
  vendor: "Test Supplier",
  supplierProductId: "6767942860894",
  sourceProductUrl: "https://ferriswheelpress.com/products/limited-edition-the-carousel-fountain-pen-malibu-blush",
  sourceRetrievedAt: "2026-07-11",
  sourceEvidencePath: "data/catalog/raw/ferris-wheel-press-official-response-evidence-2026-07-11.json",
  safetyEvidencePath: "data/catalog/raw/fwp-safety-evidence-2026-07-11.json",
  sourceWarnings: [],
  rightsNote: "Supplier-authorized retailer asset for local draft preview.",
  description: "A quiet pen for notes written after the room goes still.",
  materials: ["Acrylic-blend body", "Steel nib"],
  safetyNotes: [],
  specifications: [{ label: "Length", value: "128 mm (5.04 in)" }],
  tags: ["fountain pen"],
  images: [image()],
  variants: [{
    id: "sp-dw-0001-f",
    sku: "SP-DW-0001-BLUSH-F",
    supplierSku: "SUP-F",
    title: "Blush / Fine",
    options: { "Color/Design": "Blush", "Nib Size": "Fine" },
    price: 22, currency: "USD",
    available: true,
    weightGrams: 44,
    imageId: "img-1",
  }],
  ...overrides,
});

test("accepts a complete normalized catalog", () => {
  assert.deepEqual(validateCatalog([product()]), []);
});

test("accepts truthful unverified image rights while rejecting unsupported public-web rights", () => {
  assert.deepEqual(validateCatalog([product({ rightsNote: "Image reuse authorization is unverified.",
    images: [{ ...image(), rightsBasis: "unverified" }] })]), []);
  const errors = validateCatalog([product({ images: [{ ...image(), rightsBasis: "public-web" }] })]);
  assert(errors.some((error) => error.includes("rightsBasis")));
});

test("rejects an authorization claim that contradicts an unverified image", () => {
  const errors = validateCatalog([product({ rightsNote: "Supplier-authorized and rights-cleared for reuse.",
    images: [{ ...image(), rightsBasis: "unverified" }] })]);
  assert(errors.some((error) => /rightsNote|unverified|authorization/i.test(error)));
});

test("rejects an empty catalog unless explicitly allowed", () => {
  assert(validateCatalog([]).some((error) => error.includes("empty")));
  assert.deepEqual(validateCatalog([], { allowEmpty: true }), []);
});

test("allows omitted compare-at price and accepts the 59.99 upper bound", () => {
  const variant = { ...product().variants[0], price: 59.99 };
  assert.deepEqual(validateCatalog([product({ variants: [variant] })]), []);
});

test("rejects duplicate handles and SKUs", () => {
  const errors = validateCatalog([product(), product({ id: "sp-dw-0002" })]);
  assert(errors.some((error) => error.includes("duplicate handle")));
  assert(errors.some((error) => error.includes("duplicate SKU")));
});

test("rejects unsupported category, rights, and incomplete provenance", () => {
  const badImage = { ...image(), rightsBasis: "public-web", sourceUrl: "" };
  const errors = validateCatalog([product({ category: "Pens", sourceProductUrl: "", images: [badImage] })]);
  assert(errors.some((error) => error.includes("category")));
  assert(errors.some((error) => error.includes("sourceProductUrl")));
  assert(errors.some((error) => error.includes("rightsBasis")));
  assert(errors.some((error) => error.includes("sourceUrl")));
});

test("rejects missing supplier product ID and auditable evidence paths", () => {
  const errors = validateCatalog([product({ supplierProductId: "", sourceEvidencePath: "", safetyEvidencePath: "" })]);
  for (const field of ["supplierProductId", "sourceEvidencePath", "safetyEvidencePath"]) {
    assert(errors.some((error) => error.includes(field)), `missing ${field} error`);
  }
});

test("rejects evidence paths that do not resolve to recorded files", () => {
  const errors = validateCatalog([product({ safetyEvidencePath: "data/catalog/raw/not-recorded.json" })]);
  assert(errors.some((error) => error.includes("safetyEvidencePath")));
});

test("rejects safety evidence that does not semantically match the product", () => {
  const errors = validateCatalog([product({ supplierProductId: "mismatched-supplier-id" })]);
  assert(errors.some((error) => error.includes("safety evidence")));
});

test("rejects a false empty warning declaration when audited evidence contains a warning", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "catalog-safety-"));
  const evidencePath = path.join(directory, "safety.json");
  fs.writeFileSync(evidencePath, JSON.stringify({ products: [{
    handle: product().handle,
    supplierProductId: product().supplierProductId,
    sourceProductUrl: product().sourceProductUrl,
    sourceEvidencePath: product().sourceEvidencePath,
    decision: "warnings-observed",
    warnings: ["Keep away from fabric."],
  }] }));
  try {
    const errors = validateCatalog([product({ safetyEvidencePath: evidencePath })]);
    assert(errors.some((error) => error.includes("sourceWarnings")));
    assert(errors.some((error) => error.includes("safetyNotes")));
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("rejects absent and empty options objects", () => {
  const absent = { ...product().variants[0] };
  delete absent.options;
  const empty = { ...product().variants[0], sku: "SP-DW-0001-BLUSH-M", options: {} };
  assert(validateCatalog([product({ variants: [absent] })]).some((error) => error.includes("options")));
  assert(validateCatalog([product({ variants: [empty] })]).some((error) => error.includes("options")));
});

test("accepts a finite source-evidenced USD 180 price without an artificial ceiling", () => {
  const variant = { ...product().variants[0], price: 180 };
  assert.deepEqual(validateCatalog([product({ variants: [variant] })]), []);
});

test("rejects negative, NaN, and infinite prices", () => {
  for (const price of [-1, NaN, Infinity]) {
    const variant = { ...product().variants[0], price };
    assert(validateCatalog([product({ variants: [variant] })]).some((error) => error.includes("price")));
  }
});

test("requires a supported uppercase ISO currency", () => {
  for (const currency of [undefined, "usd", "US", "ZZZ"]) {
    const variant = { ...product().variants[0], currency };
    assert(validateCatalog([product({ variants: [variant] })]).some((error) => error.includes("currency")));
  }
});

test("rejects missing images, variants, specifications, and materials", () => {
  const errors = validateCatalog([product({ images: [], variants: [], specifications: [], materials: [] })]);
  for (const field of ["images", "variants", "specifications", "materials"]) {
    assert(errors.some((error) => error.includes(field)), `missing ${field} error`);
  }
});

test("rejects invalid variant fields, options, price, compare-at price, and image mapping", () => {
  const variant = {
    ...product().variants[0],
    sku: "",
    supplierSku: "",
    options: { "Nib Size": "" },
    price: 9,
    compareAtPrice: 8,
    imageId: "missing",
  };
  const errors = validateCatalog([product({ variants: [variant] })]);
  for (const field of ["sku", "supplierSku", "option", "price", "compareAtPrice", "imageId"]) {
    assert(errors.some((error) => error.includes(field)), `missing ${field} error`);
  }
});

test("rejects absent safety notes when source warnings are declared", () => {
  const errors = validateCatalog([product({ sourceWarnings: ["Keep from fabric"], safetyNotes: [] })]);
  assert(errors.some((error) => error.includes("safetyNotes")));
});

test("rejects omitted canonical warning metadata", () => {
  const record = product();
  delete record.sourceWarnings;
  assert(validateCatalog([record]).some((error) => error.includes("sourceWarnings")));
});
