import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const root = process.cwd();

async function source(relativePath: string) {
  return readFile(path.join(root, relativePath), "utf8");
}

test("header actions lead to the local search and account routes", async () => {
  const homePage = await source("src/components/home-page.tsx");

  assert.match(homePage, /<Link className="icon-button" href="\/search" aria-label="Search">/);
  assert.match(homePage, /<Link className="icon-button" href="\/account" aria-label="Account">/);
});

test("search route provides a product search field and results state", async () => {
  const [route, page] = await Promise.all([
    source("src/app/search/page.tsx"),
    source("src/components/search-page.tsx"),
  ]);

  assert.match(route, /import \{ SearchPage \} from "@\/components\/search-page"/);
  assert.match(route, /<SearchPage\s*\/>/);
  assert.match(page, /placeholder="Search products"/);
  assert.match(page, /Search results/);
  assert.match(page, /No products match/);
});

test("account route exposes local sign-in and registration without server claims", async () => {
  const [route, page] = await Promise.all([
    source("src/app/account/page.tsx"),
    source("src/components/account-page.tsx"),
  ]);

  assert.match(route, /import \{ AccountPage \} from "@\/components\/account-page"/);
  assert.match(route, /<AccountPage\s*\/>/);
  assert.match(page, /Sign in/);
  assert.match(page, /Create account/);
  assert.match(page, /This is a local demo/);
  assert.match(page, /No account is created on a server/);
  assert.doesNotMatch(page, /fetch\s*\(|axios|XMLHttpRequest/);
});

test("checkout cannot claim payment success without a gateway", async () => {
  const checkout = await source("src/components/checkout-page.tsx");

  assert.match(checkout, /Credit or debit card — not yet available/);
  assert.match(checkout, /No real payment is collected or submitted\./);
  assert.doesNotMatch(checkout, /Simulated payment complete|completeLocalOrder/);
  assert.match(checkout, /type="submit" disabled/);
  assert.doesNotMatch(checkout, /card number|CVC|CVV|expiry|expiration/i);
});

test("utility flows have scoped responsive styles", async () => {
  const styles = await source("src/app/globals.css");

  assert.match(styles, /\.utility-page/);
  assert.match(styles, /\.account-card/);
  assert.match(styles, /@media \(max-width: 760px\)[\s\S]*\.utility-layout/);
});
