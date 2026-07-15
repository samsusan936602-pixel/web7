import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const homePagePath = path.join(process.cwd(), "src/components/home-page.tsx");

async function localPreviewCardSource() {
  const source = await readFile(homePagePath, "utf8");
  const start = source.indexOf("export function LocalPreviewProductCard");
  const end = source.indexOf("export function HomePage", start);
  assert.notEqual(start, -1, "the home page must export a preview-specific card");
  assert.notEqual(end, -1, "the preview card must be isolated from the home page");
  return { source, card: source.slice(start, end) };
}

test("local catalog cards render a plain price without a bag control", async () => {
  const { card } = await localPreviewCardSource();

  assert.match(card, /<strong>\{formatPrice\(product\.price, product\.currency\)\}<\/strong>/);
  assert.match(card, /View source/);
  assert.match(card, /target="_blank" rel="noreferrer"/);
  assert.doesNotMatch(card, /Source details are being verified|Indicative price|Estimated preview price/);
  assert.doesNotMatch(card, /\b(ProductCard|addToCart|addVariant|add-button|useCart)\b/);
});

test("active-category results combine audited and local preview records", async () => {
  const { source } = await localPreviewCardSource();

  assert.match(source, /\[\.\.\.products, \.\.\.previewProducts\]/);
  assert.match(source, /LocalPreviewProductCard product=\{product\}/);
});

test("home-page presentation uses neutral unavailable-state language", async () => {
  const { source } = await localPreviewCardSource();

  assert.doesNotMatch(source, /No preview products|local preview|review build|Newsletter preview/i);
  assert.match(source, /Shipping, checkout, payment, and support are unavailable\./);
  assert.match(source, /Signup is unavailable\./);
});
