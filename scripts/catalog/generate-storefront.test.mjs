import test from "node:test";
import assert from "node:assert/strict";

import * as storefront from "./generate-storefront.mjs";

const { buildStorefrontProducts } = storefront;

const product = {
  id: "p1", handle: "midnight-pen", title: "Midnight Pen", category: "Fountain Pens",
  vendor: "Maker", supplierProductId: "supplier-1", sourceProductUrl: "https://example.com/p1",
  sourceRetrievedAt: "2026-07-11", rightsNote: "Authorized for local draft preparation.",
  description: "A pen.", materials: ["Steel"], safetyNotes: [], specifications: [], tags: ["pen"],
  images: [
    { id: "i1", src: "/products/p1/first.jpg", localPath: "public/products/p1/first.jpg", alt: "First view" },
    { id: "i2", src: "/products/p1/second.jpg", localPath: "public/products/p1/second.jpg", alt: "Second view" },
  ],
  variants: [
    { id: "v1", sku: "SP-1", supplierSku: "S-1", title: "Fine", options: { Nib: "Fine" }, price: 30, currency: "USD", available: false, imageId: "i1" },
    { id: "v2", sku: "SP-2", supplierSku: "S-2", title: "Medium", options: { Nib: "Medium" }, price: 24, currency: "USD", compareAtPrice: 28, available: true, imageId: "i2" },
    { id: "v3", sku: "SP-3", supplierSku: "S-3", title: "Broad", options: { Nib: "Broad" }, price: 26, currency: "USD", available: true, imageId: "i2" },
  ],
};

test("uses first approved image, lowest available price, and first available default", () => {
  const [result] = buildStorefrontProducts([product]);
  assert.equal(result.image, "/products/p1/first.jpg");
  assert.equal(result.imageAlt, "First view");
  assert.equal(result.price, 24);
  assert.equal(result.currency, "USD");
  assert.equal(result.compareAtPrice, 28);
  assert.equal(result.defaultVariantId, "v2");
  assert.equal(result.shopifyProductId, null);
  assert.equal(result.stockStatus, "in-stock");
  assert.equal(result.rightsNote, product.rightsNote);
});

test("emits the fixed truthful storefront note when any image rights are unverified", () => {
  const input = structuredClone(product);
  input.rightsNote = "Image reuse authorization is unverified.";
  input.images[1].rightsBasis = "unverified";
  const [result] = buildStorefrontProducts([input]);
  assert.equal(result.rightsNote, "Image reuse authorization is unverified.");
});

test("reviewed storefront excludes rejected concepts and includes approved concepts", () => {
  assert.equal(typeof storefront.buildReviewedStorefrontProducts, "function");
  const { buildReviewedStorefrontProducts } = storefront;
  const rawConcept = {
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
  };
  const conceptImage = {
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
  };

  const rejected = buildReviewedStorefrontProducts(
    [product],
    [rawConcept],
    [conceptImage],
    [{ productHandle: rawConcept.handle, decision: "rejected" }],
  );
  const approved = buildReviewedStorefrontProducts(
    [product],
    [rawConcept],
    [conceptImage],
    [{ productHandle: rawConcept.handle, decision: "approved" }],
  );

  assert.deepEqual(rejected.map(({ handle }) => handle), ["midnight-pen"]);
  assert.deepEqual(approved.map(({ handle }) => handle), ["midnight-pen", "midnight-fountain-pen"]);
});

