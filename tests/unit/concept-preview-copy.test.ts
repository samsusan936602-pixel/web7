import assert from "node:assert/strict";
import { test } from "node:test";

import type { Product } from "../../src/commerce/domain/types.ts";
import type { ProductVariant } from "../../src/data/catalog.schema.ts";
import {
  CHECKOUT_PREVIEW_LABEL,
  CHECKOUT_PREVIEW_MESSAGE,
  getProductAddAriaLabel,
  getProductAddLabel,
  getProductImageAttribution,
  getProductStatusAriaLabel,
  getProductStatusDataValue,
  getProductStatusLabel,
  getSkuLabel,
  getVariantStatusLabel,
} from "../../src/commerce/catalog/presentation.ts";

const variant: ProductVariant = {
  id: "sp-local-fp-a-default",
  sku: "SP-LOCAL-FP-A",
  title: "Default",
  options: {},
  price: 28,
  currency: "USD",
  available: true,
};

function product(overrides: Partial<Product> = {}): Product {
  return {
    id: "sp-local-fp-a",
    catalogStatus: "local-concept",
    handle: "midnight-fountain-pen",
    shopifyProductId: null,
    defaultVariantId: variant.id,
    title: "Midnight Fountain Pen",
    category: "Fountain Pens",
    vendor: "SLOW PAPER",
    price: 28,
    currency: "USD",
    image: "/products/local-concepts/midnight/hero.jpg",
    imageAlt: "A fountain pen concept.",
    description: "A local concept preview.",
    materials: [],
    safetyNotes: [],
    tags: [],
    variants: [variant],
    stockStatus: "in-stock",
    ...overrides,
  };
}

test("concept products use preview language instead of inventory language", () => {
  const concept = product();

  assert.equal(getProductStatusLabel(concept), "Local concept preview");
  assert.equal(getProductStatusDataValue(concept), "preview");
  assert.equal(getProductStatusAriaLabel(concept), "Concept preview selection and internal SKU");
  assert.equal(getVariantStatusLabel(concept, variant), "Preview selection");
  assert.equal(getProductAddLabel(concept), "Add to preview bag");
  assert.equal(getProductAddAriaLabel(concept, variant), "Add Default to preview bag");
  assert.equal(getSkuLabel(concept), "Internal concept SKU");
});

test("audited products preserve existing availability and bag language", () => {
  const audited = product({ catalogStatus: "audited", stockStatus: "low-stock" });

  assert.equal(getProductStatusLabel(audited), "Few left");
  assert.equal(getProductStatusDataValue(audited), "low-stock");
  assert.equal(getProductStatusAriaLabel(audited), "Product availability and local SKU");
  assert.equal(getVariantStatusLabel(audited, variant), "Available");
  assert.equal(getProductAddLabel(audited), "Add to bag");
  assert.equal(getProductAddAriaLabel(audited, variant), "Add Default to bag");
  assert.equal(getSkuLabel(audited), "Local catalog SKU");
});

test("checkout copy states the local preview boundary", () => {
  assert.equal(CHECKOUT_PREVIEW_LABEL, "Preview checkout unavailable");
  assert.equal(CHECKOUT_PREVIEW_MESSAGE, "Preview only — checkout is not active.");
});

test("licensed concept images expose creator, source, and licence attribution", () => {
  const images = [{
    id: "licensed-hero",
    src: "/products/local-concepts/midnight/hero.jpg",
    localPath: "public/products/local-concepts/midnight/hero.jpg",
    alt: "A fountain pen concept.",
    width: 2000,
    height: 2000,
    mimeType: "image/jpeg" as const,
    sha256: "a".repeat(64),
    sourceUrl: "https://images.example/hero.jpg",
    sourcePageUrl: "https://images.example/works/hero",
    licenseId: "cc-by-sa-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    creator: "Example Creator",
    rightsBasis: "licensed-library" as const,
  }];

  assert.deepEqual(getProductImageAttribution(product({ images })), {
    creator: "Example Creator",
    sourcePageUrl: "https://images.example/works/hero",
    licenseId: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  });
  assert.equal(getProductImageAttribution(product({ catalogStatus: "audited", images })), null);
  assert.equal(getProductImageAttribution(product({ images: [{ ...images[0], creator: undefined }] })), null);
});
