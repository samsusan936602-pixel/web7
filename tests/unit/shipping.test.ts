import assert from "node:assert/strict";
import test from "node:test";
import { shippingFee } from "../../src/lib/shipping.ts";

test("USD shipping is $5 below $70 and free at or above $70", () => {
  assert.equal(shippingFee(0), 0);
  assert.equal(shippingFee(35), 5);
  assert.equal(shippingFee(69.99), 5);
  assert.equal(shippingFee(70), 0);
  assert.equal(shippingFee(95), 0);
  assert.equal(35 + shippingFee(35), 40);
});
