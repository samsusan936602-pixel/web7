import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { storefrontCategories } from "../../src/commerce/catalog/storefront-categories.ts";
import { products } from "../../src/data/catalog.generated.ts";
import { previewProducts } from "../../src/data/catalog.preview.generated.ts";

test("the storefront exposes exactly eight ordered category tabs", () => {
  assert.equal(storefrontCategories.length, 8);
  assert.equal(new Set(storefrontCategories).size, 8);
  assert.ok(storefrontCategories.includes("Stickers & Stamps"));
  assert.ok(storefrontCategories.includes("Washi Tape"));
  assert.ok(!storefrontCategories.includes("Refills & Converters"));
  assert.ok(!storefrontCategories.includes("Gift Sets"));
});

test("every rendered product belongs to a storefront category tab", () => {
  const tabs = new Set<string>(storefrontCategories);
  for (const product of products) {
    assert.ok(tabs.has(product.category), `audited product ${product.id} category ${product.category} must have a tab`);
  }
  for (const product of previewProducts) {
    assert.ok(tabs.has(product.category), `generated product ${product.id} category ${product.category} must have a tab`);
  }
});

test("the home page renders tabs from the storefront category list", async () => {
  const source = await readFile(path.join(process.cwd(), "src/components/home-page.tsx"), "utf8");
  assert.match(source, /storefrontCategories/);
  assert.match(source, /\{storefrontCategories\.map\(\(category\) => \{/);
  assert.doesNotMatch(source, /import \{ categories, products \} from "@\/data\/catalog"/);
});
