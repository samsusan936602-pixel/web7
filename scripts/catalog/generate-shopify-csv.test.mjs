import test from "node:test";
import assert from "node:assert/strict";

import { buildShopifyCsv, SHOPIFY_HEADERS } from "./generate-shopify-csv.mjs";

const product = {
  handle: "midnight-pen", title: "Midnight Pen", description: "A <quiet> pen.", vendor: "Maker",
  category: "Desk Writing", tags: ["pen", "night"],
  images: [
    { id: "i1", src: "/products/p1/first.jpg", localPath: "public/products/p1/first.jpg", alt: "First view" },
    { id: "i2", src: "/products/p1/second.jpg", localPath: "public/products/p1/second.jpg", alt: "Second view" },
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

test("keeps every product unpublished and marks local image paths for review", () => {
  const { rows, blockers } = buildShopifyCsv([product]);
  assert.ok(rows.every((row) => row.Published === "FALSE" && row.Status === "draft"));
  assert.equal(rows[0]["Image Src"], "");
  assert.equal(rows[0]["Image Alt Text"], "First view");
  assert.equal(rows[0]["Image Local Path (Review Only)"], "public/products/p1/first.jpg");
  assert.match(blockers[0], /public URL/i);
  assert.ok(SHOPIFY_HEADERS.includes("Variant Inventory Policy"));
  assert.ok(SHOPIFY_HEADERS.includes("Variant Image"));
});

test("escapes CSV fields and preserves option columns", () => {
  const { csv } = buildShopifyCsv([product]);
  assert.match(csv, /&lt;quiet&gt;/);
  assert.match(csv, /Color,Blue,Nib,Fine/);
});
