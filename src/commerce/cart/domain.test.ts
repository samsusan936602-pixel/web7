import assert from "node:assert/strict";
import test from "node:test";
import { previewProducts } from "../../data/catalog.preview.generated.ts";
import { addLocalVariant } from "./domain.ts";
import { EMPTY_LOCAL_CART } from "./types.ts";

test("caps a generated local selection at its inventory limit without mutating state", () => {
  const product = previewProducts.find(({ category }) => category === "Fountain Pens");
  assert(product, "a generated Fountain Pen is required for this cart behavior");

  const atLimit = addLocalVariant(EMPTY_LOCAL_CART, product.localVariantId, product.inventoryLimit);
  assert.equal(atLimit.ok, true);
  assert.equal(atLimit.state.lines[0]?.quantity, product.inventoryLimit);

  const overLimit = addLocalVariant(atLimit.state, product.localVariantId);
  assert.equal(overLimit.ok, false);
  if (!overLimit.ok) assert.equal(overLimit.reason, "invalid-quantity");
  assert.equal(overLimit.state, atLimit.state);
});
