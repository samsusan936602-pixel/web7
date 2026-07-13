import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildConceptProducts,
  renderConceptProducts,
} from "./generate.mjs";
import {
  buildMergedStorefrontProducts,
} from "../generate-storefront.mjs";

function image(overrides = {}) {
  return {
    id: "midnight-pen-image",
    productHandle: "midnight-fountain-pen",
    sourceUrl: "https://media.example/midnight-pen.jpg",
    sourcePageUrl: "https://media.example/photos/midnight-pen",
    licenseId: "cc-by-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    creator: "Example Creator",
    licenseChecked: true,
    retrievedAt: "2026-07-13",
    watermark: false,
    branded: false,
    localPath: "public/products/local-concepts/midnight-fountain-pen/midnight-pen-image.jpg",
    src: "/products/local-concepts/midnight-fountain-pen/midnight-pen-image.jpg",
    width: 2000,
    height: 2000,
    mimeType: "image/jpeg",
    sha256: "a".repeat(64),
    alt: "A dark blue fountain pen concept on cream paper.",
    visualReview: "passed",
    ...overrides,
  };
}

function rawProduct(overrides = {}) {
  return {
    handle: "midnight-fountain-pen",
    title: "Midnight Fountain Pen",
    category: "Fountain Pens",
    price: 28,
    description: "A quiet fountain pen concept for evening notes.",
    materials: [],
    safetyNotes: [],
    specifications: [{ label: "Preview format", value: "Fountain pen" }],
    tags: ["fountain pen", "local concept"],
    imageIds: ["midnight-pen-image"],
    options: {},
    ...overrides,
  };
}

function semanticReview(overrides = {}) {
  return {
    productHandle: "midnight-fountain-pen",
    decision: "approved",
    ...overrides,
  };
}

test("generation is deterministic, sorted, and does not mutate raw inputs", () => {
  const images = [
    image(),
    image({
      id: "amber-ink-image",
      productHandle: "amber-bottle-ink",
      sourceUrl: "https://media.example/amber.jpg",
      sourcePageUrl: "https://media.example/photos/amber",
      localPath: "public/products/local-concepts/amber-bottle-ink/amber-ink-image.jpg",
      src: "/products/local-concepts/amber-bottle-ink/amber-ink-image.jpg",
      sha256: "b".repeat(64),
    }),
  ];
  const raw = [
    rawProduct(),
    rawProduct({
      handle: "amber-bottle-ink",
      title: "Amber Bottle Ink",
      category: "Inks",
      price: 19,
      imageIds: ["amber-ink-image"],
    }),
  ];
  const before = structuredClone({ raw, images });

  const reviews = [
    semanticReview(),
    semanticReview({ productHandle: "amber-bottle-ink" }),
  ];
  const first = buildConceptProducts(raw, images, reviews);
  const second = buildConceptProducts(structuredClone(raw), structuredClone(images), structuredClone(reviews));

  assert.deepEqual(first, second);
  assert.deepEqual({ raw, images }, before);
  assert.deepEqual(first.map(({ handle }) => handle), ["midnight-fountain-pen", "amber-bottle-ink"]);
  assert.equal(renderConceptProducts(first), renderConceptProducts(second));
});

test("a concept without options gets one stable default variant and internal SKU", () => {
  const [product] = buildConceptProducts([rawProduct()], [image()], [semanticReview()]);

  assert.match(product.id, /^sp-local-fp-[a-f0-9]{8}$/);
  assert.equal(product.catalogStatus, "local-concept");
  assert.equal(product.vendor, "SLOW PAPER");
  assert.equal(product.variants.length, 1);
  assert.equal(product.variants[0].title, "Default");
  assert.deepEqual(product.variants[0].options, {});
  assert.match(product.variants[0].sku, /^SP-LOCAL-FP-[A-F0-9]{8}$/);
  assert.equal("supplierSku" in product.variants[0], false);
});

test("meaningful options generate a stable selectable variant matrix", () => {
  const [product] = buildConceptProducts([
    rawProduct({ options: { "Nib Size": ["Medium", "Fine"], Finish: ["Blue", "Black"] } }),
  ], [image()], [semanticReview()]);

  assert.equal(product.variants.length, 4);
  assert.deepEqual(product.variants.map(({ options }) => options), [
    { Finish: "Black", "Nib Size": "Fine" },
    { Finish: "Black", "Nib Size": "Medium" },
    { Finish: "Blue", "Nib Size": "Fine" },
    { Finish: "Blue", "Nib Size": "Medium" },
  ]);
  assert.equal(new Set(product.variants.map(({ sku }) => sku)).size, 4);
});

