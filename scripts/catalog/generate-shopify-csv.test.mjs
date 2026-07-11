import test from "node:test";
import assert from "node:assert/strict";

import { buildShopifyCsv, SHOPIFY_HEADERS } from "./generate-shopify-csv.mjs";

const product = {
  handle: "midnight-pen", title: "Midnight Pen", description: "A <quiet> pen.", vendor: "Maker",
  category: "Desk Writing", tags: ["pen", "night"],
  images: [
    { id: "i1", src: "/products/p1/first.jpg", sourceUrl: "https://drive.google.com/uc?id=approved-1&export=download", alt: "First view" },
    { id: "i2", src: "/products/p1/second.jpg", sourceUrl: "https://drive.google.com/uc?id=approved-2&export=download", alt: "Second view" },
  ],
  variants: [
    { sku: "SP-1", title: "Fine", options: { Color: "Blue", Nib: "Fine" }, price: 30, compareAtPrice: 35, available: true, weightGrams: 44, imageId: "i1" },
    { sku: "SP-2", title: "Medium", options: { Color: "Blue", Nib: "Medium" }, price: 31, available: false, weightGrams: 45, imageId: "i2" },
  ],
};

test("emits one variant row and one additional row per extra product image", () => {
  const { rows } = buildShopifyCsv([product]);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((row) => row.Handle), ["midnight-pen", "midnight-pen", "midnight-pen"]);
  assert.equal(rows[0]["Variant SKU"], "SP-1");
  assert.equal(rows[1]["Variant SKU"], "SP-2");
  assert.equal(rows[2]["Variant SKU"], "");
  assert.equal(rows[2]["Image Position"], "2");
});

test("uses only standard Shopify headers and authorized public image URLs", () => {
  const { rows, blockers } = buildShopifyCsv([product]);
  assert.ok(rows.every((row) => row.Published === "FALSE" && row.Status === "draft"));
  assert.deepEqual(SHOPIFY_HEADERS, [
    "Handle", "Title", "Body (HTML)", "Vendor", "Product Category", "Type", "Tags", "Published",
    "Option1 Name", "Option1 Value", "Option2 Name", "Option2 Value", "Option3 Name", "Option3 Value",
    "Variant SKU", "Variant Grams", "Variant Inventory Tracker", "Variant Inventory Qty", "Variant Inventory Policy",
    "Variant Fulfillment Service", "Variant Price", "Variant Compare At Price", "Variant Requires Shipping", "Variant Taxable",
    "Variant Barcode", "Image Src", "Image Position", "Image Alt Text", "Variant Image", "Status",
  ]);
  assert.equal(rows[0]["Image Src"], product.images[0].sourceUrl);
  assert.equal(rows[0]["Variant Image"], product.images[0].sourceUrl);
  assert.equal(rows[1]["Variant Image"], product.images[1].sourceUrl);
  assert.equal(rows[2]["Image Src"], product.images[1].sourceUrl);
  assert.equal(rows[0]["Image Alt Text"], "First view");
  assert.equal(rows[0]["Product Category"], "");
  assert.equal(rows[0].Type, "Desk Writing");
  assert.match(blockers[0], /merchant approval/i);
});

test("escapes CSV fields and preserves option columns", () => {
  const { csv } = buildShopifyCsv([product]);
  assert.match(csv, /&lt;quiet&gt;/);
  assert.match(csv, /Color,Blue,Nib,Fine/);
});
