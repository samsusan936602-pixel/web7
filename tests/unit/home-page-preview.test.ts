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

test("generated product cards show stock status and add their local selection to the bag", async () => {
  const { card } = await localPreviewCardSource();

  assert.match(card, /<strong>\{formatPrice\(product\.price, product\.currency\)\}<\/strong>/);
  assert.match(card, /data-stock-status=\{product\.stockStatus\}/);
  assert.match(card, /<span className="stock-chip">[\s\S]*product\.stockStatus[\s\S]*<\/span>/);
  assert.match(card, /addVariant\(product\.localVariantId, trigger\)/);
  assert.match(card, /<button className="add-button" type="button" onClick=\{addToBag\}>[\s\S]*Add to bag[\s\S]*<\/button>/);
  assert.match(card, /\/products\/local\/\$\{product\.source\}\/\$\{product\.id\}/);
  assert.doesNotMatch(card, /View source/);
  assert.doesNotMatch(card, /target="_blank"/);
  assert.doesNotMatch(card, /sourceProductUrl/);
  assert.doesNotMatch(card, /Source details are being verified|Indicative price|Estimated preview price/);
});

test("active-category results combine audited and local preview records", async () => {
  const { source } = await localPreviewCardSource();

  assert.match(source, /getStorefrontProducts\(products, previewProducts\)/);
  assert.match(source, /LocalPreviewProductCard product=\{product\}/);
});

test("category navigation is a text-only index without a horizontal scroll rail", async () => {
  const { source } = await localPreviewCardSource();
  const dockStart = source.indexOf('<section className="category-dock"');
  const dockEnd = source.indexOf("</section>", dockStart);
  const dock = source.slice(dockStart, dockEnd);

  assert.match(dock, /storefrontCategories\.map/);
  assert.match(dock, /aria-pressed=\{activeCategory === category\}/);
  assert.match(dock, /onClick=\{\(\) => setActiveCategory\(category\)\}/);
  assert.match(dock, /<span>\{category\}<\/span>/);
  assert.doesNotMatch(dock, /<Icon /);
  assert.doesNotMatch(dock, /categoryIcon\(category\)/);
});

test("the home page uses one compact editorial rail after the catalog", async () => {
  const { source } = await localPreviewCardSource();

  assert.match(source, /<motion\.section className="editorial-rail"[\s\S]*id="letters"/);
  assert.match(source, /id="journaling"/);
  assert.match(source, /id="kits"/);
  assert.match(source, /className="editorial-rail-assurances"/);
  for (const assurance of ["Privacy by design", "Honest store status", "Source-backed product facts"]) {
    assert.match(source, new RegExp(assurance));
  }

  for (const retiredStructure of [
    'className="letters-section"',
    'className="kit-section"',
    'className="journaling-section"',
    'className="trust-section"',
    'className="journal-grid"',
    'className="kit-builder"',
  ]) {
    assert.doesNotMatch(source, new RegExp(retiredStructure));
  }
});

test("home-page status describes browser-local checkout without promising payment or shipping", async () => {
  const { source } = await localPreviewCardSource();

  assert.doesNotMatch(source, /No preview products|local preview|review build|Newsletter preview/i);
  assert.match(source, /Browser-local order records only\. Payment and shipping are unavailable\./);
  assert.doesNotMatch(source, /Shipping, checkout, payment, and support are unavailable\./);
  assert.doesNotMatch(source, /No checkout, payment, shipping, newsletter, or customer support is active\./);
  assert.match(source, /Signup is unavailable\./);
});

test("the footer mirrors the primary shop navigation instead of using status copy", async () => {
  const { source } = await localPreviewCardSource();

  const storeNavigationStart = source.indexOf('<nav className="footer-links" aria-label="Store navigation">');
  const customerCareStart = source.indexOf('<div className="footer-links" aria-label="Customer care policies">');
  const storeNavigation = source.slice(storeNavigationStart, customerCareStart);
  const customerCare = source.slice(customerCareStart, source.indexOf('<div className="footer-links" aria-label="Legal policies">', customerCareStart));

  assert.match(storeNavigation, /<p className="footer-heading">Store<\/p>/);
  assert.match(storeNavigation, /<a href="#shop">Shop<\/a>/);
  assert.match(storeNavigation, /<a href="#letters">Letters<\/a>/);
  assert.match(storeNavigation, /<a href="#journaling">Journaling<\/a>/);
  assert.match(storeNavigation, /<a href="#kits">Ritual<\/a>/);
  assert.doesNotMatch(storeNavigation, /Store status|Browser-local order records/);
  assert.match(customerCare, /className="footer-support" href="mailto:support@cobrfortex\.com"/);
  assert.match(customerCare, /Email support/);
  assert.match(customerCare, /support@cobrfortex\.com/);
});

test("the footer shows a seven-day returns assurance and five presentational payment marks", async () => {
  const { source } = await localPreviewCardSource();

  assert.match(source, /7-day returns/);
  assert.match(source, /Payment methods/);
  assert.match(source, /Payment options will be enabled when checkout goes live\./);
  for (const label of ["Visa", "Mastercard", "American Express", "PayPal", "Apple Pay"]) {
    assert.match(source, new RegExp(`label: "${label}"`));
    assert.match(source, new RegExp(`aria-label=\\{label\\}`));
  }
  assert.match(source, /&copy; 2026 COBR FORTEX\. All rights reserved\./);
  assert.doesNotMatch(source, /certified|registered company|verified business|business registration/i);
  assert.doesNotMatch(source, /stripe|checkout session|payment intent|payment-provider/i);
});