test("invalid source records fail before generation", () => {
  assert.throws(
    () => buildConceptProducts([rawProduct({ price: 0 })], [image()], [semanticReview()]),
    /price must be a positive number/i,
  );
  assert.throws(
    () => buildConceptProducts([rawProduct({ imageIds: ["missing-image"] })], [image()], [semanticReview()]),
    /missing image/i,
  );
  assert.throws(
    () => buildConceptProducts([rawProduct({ options: { "Nib Size": ["Fine", "Fine"] } })], [image()], [semanticReview()]),
    /duplicate option value/i,
  );
});

test("storefront excludes concepts without semantic approval", () => {
  const rejected = buildConceptProducts([rawProduct()], [image()], [
    semanticReview({ decision: "rejected" }),
  ]);
  const unreviewed = buildConceptProducts([rawProduct()], [image()], []);
  const approved = buildConceptProducts([rawProduct()], [image()], [semanticReview()]);

  assert.deepEqual(rejected, []);
  assert.deepEqual(unreviewed, []);
  assert.deepEqual(approved.map(({ handle }) => handle), ["midnight-fountain-pen"]);
});

test("storefront excludes archive inspiration even when every review passes", () => {
  const products = buildConceptProducts(
    [rawProduct({ sourceKind: "archive-inspiration", nonCommerce: true })],
    [image()],
    [semanticReview()],
  );

  assert.deepEqual(products, []);
});

test("storefront fails closed for every explicit raw-product classification", () => {
  const classifications = [
    { nonCommerce: true },
    { sourceKind: "archive-inspiration", nonCommerce: false },
    { sourceKind: "future-unreviewed-source" },
  ];

  for (const classification of classifications) {
    const products = buildConceptProducts(
      [rawProduct(classification)],
      [image()],
      [semanticReview()],
    );

    assert.deepEqual(products, [], JSON.stringify(classification));
  }
});

test("storefront excludes an archive inspiration image referenced by an otherwise eligible product", () => {
  const products = buildConceptProducts(
    [rawProduct()],
    [image({ sourceKind: "archive-inspiration", nonCommerce: true })],
    [semanticReview()],
  );

  assert.deepEqual(products, []);
});

test("storefront fails closed for every explicit referenced-image classification", () => {
  const classifications = [
    { nonCommerce: true },
    { sourceKind: "archive-inspiration", nonCommerce: false },
    { sourceKind: "future-unreviewed-source" },
  ];

  for (const classification of classifications) {
    const products = buildConceptProducts(
      [rawProduct()],
      [image(classification)],
      [semanticReview()],
    );

    assert.deepEqual(products, [], JSON.stringify(classification));
  }
});

test("merged storefront output preserves audited input and marks both statuses", () => {
  const audited = [{
    id: "audited-1",
    handle: "audited-pen",
    title: "Audited Pen",
    category: "Fountain Pens",
    vendor: "Approved Vendor",
    supplierProductId: "supplier-1",
    sourceProductUrl: "https://supplier.example/products/audited-pen",
    sourceRetrievedAt: "2026-07-11",
    rightsNote: "Recorded source rights.",
    description: "An audited product.",
    materials: ["Steel"],
    safetyNotes: [],
    specifications: [{ label: "Type", value: "Pen" }],
    tags: ["pen"],
    images: [{
      id: "audited-image",
      src: "/products/audited/hero.jpg",
      localPath: "public/products/audited/hero.jpg",
      alt: "An audited pen.",
      width: 2000,
      height: 2000,
      mimeType: "image/jpeg",
      sha256: "c".repeat(64),
      sourceUrl: "https://supplier.example/hero.jpg",
      rightsBasis: "supplier-authorized",
    }],
    variants: [{
      id: "audited-variant",
      sku: "SP-DW-AUDITED",
      supplierSku: "SUPPLIER-AUDITED",
      title: "Default",
      options: { Finish: "Blue" },
      price: 22,
      currency: "USD",
      available: true,
    }],
  }];
  const concepts = buildConceptProducts([rawProduct()], [image()], [semanticReview()]);
  const before = structuredClone({ audited, concepts });

  const merged = buildMergedStorefrontProducts(audited, concepts);

  assert.deepEqual({ audited, concepts }, before);
  assert.deepEqual(merged.map(({ catalogStatus }) => catalogStatus), ["audited", "local-concept"]);
  assert.deepEqual(merged.map(({ handle }) => handle), ["audited-pen", "midnight-fountain-pen"]);
});
