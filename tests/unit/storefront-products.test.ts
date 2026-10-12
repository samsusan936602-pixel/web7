import assert from "node:assert/strict";
import test from "node:test";
import { products } from "../../src/data/catalog.generated.ts";
import { previewProducts } from "../../src/data/catalog.preview.generated.ts";
import { getStorefrontProducts } from "../../src/commerce/catalog/storefront-products.ts";

test("the storefront omits the retired Malibu Blush product without altering strict catalog data", () => {
  const hiddenHandle = "limited-edition-the-carousel-fountain-pen-malibu-blush";
  const hiddenSourceUrl = `https://ferriswheelpress.com/products/${hiddenHandle}`;
  const storefrontProducts = getStorefrontProducts(products, previewProducts);

  assert.ok(products.some((product) => product.handle === hiddenHandle));
  assert.ok(previewProducts.some((product) => product.sourceProductUrl === hiddenSourceUrl));
  assert.ok(
    storefrontProducts.every(
      (product) =>
        (!("handle" in product) || product.handle !== hiddenHandle) &&
        product.sourceProductUrl !== hiddenSourceUrl,
    ),
  );
  assert.equal(storefrontProducts.length, products.length + previewProducts.length - 2);
});
