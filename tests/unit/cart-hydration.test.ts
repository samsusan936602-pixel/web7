import assert from "node:assert/strict";
import test from "node:test";
import { reconcileCartHydration } from "../../src/commerce/cart/hydration.ts";
import { EMPTY_LOCAL_CART } from "../../src/commerce/cart/types.ts";

test("replays mutations made before hydration over the stored cart", () => {
  const stored = {
    version: 1 as const,
    lines: [{ productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 1 }],
  };

  const reconciled = reconcileCartHydration(EMPTY_LOCAL_CART, stored, [
    { type: "add" as const, localVariantId: "sp-dw-0001-m" },
  ]);

  assert.equal(reconciled.lines[0]?.quantity, 2);
});

test("uses stored state directly when no pre-hydration mutation occurred", () => {
  const stored = {
    version: 1 as const,
    lines: [{ productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 3 }],
  };
  assert.deepEqual(reconcileCartHydration(EMPTY_LOCAL_CART, stored, []), stored);
});
