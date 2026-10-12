import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const checkoutPagePath = path.join(process.cwd(), "src/components/checkout-page.tsx");
const checkoutRoutePath = path.join(process.cwd(), "src/app/checkout/page.tsx");
const cartProviderPath = path.join(process.cwd(), "src/commerce/cart/cart-provider.tsx");
const cartDrawerPath = path.join(process.cwd(), "src/components/cart-drawer.tsx");

async function sourceAt(filePath: string) {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    assert.fail(`${filePath} must exist: ${String(error)}`);
  }
}

test("checkout contains shipping and billing addresses with payment disabled", async () => {
  const source = await sourceAt(checkoutPagePath);

  for (const field of ["email", "fullName", "address", "city", "postalCode", "country"]) {
    assert.match(source, new RegExp(`name=["']${field}["']`));
  }
  assert.match(source, /setErrors\(/);
  assert.match(source, /if \(Object\.keys\(nextErrors\)\.length\)/);
  assert.match(source, /Billing address/);
  assert.match(source, /Same as shipping address/);
  assert.doesNotMatch(source, /completeLocalOrder/);
});

test("checkout exposes policy links without collecting card data", async () => {
  const source = await sourceAt(checkoutPagePath);

  assert.match(source, /Contact/);
  assert.match(source, /Delivery/);
  assert.match(source, /Shipping method/);
  assert.match(source, /Payment/);
  assert.match(source, /Order summary/);
  for (const slug of ["terms", "privacy", "returns", "shipping"]) assert.ok(source.includes(`/policies/${slug}`));
  assert.doesNotMatch(source, /card number|CVC|CVV|expiry|expiration/i);
  assert.doesNotMatch(source, /fetch\s*\(|axios|XMLHttpRequest/);
});

test("checkout route, drawer, and provider keep completion browser-local", async () => {
  const [route, drawer, provider] = await Promise.all([
    sourceAt(checkoutRoutePath),
    sourceAt(cartDrawerPath),
    sourceAt(cartProviderPath),
  ]);

  assert.match(route, /<CheckoutPage\s*\/>/);
  assert.match(drawer, /href=["']\/checkout["']/);
  assert.match(drawer, /onClick=\{closeCart\}/);
  assert.match(provider, /completeLocalOrder/);
  assert.match(provider, /clearLocalCart/);
  assert.doesNotMatch(provider, /fetch\s*\(|axios|XMLHttpRequest/);
});
