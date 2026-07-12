import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { discoverProductUrls } from "./discover.mjs";

const source = { host: "example.com", collection: "/collections/all", productPrefix: "/products/" };
const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("canonicalizes and deduplicates products while filtering other hosts", async () => {
  const pages = new Map([
    ["https://example.com/collections/all", await fixture("collection-page-1.html")],
    ["https://example.com/collections/all?page=2", await fixture("collection-page-2.html")]
  ]);
  const fetched = [];
  const result = await discoverProductUrls({ source, fetchPage: async (url) => { fetched.push(url); return pages.get(url); } });
  assert.deepEqual(result.productUrls, [
    "https://example.com/products/amber-ink",
    "https://example.com/products/blue-ink"
  ]);
  assert.deepEqual(fetched, ["https://example.com/collections/all", "https://example.com/collections/all?page=2"]);
});

test("terminates a pagination loop and returns a deterministic checkpoint", async () => {
  const pages = [await fixture("collection-page-1.html"), await fixture("collection-page-2.html")];
  let calls = 0;
  const result = await discoverProductUrls({ source, fetchPage: async () => pages[calls++] });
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
  const result = await discoverProductUrls({ source, checkpoint: original,
    fetchPage: async (url) => { fetched.push(url); return fixture("collection-page-2.html"); } });
  assert.deepEqual(fetched, ["https://example.com/collections/all?page=2"]);
  assert.deepEqual(result.productUrls, ["https://example.com/products/amber-ink", "https://example.com/products/blue-ink"]);
  assert.deepEqual(original.visitedPages, ["https://example.com/collections/all"]);
});
