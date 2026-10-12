import assert from "node:assert/strict";
import { test } from "node:test";
import { previewProducts } from "../../src/data/catalog.preview.generated.ts";

test("every storefront product is priced in USD", () => {
  const currencies = [...new Set(previewProducts.map((product) => product.currency))];

  assert.deepEqual(currencies, ["USD"]);
});
