import assert from "node:assert/strict";
import { test } from "node:test";
import { getLocalProductDetailCopy } from "../../src/commerce/catalog/local-product-detail-copy.ts";
import type { LocalPreviewProduct } from "../../src/data/catalog.preview.generated.ts";

function product(category: string, images = ["/one.jpg", "/two.jpg"]): LocalPreviewProduct {
  return {
    id: "one",
    source: "local",
    localVariantId: "local-one",
    category,
    title: "The Correspondence Piece",
    vendor: "Slow Paper",
    price: 20,
    currency: "USD",
    priceKind: "estimated",
    image: images[0],
    images,
    imageAlt: "The Correspondence Piece",
    sourceProductUrl: "https://example.com",
    inventoryLimit: 3,
    stockStatus: "low-stock",
  };
}

test("local detail copy gives every storefront category its own English use context", () => {
  const categoryContexts = [
    ["Fountain Pens", "fountain pen"],
    ["Inks", "ink selection"],
    ["Ballpoint & Rollerball Pens", "writing instrument"],
    ["Paper", "paper piece"],
    ["Desk Accessories", "desk accessory"],
    ["Leather Accessories", "leather accessory"],
    ["Stickers & Stamps", "finishing detail"],
    ["Washi Tape", "paper accent"],
  ];

  for (const [category, context] of categoryContexts) {
    const copy = getLocalProductDetailCopy(product(category));
    assert.match(copy.description, /The Correspondence Piece/);
    assert.match(copy.description, /Slow Paper/);
    assert.match(copy.description, new RegExp(context, "i"));
    assert.doesNotMatch(copy.description, /preview|test|demo/i);
  }
});

test("local detail copy exposes only verified local facts", () => {
  assert.deepEqual(getLocalProductDetailCopy(product("Paper")).details, [
    { label: "Category", value: "Paper" },
    { label: "Maker", value: "Slow Paper" },
    { label: "Image views", value: "2" },
    { label: "Availability", value: "Few left" },
    { label: "Order limit", value: "3 per order" },
    { label: "Selection", value: "One default selection" },
  ]);
});

test("local detail copy uses singular image wording and has a safe fallback", () => {
  assert.deepEqual(getLocalProductDetailCopy(product("Unknown", ["/one.jpg"])).details[2], {
    label: "Image view",
    value: "1",
  });
  assert.match(getLocalProductDetailCopy(product("Unknown")).description, /The Correspondence Piece/);
});
