import assert from "node:assert/strict";
import test from "node:test";
import {
  findProductByHandle,
  findProductById,
  findVariantByLocalId,
  getDefaultAvailableVariant,
  resolveProductVariant,
} from "../../src/commerce/catalog/queries.ts";
import { products } from "../../src/data/catalog.generated.ts";

test("resolves only real catalog products and local variants", () => {
  const product = findProductByHandle(
    "limited-edition-the-carousel-fountain-pen-malibu-blush",
  );

  assert.equal(product?.id, "sp-dw-0001");
  assert.equal(findProductById("sp-dw-0001"), product);
  assert.equal(findProductByHandle("invented-product"), undefined);
  assert.equal(findProductById("invented-product"), undefined);
  assert.equal(findProductByHandle("koi-lacquer-fountain-pen"), undefined);
  assert.equal(findVariantByLocalId(product!, "sp-dw-0001-f")?.available, false);
  assert.equal(findVariantByLocalId(product!, "sp-dw-0001-m")?.available, true);
  assert.equal(findVariantByLocalId(product!, "missing"), undefined);
  assert.equal(
    findVariantByLocalId(product!, "gid://shopify/ProductVariant/1"),
    undefined,
  );
});

test("generated catalog contains only the audited supplier product", () => {
  assert.equal(products.length, 1);
  assert.deepEqual(products.map(({ catalogStatus }) => catalogStatus), ["audited"]);
});

test("chooses the first available variant and never synthesizes a mapping", () => {
  const product = findProductById("sp-dw-0001")!;

  assert.equal(getDefaultAvailableVariant(product)?.id, "sp-dw-0001-m");
  assert.equal(resolveProductVariant("sp-dw-0001-m")?.product.id, product.id);
  assert.equal(resolveProductVariant("sp-dw-0001-f")?.variant.available, false);
  assert.equal(resolveProductVariant("missing"), undefined);
  assert.equal(resolveProductVariant("gid://shopify/ProductVariant/1"), undefined);
});
