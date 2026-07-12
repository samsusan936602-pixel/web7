import test from "node:test";
import assert from "node:assert/strict";

import { buildStorefrontProducts } from "./generate-storefront.mjs";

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
});

