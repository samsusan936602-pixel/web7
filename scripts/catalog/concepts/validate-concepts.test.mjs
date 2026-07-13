import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

import { validateConceptCatalog } from "./validate-concepts.mjs";

const HASH_A = "a".repeat(64);

function validImage(overrides = {}) {
  return {
    id: "concept-image-001",
    productHandle: "midnight-fountain-pen",
    sourceUrl: "https://images.example/midnight-fountain-pen.jpg",
    sourcePageUrl: "https://images.example/license-record/midnight-fountain-pen",
    licenseId: "cc-by-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    creator: "Example Creator",
    localPath: "public/products/local-concepts/midnight-fountain-pen/01-hero.jpg",
    src: "/products/local-concepts/midnight-fountain-pen/01-hero.jpg",
    width: 2000,
    height: 2000,
    mimeType: "image/jpeg",
    sha256: HASH_A,
    alt: "A dark blue fountain pen on cream paper.",
    visualReview: "passed",
    ...overrides,
  };
}

function validProduct(overrides = {}) {
  return {
    catalogStatus: "local-concept",
    id: "sp-local-fp-001",
    handle: "midnight-fountain-pen",
    title: "Midnight Fountain Pen",
    category: "Fountain Pens",
    vendor: "SLOW PAPER",
    sourceProductUrl: "https://images.example/license-record/midnight-fountain-pen",
    sourceRetrievedAt: "2026-07-13",
    rightsNote: "Commercial-reuse image licence recorded; local concept preview only.",
    description: "A balanced writing concept for quiet evening notes.",
    materials: [],
    safetyNotes: [],
    specifications: [{ label: "Preview format", value: "Fountain pen" }],
    tags: ["fountain pen", "local concept"],
    images: ["concept-image-001"],
    variants: [{
      id: "sp-local-fp-001-default",
      sku: "SP-LOCAL-FP-001",
      title: "Default",
      options: {},
      price: 28,
      currency: "USD",
      available: true,
    }],
    ...overrides,
  };
}

function validSemanticReview(overrides = {}) {
  return {
    productHandle: "midnight-fountain-pen",
    imageId: "concept-image-001",
    decision: "approved",
    reviewer: "semantic-audit-test",
    reviewedAt: "2026-07-13",
    exactProductMatch: true,
    exactVariantMatch: true,
    sourceProductUrl: "https://images.example/license-record/midnight-fountain-pen",
    sourceImageUrl: "https://images.example/midnight-fountain-pen.jpg",
    observedSubject: "A dark blue fountain pen on cream paper.",
    rejectionReasons: [],
    ...overrides,
  };
}

test("a valid local concept record passes without mutating input", () => {
  const products = [validProduct()];
  const images = [validImage()];
  const before = structuredClone({ products, images });

  const result = validateConceptCatalog(products, images, { minimumPerCategory: 0 });

  assert.deepEqual(result.errors, []);
  assert.equal(result.summary.total, 1);
  assert.equal(result.summary.categories["Fountain Pens"], 1);
  assert.deepEqual({ products, images }, before);
});

test("invalid concept fields return stable named errors", () => {
  const cases = [
    ["local SKU", { variants: [{ ...validProduct().variants[0], sku: "SUPPLIER-001" }] }, /SP-LOCAL/i],
    ["category", { category: "Desk Writing" }, /unsupported category/i],
    ["price", { variants: [{ ...validProduct().variants[0], price: undefined }] }, /price/i],
  ];

  for (const [name, overrides, pattern] of cases) {
    const { errors } = validateConceptCatalog([validProduct(overrides)], [validImage()], { minimumPerCategory: 0 });
    assert.match(errors.join("\n"), pattern, name);
  }
});

test("missing licence evidence and duplicate image hashes are rejected", () => {
  const secondImage = validImage({
    id: "concept-image-002",
    productHandle: "midnight-fountain-pen",
    sourceUrl: "https://images.example/second.jpg",
    localPath: "public/products/local-concepts/midnight-fountain-pen/02-detail.jpg",
    src: "/products/local-concepts/midnight-fountain-pen/02-detail.jpg",
  });
  const product = validProduct({ images: ["concept-image-001", "concept-image-002"] });
  const firstImage = validImage({ licenseUrl: "" });

  const { errors } = validateConceptCatalog([product], [firstImage, secondImage], { minimumPerCategory: 0 });

  assert.match(errors.join("\n"), /licenseUrl/i);
  assert.match(errors.join("\n"), /duplicate image hash/i);
});

test("category minimums report every shortfall", () => {
  const { errors, summary } = validateConceptCatalog([validProduct()], [validImage()]);

  assert.equal(summary.categories["Fountain Pens"], 1);
  assert.match(errors.join("\n"), /Fountain Pens requires at least 20 products; received 1/i);
  assert.match(errors.join("\n"), /Gift Sets requires at least 20 products; received 0/i);
});

test("multi-variant concepts require a meaningful differing option", () => {
  const defaultVariant = validProduct().variants[0];
  const product = validProduct({
    variants: [
      { ...defaultVariant, id: "sp-local-fp-001-a", sku: "SP-LOCAL-FP-001-A", options: { Finish: "Blue" } },
      { ...defaultVariant, id: "sp-local-fp-001-b", sku: "SP-LOCAL-FP-001-B", options: { Finish: "Blue" } },
    ],
  });

  const { errors } = validateConceptCatalog([product], [validImage()], { minimumPerCategory: 0 });

  assert.match(errors.join("\n"), /meaningful option/i);
});

test("catalog validation fails closed without approved exact-product image evidence", () => {
  const review = validSemanticReview({
    decision: "rejected",
    exactProductMatch: false,
    exactVariantMatch: false,
    rejectionReasons: ["not-exact-product-match"],
  });

  const { errors } = validateConceptCatalog([validProduct()], [validImage()], {
    minimumPerCategory: 0,
    semanticReview: [review],
  });

  assert.match(errors.join("\n"), /requires an approved exact-product semantic review/i);
});

test("the CLI validates raw semantic evidence before accepting zero sellable products", () => {
  const result = spawnSync(process.execPath, [
    "scripts/catalog/concepts/validate-concepts.mjs",
    "data/catalog/concepts/products.json",
  ], { cwd: process.cwd(), encoding: "utf8" });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
  assert.match(result.stdout, /PASS products=0/);
});
