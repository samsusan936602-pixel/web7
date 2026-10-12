import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const sourceFiles = [
  "src/app/layout.tsx",
  "src/app/policies/[slug]/page.tsx",
  "src/app/products/[handle]/page.tsx",
  "src/app/products/local/[source]/[id]/page.tsx",
  "src/components/home-page.tsx",
  "src/components/local-product-detail.tsx",
  "src/components/product-detail.tsx",
  "src/data/policies.ts",
];

test("customer-facing brand and business identity use COBR FORTEX without tax identifiers", async () => {
  const sources = await Promise.all(sourceFiles.map((file) => readFile(path.join(process.cwd(), file), "utf8")));
  const [layout, policyPage, productPage, localProductPage, homePage, localProductDetail, productDetail, policies] = sources;
  const customerSources = [layout, policyPage, productPage, localProductPage, homePage, localProductDetail, productDetail, policies].join("\n");

  for (const source of [layout, policyPage, productPage, localProductPage, homePage, localProductDetail, productDetail, policies]) {
    assert.match(source, /COBR FORTEX/);
    assert.doesNotMatch(source, /SLOW PAPER/);
  }

  assert.match(homePage, /Business identity/);
  assert.match(homePage, /COBR FORTEX INC/);
  assert.match(homePage, /Beverly Hills, CA/);
  assert.match(homePage, /854-302-1357/);
  assert.match(homePage, /\/policies\/business-information/);
  assert.match(homePage, /\["privacy", "terms", "cookies"\]/);
  assert.doesNotMatch(homePage, /\["privacy", "terms", "cookies", "business-information"\]/);
  assert.match(policies, /slug: "business-information"/);
  assert.match(policies, /910 S Oakhurst Dr STE 300/);
  assert.match(policies, /Beverly Hills, CA 90212/);

  assert.doesNotMatch(customerSources, /42-3264740|B20260287535|Tax ID|\bEIN\b|Tax Exempt/i);
});
