import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { discoverProductUrls } from "./discover.mjs";

const source = { host: "example.com", collection: "/collections/all", productPrefix: "/products/" };
const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const robotsText = "User-agent: TestBot\nAllow: /collections/\nAllow: /products/";
const discover = (options) => discoverProductUrls({ robotsText, userAgent: "TestBot", ...options });

test("canonicalizes and deduplicates products while filtering other hosts", async () => {
  const pages = new Map([
    ["https://example.com/collections/all", await fixture("collection-page-1.html")],
    ["https://example.com/collections/all?page=2", await fixture("collection-page-2.html")]
  ]);
  const fetched = [];
  const result = await discover({ source, fetchPage: async (url) => { fetched.push(url); return pages.get(url); } });
  assert.deepEqual(result.productUrls, [
    "https://example.com/products/amber-ink",
    "https://example.com/products/blue-ink"
  ]);
  assert.deepEqual(fetched, ["https://example.com/collections/all", "https://example.com/collections/all?page=2"]);
});

test("discovers bounded public JSON-LD ItemList product URLs from the current collection shape", async () => {
  const html = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'ItemList',
    itemListElement: [{ '@type': 'ListItem', position: 1, url: 'https://example.com/products/a' },
      { '@type': 'ListItem', position: 2, url: 'https://example.com/products/b' }] })}</script>`;
  const result = await discoverProductUrls({ source, robotsText: 'User-agent: *\nAllow: /', userAgent: 'crawler',
    fetchPage: async () => html });
  assert.deepEqual(result.productUrls, ['https://example.com/products/a', 'https://example.com/products/b']);
});

test("terminates a pagination loop and returns a deterministic checkpoint", async () => {
  const pages = [await fixture("collection-page-1.html"), await fixture("collection-page-2.html")];
  let calls = 0;
  const result = await discover({ source, fetchPage: async () => pages[calls++] });
  assert.equal(calls, 2);
  assert.deepEqual(result.checkpoint, {
    visitedPages: ["https://example.com/collections/all", "https://example.com/collections/all?page=2"],
    productUrls: ["https://example.com/products/amber-ink", "https://example.com/products/blue-ink"]
  });
});

test("resumes from a checkpoint without refetching completed pages", async () => {
  const original = { visitedPages: ["https://example.com/collections/all"], productUrls: ["https://example.com/products/blue-ink"],
    nextPage: "https://example.com/collections/all?page=2" };
  const fetched = [];
  const result = await discover({ source, checkpoint: original,
    fetchPage: async (url) => { fetched.push(url); return fixture("collection-page-2.html"); } });
  assert.deepEqual(fetched, ["https://example.com/collections/all?page=2"]);
  assert.deepEqual(result.productUrls, ["https://example.com/products/amber-ink", "https://example.com/products/blue-ink"]);
  assert.deepEqual(original.visitedPages, ["https://example.com/collections/all"]);
});

test("rejects missing robots input before fetching", async () => {
  let calls = 0;
  await assert.rejects(discoverProductUrls({ source, userAgent: "TestBot", fetchPage: async () => { calls++; } }), /robots/i);
  await assert.rejects(discoverProductUrls({ source, robotsText, fetchPage: async () => { calls++; } }), /user agent/i);
  assert.equal(calls, 0);
});

test("checks robots for the initial collection and every pagination target", async () => {
  let calls = 0;
  const deniedPagination = "User-agent: TestBot\nAllow: /collections/all$\nDisallow: /collections/all?";
  await assert.rejects(discoverProductUrls({ source, robotsText: deniedPagination, userAgent: "TestBot",
    fetchPage: async () => { calls++; return fixture("collection-page-1.html"); } }), /robots.*pagination/i);
  assert.equal(calls, 1);

  calls = 0;
  await assert.rejects(discoverProductUrls({ source, robotsText: "User-agent: TestBot\nDisallow: /collections/", userAgent: "TestBot",
    fetchPage: async () => { calls++; } }), /robots.*collection/i);
  assert.equal(calls, 0);
});

test("rejects malicious checkpoint URLs before fetching or accepting state", async () => {
  for (const checkpoint of [
    { nextPage: "https://evil.example/collections/all", visitedPages: [], productUrls: [] },
    { nextPage: "https://example.com/private", visitedPages: [], productUrls: [] },
    { visitedPages: ["https://evil.example/collections/all"], productUrls: [] },
    { visitedPages: [], productUrls: ["https://evil.example/products/a"] },
    { visitedPages: [], products: ["https://evil.example/products/a"] }
  ]) {
    let calls = 0;
    await assert.rejects(discover({ source, checkpoint, fetchPage: async () => { calls++; } }), /allowlisted|checkpoint/i);
    assert.equal(calls, 0);
  }
});

test("revalidates completed checkpoint pages and products against current robots policy", async () => {
  const completed = {
    visitedPages: ["https://example.com/collections/all"],
    productUrls: ["https://example.com/products/blue-ink"]
  };
  let calls = 0;
  await assert.rejects(discoverProductUrls({ source, checkpoint: completed, userAgent: "TestBot",
    robotsText: "User-agent: TestBot\nAllow: /collections/\nDisallow: /products/",
    fetchPage: async () => { calls++; } }), /robots.*checkpoint product/i);
  assert.equal(calls, 0);

  await assert.rejects(discoverProductUrls({ source, checkpoint: completed, userAgent: "TestBot",
    robotsText: "User-agent: TestBot\nDisallow: /collections/\nAllow: /products/",
    fetchPage: async () => { calls++; } }), /robots.*checkpoint page/i);
  assert.equal(calls, 0);
});

test("revalidates a checkpoint product query before canonicalizing it", async () => {
  const checkpoint = { visitedPages: [], productUrls: ["https://example.com/products/blue-ink?private=1"] };
  let calls = 0;
  await assert.rejects(discoverProductUrls({ source, checkpoint, userAgent: "TestBot",
    robotsText: "User-agent: TestBot\nAllow: /products/\nDisallow: /products/blue-ink?private=",
    fetchPage: async () => { calls++; } }), /robots.*checkpoint product/i);
  assert.equal(calls, 0);
});
