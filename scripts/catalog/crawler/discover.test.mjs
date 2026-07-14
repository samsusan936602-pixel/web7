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

test("canonicalizes only exact collection-scoped product aliases and deduplicates direct links", async () => {
  const html = [
    '<a href="/products/alpha">direct</a>',
    '<a href="/collections/all/products/alpha">duplicate alias</a>',
    '<a href="/collections/all/products/bravo">valid alias</a>',
    '<a href="/collections/other/products/wrong">other collection</a>',
    '<a href="/collections/all/products/nested/extra">extra segment</a>',
    '<a href="https://user@example.com/collections/all/products/credentialed">credentials</a>',
    '<a href="/collections/all/products/fragmented#details">fragment</a>',
    '<a href="/collections/all/products/queried?private=1">query</a>',
    '<a href="/collections/all/products/single%2Fslash">single encoded slash</a>',
    '<a href="/collections/all/products/double%252Fslash">double encoded slash</a>',
    '<a href="/collections/all/products/single%5Cbackslash">single encoded backslash</a>',
    '<a href="/collections/all/products/double%255Cbackslash">double encoded backslash</a>',
    '<a href="/collections/all/products/mixed%25255Cseparator">mixed encoded separator</a>',
    '<a href="/collections/all/products/encoded%2520space">recursively encoded whitespace</a>',
    '<a href="/collections/all/products/c1%C2%85control">decoded C1 control</a>',
    '<a href="/collections/all/products/zero%E2%80%8Bwidth">decoded formatting character</a>',
  ].join("");
  const result = await discover({ source, fetchPage: async () => html });
  assert.deepEqual(result.productUrls, [
    "https://example.com/products/alpha",
    "https://example.com/products/bravo",
  ]);
});

