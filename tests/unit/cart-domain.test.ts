import assert from "node:assert/strict";
import test from "node:test";
import {
  addLocalVariant,
  clearLocalCart,
  projectLocalCart,
  removeLocalVariant,
  setLocalQuantity,
} from "../../src/commerce/cart/domain.ts";
import {
  EMPTY_LOCAL_CART,
  MAX_LOCAL_LINE_QUANTITY,
} from "../../src/commerce/cart/types.ts";
import { products } from "../../src/data/catalog.generated.ts";

const mediumId = "sp-dw-0001-m";
const fineId = "sp-dw-0001-f";

function withFineVariant(currency: string, run: () => void) {
  const fine = products[0]?.variants?.find(({ id }) => id === fineId);
  assert(fine);
  const original = { available: fine.available, currency: fine.currency };
  fine.available = true;
  fine.currency = currency;
  try { run(); } finally { Object.assign(fine, original); }
}

test("adds and merges the available Medium variant without mutating prior state", () => {
  const initial = EMPTY_LOCAL_CART;
  const first = addLocalVariant(initial, mediumId, 1);
  assert.equal(first.ok, true);
  assert.deepEqual(initial, { version: 1, lines: [] });
  assert.deepEqual(first.state.lines, [
    { productId: "sp-dw-0001", localVariantId: mediumId, quantity: 1, currency: "USD" },
  ]);

  const prior = first.state;
  const merged = addLocalVariant(prior, mediumId, 1);
  assert.equal(merged.ok, true);
  assert.equal(prior.lines[0]?.quantity, 1);
  assert.equal(merged.state.lines[0]?.quantity, 2);
});

test("rejects unavailable and unknown variants with the prior state", () => {
  const unavailable = addLocalVariant(EMPTY_LOCAL_CART, fineId, 1);
  assert.deepEqual(
    { ok: unavailable.ok, state: unavailable.state, reason: unavailable.ok ? undefined : unavailable.reason },
    { ok: false, state: EMPTY_LOCAL_CART, reason: "unavailable" },
  );

  const unknown = addLocalVariant(EMPTY_LOCAL_CART, "missing", 1);
  assert.deepEqual(
    { ok: unknown.ok, state: unknown.state, reason: unknown.ok ? undefined : unknown.reason },
    { ok: false, state: EMPTY_LOCAL_CART, reason: "unknown-variant" },
  );
});

test("accepts boundary quantities 1 and 99", () => {
  const one = setLocalQuantity(EMPTY_LOCAL_CART, mediumId, 1);
  assert.equal(one.ok, true);
  assert.equal(one.state.lines[0]?.quantity, 1);

  const maximum = setLocalQuantity(one.state, mediumId, MAX_LOCAL_LINE_QUANTITY);
  assert.equal(maximum.ok, true);
  assert.equal(maximum.state.lines[0]?.quantity, 99);
});

test("zero removes while invalid quantities preserve the prior state", () => {
  const populated = addLocalVariant(EMPTY_LOCAL_CART, mediumId, 2).state;
  assert.deepEqual(setLocalQuantity(populated, mediumId, 0).state.lines, []);

  for (const quantity of [-1, 1.5, 100]) {
    const result = setLocalQuantity(populated, mediumId, quantity);
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "invalid-quantity");
    assert.equal(result.state, populated);
  }
});

test("explicit removal and clear return empty carts without mutating prior state", () => {
  const populated = addLocalVariant(EMPTY_LOCAL_CART, mediumId, 2).state;
  assert.deepEqual(removeLocalVariant(populated, mediumId).lines, []);
  assert.deepEqual(clearLocalCart(populated), EMPTY_LOCAL_CART);
  assert.equal(populated.lines[0]?.quantity, 2);
});

test("projects two Medium units to a $44 subtotal", () => {
  const state = addLocalVariant(EMPTY_LOCAL_CART, mediumId, 2).state;
  const projection = projectLocalCart(state);
  assert.equal(projection.count, 2);
  assert.equal(projection.subtotal, 44);
  assert.equal(projection.currency, "USD");
  assert.equal(projection.items[0]?.variant.id, mediumId);
});

test("mixed-currency add and set attempts fail truthfully without changing the cart", () => {
  const usd = addLocalVariant(EMPTY_LOCAL_CART, mediumId).state;
  withFineVariant("CAD", () => {
    for (const result of [addLocalVariant(usd, fineId), setLocalQuantity(usd, fineId, 1)]) {
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.reason, "mixed-currency");
      assert.equal(result.state, usd);
      assert.match(result.message, /currency/i);
    }
  });
});

test("direct mixed-currency projection fails closed while remove and clear remain recoverable", () => {
  withFineVariant("CAD", () => {
    const poisoned = { version: 1 as const, lines: [
      { productId: "sp-dw-0001", localVariantId: mediumId, quantity: 1, currency: "USD" },
      { productId: "sp-dw-0001", localVariantId: fineId, quantity: 1, currency: "CAD" },
    ] };
    assert.deepEqual(projectLocalCart(poisoned), { items: [], count: 0, subtotal: 0, currency: null });
    assert.deepEqual(removeLocalVariant(poisoned, fineId).lines, [poisoned.lines[0]]);
    assert.deepEqual(clearLocalCart(poisoned), EMPTY_LOCAL_CART);
  });
});