test("rejects unsafe direct product handles while preserving exact safe direct URLs", async () => {
  const html = [
    '<a href="/products/safe-unicode-%E4%B8%87%E5%B9%B4%E7%AC%94">safe Unicode</a>',
    '<a href="/products/single%2Fslash">single encoded slash</a>',
    '<a href="/products/double%252Fslash">double encoded slash</a>',
    '<a href="/products/single%5Cbackslash">single encoded backslash</a>',
    '<a href="/products/double%255Cbackslash">double encoded backslash</a>',
    '<a href="/products/mixed%25255Cseparator">mixed encoded separator</a>',
    '<a href="/products/encoded%2520space">recursively encoded whitespace</a>',
    '<a href="/products/c1%C2%85control">decoded C1 control</a>',
    '<a href="/products/zero%E2%80%8Bwidth">decoded formatting character</a>',
    '<a href="/products/dot">ordinary handle</a>',
  ].join("");
  const result = await discover({ source, fetchPage: async () => html });
  assert.deepEqual(result.productUrls, [
    "https://example.com/products/dot",
    "https://example.com/products/safe-unicode-%E4%B8%87%E5%B9%B4%E7%AC%94",
  ]);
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

test("follows only the next numbered Shopify cursor supplied by the page", async () => {
  const cursorSource = { ...source, pagination: { mode: "shopify-cursor",
    queryKeys: ["page", "phcursor"], maxPages: 14, requireCursorAfterPageOne: true } };
  const pages = new Map([
    ["https://example.com/collections/all", await fixture("ferris-cursor-page-1.html")],
    ["https://example.com/collections/all?page=2&phcursor=eyJhbGciOiJIUzI1NiJ9.page2.signature", await fixture("ferris-cursor-page-2.html")],
    ["https://example.com/collections/all?page=3&phcursor=eyJhbGciOiJIUzI1NiJ9.page3.signature", '<a href="/products/charlie">C</a>']
  ]);
  const fetched = [];
  const result = await discover({ source: cursorSource,
    fetchPage: async (url) => { fetched.push(url); return pages.get(url); } });
  assert.deepEqual(result.productUrls, ["https://example.com/products/alpha",
    "https://example.com/products/bravo", "https://example.com/products/charlie"]);
  assert.deepEqual(fetched, [...pages.keys()]);
});

test("follows the current bounded Ferris numbered pagination without a cursor", async () => {
  const numberedSource = { ...source, pagination: { mode: "page",
    queryKeys: ["page"], maxPages: 17, requireCursorAfterPageOne: false } };
  const pages = new Map([
    ["https://example.com/collections/all", await fixture("ferris-numbered-page-1.html")],
    ["https://example.com/collections/all?page=2", await fixture("ferris-numbered-page-2.html")],
  ]);
  const fetched = [];
  const result = await discover({ source: numberedSource,
    fetchPage: async (url) => { fetched.push(url); return pages.get(url); } });
  assert.deepEqual(result.productUrls, ["https://example.com/products/alpha", "https://example.com/products/bravo"]);
  assert.deepEqual(fetched, [...pages.keys()]);
});

test("fails closed before fetching when the pagination mode is unsupported", async () => {
  const unsupportedSource = { ...source, pagination: { mode: "offset",
    queryKeys: ["page", "phcursor"], maxPages: 14, requireCursorAfterPageOne: true } };
  let calls = 0;
  await assert.rejects(discover({ source: unsupportedSource,
    fetchPage: async () => { calls++; return fixture("ferris-cursor-page-1.html"); } }),
  /unsupported pagination mode: offset/i);
  assert.equal(calls, 0);
});

test("rejects malformed, excessive, and non-sequential Shopify cursor targets", async (t) => {
  const cursorSource = { ...source, pagination: { mode: "shopify-cursor",
    queryKeys: ["page", "phcursor"], maxPages: 14, requireCursorAfterPageOne: true } };
  const cursor = "a".repeat(2049);
  const cases = [
    ["an extra query key", "/collections/all?page=2&phcursor=valid&sort_by=title"],
    ["a duplicate page key", "/collections/all?page=2&page=2&phcursor=valid"],
    ["an oversized cursor", `/collections/all?page=2&phcursor=${cursor}`],
    ["page zero", "/collections/all?page=0&phcursor=valid"],
    ["a page above maxPages", "/collections/all?page=15&phcursor=valid"],
    ["a direct page jump", "/collections/all?page=3&phcursor=valid"]
  ];
  for (const [name, target] of cases) await t.test(name, async () => {
    const fetched = [];
    await discover({ source: cursorSource, fetchPage: async (url) => {
      fetched.push(url);
      return `<a href="${target.replaceAll("&", "&amp;")}">candidate</a>`;
    } });
    assert.deepEqual(fetched, ["https://example.com/collections/all"]);
  });
});

test("checks robots before fetching a validated Shopify cursor target", async () => {
  const cursorSource = { ...source, pagination: { mode: "shopify-cursor",
    queryKeys: ["page", "phcursor"], maxPages: 14, requireCursorAfterPageOne: true } };
  let calls = 0;
  const deniedCursor = "User-agent: TestBot\nAllow: /collections/all$\nDisallow: /collections/all?";
  await assert.rejects(discoverProductUrls({ source: cursorSource, robotsText: deniedCursor, userAgent: "TestBot",
    fetchPage: async () => { calls++; return fixture("ferris-cursor-page-1.html"); } }), /robots.*pagination/i);
  assert.equal(calls, 1);
});

test("stores the validated next cursor only when a product limit stops traversal early", async () => {
  const cursorSource = { ...source, pagination: { mode: "shopify-cursor",
    queryKeys: ["page", "phcursor"], maxPages: 14, requireCursorAfterPageOne: true } };
  let calls = 0;
  const result = await discover({ source: cursorSource, productLimit: 1,
    fetchPage: async () => { calls++; return fixture("ferris-cursor-page-1.html"); } });
  assert.equal(calls, 1);
  assert.equal(result.checkpoint.nextPage,
    "https://example.com/collections/all?page=2&phcursor=eyJhbGciOiJIUzI1NiJ9.page2.signature");
});

test("does not checkpoint a next cursor that loop protection has already visited", async () => {
  const cursorSource = { ...source, pagination: { mode: "shopify-cursor",
    queryKeys: ["page", "phcursor"], maxPages: 14, requireCursorAfterPageOne: true } };
  const nextPage = "https://example.com/collections/all?page=2&phcursor=eyJhbGciOiJIUzI1NiJ9.page2.signature";
  const result = await discover({ source: cursorSource, productLimit: 1,
    checkpoint: { visitedPages: [nextPage], productUrls: [] },
    fetchPage: async () => fixture("ferris-cursor-page-1.html") });
  assert.equal(result.checkpoint.nextPage, undefined);
});
