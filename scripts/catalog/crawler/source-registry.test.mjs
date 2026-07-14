import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { loadSourceRegistry, resolveAllowedUrl } from "./source-registry.mjs";
import * as registryModule from "./source-registry.mjs";

const registryPath = fileURLToPath(
  new URL("../../../data/catalog/crawler-sources.json", import.meta.url),
);

test("loads the configured Ferris Wheel Press collection", async () => {
  const registry = await loadSourceRegistry(registryPath);
  assert.deepEqual(registry.sources, [
    {
      id: "ferris-wheel-press",
      host: "ferriswheelpress.com",
      sourceType: "retail",
      adapter: "ferris-wheel-press",
      robots: "/robots.txt",
      collection: "/collections/all",
      productPrefix: "/products/",
      delay: 750,
      concurrency: 1,
      genericFallback: true,
      discoveryVersion: 2,
      completionPolicy: "complete-catalog",
      pagination: {
        mode: "shopify-cursor",
        queryKeys: ["page", "phcursor"],
        maxPages: 14,
        requireCursorAfterPageOne: true,
      },
      media: [
        { host: "cdn.shopify.com", pathPrefix: "/s/files/" },
        { host: "ferriswheelpress.com", pathPrefix: "/cdn/shop/files/" },
        { host: "ferriswheelpress.com", pathPrefix: "/cdn/shop/products/" },
      ],
    },
    {
      id: "atlas-stationers",
      host: "www.atlasstationers.com",
      sourceType: "retail",
      adapter: "shopify-retailer",
      robots: "/robots.txt",
      collection: "/collections/all",
      productPrefix: "/products/",
      delay: 1000,
      concurrency: 1,
      genericFallback: true,
      discoveryVersion: 1,
      completionPolicy: "target-bounded",
      pagination: {
        mode: "page",
        queryKeys: ["page"],
        maxPages: 276,
        requireCursorAfterPageOne: false,
      },
      media: [
        { host: "cdn.shopify.com", pathPrefix: "/s/files/" },
        { host: "www.atlasstationers.com", pathPrefix: "/cdn/shop/files/" },
        { host: "www.atlasstationers.com", pathPrefix: "/cdn/shop/products/" },
      ],
    },
    {
      id: "truphae",
      host: "www.truphaeinc.com",
      sourceType: "retail",
      adapter: "shopify-retailer",
      robots: "/robots.txt",
      collection: "/collections/all",
      productPrefix: "/products/",
      delay: 1000,
      concurrency: 1,
      genericFallback: true,
      discoveryVersion: 1,
      completionPolicy: "target-bounded",
      pagination: {
        mode: "page",
        queryKeys: ["page"],
        maxPages: 108,
        requireCursorAfterPageOne: false,
      },
      media: [
        { host: "cdn.shopify.com", pathPrefix: "/s/files/" },
        { host: "www.truphaeinc.com", pathPrefix: "/cdn/shop/files/" },
        { host: "www.truphaeinc.com", pathPrefix: "/cdn/shop/products/" },
      ],
    },
  ]);
});

test("rejects unsafe discovery policies and accepts all reviewed source types", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-source-policy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, "sources.json");
  const source = {
    id: "example", host: "example.com", sourceType: "official", adapter: "example",
    robots: "/robots.txt", collection: "/collections/all", productPrefix: "/products/",
    delay: 750, concurrency: 1, genericFallback: true, discoveryVersion: 1,
    completionPolicy: "complete-catalog",
    pagination: { mode: "page", queryKeys: ["page"], maxPages: 1, requireCursorAfterPageOne: false },
    media: [{ host: "cdn.example.com", pathPrefix: "/files/" }],
  };
  for (const sourceType of ["official", "retail", "aggregator", "archive"]) {
    await writeFile(file, JSON.stringify({ sources: [{ ...source, sourceType }] }));
    assert.equal((await loadSourceRegistry(file)).sources[0].sourceType, sourceType);
  }
  for (const mutate of [
    (value) => { value.extra = true; },
    (value) => { value.pagination.extra = true; },
    (value) => { value.pagination.queryKeys = ["page", "page"]; },
    (value) => { value.pagination.maxPages = 0; },
    (value) => { value.pagination.maxPages = 1001; },
    (value) => { value.delay = 749; },
    (value) => { value.sourceType = "marketplace"; },
  ]) {
    const invalid = structuredClone(source);
    mutate(invalid);
    await writeFile(file, JSON.stringify({ sources: [invalid] }));
    await assert.rejects(loadSourceRegistry(file), /source|policy|record|query|maxPages|delay|type/i);
  }
});

test("labels the reviewed source as retail and binds its source adapter", async () => {
  const { sources: [source] } = await loadSourceRegistry(registryPath);
  assert.equal(source.sourceType, "retail");
  assert.equal(source.adapter, "ferris-wheel-press");
});

test("creates a minimal deterministic reviewed source-policy snapshot", async () => {
  assert.equal(typeof registryModule.createSourcePolicySnapshot, "function");
  const registry = await loadSourceRegistry(registryPath);
  assert.deepEqual(registryModule.createSourcePolicySnapshot(registry), {
    schemaVersion: 1,
    sources: [
      { id: "atlas-stationers", adapter: "shopify-retailer", sourceType: "retail", host: "www.atlasstationers.com" },
      { id: "ferris-wheel-press", adapter: "ferris-wheel-press", sourceType: "retail", host: "ferriswheelpress.com" },
      { id: "truphae", adapter: "shopify-retailer", sourceType: "retail", host: "www.truphaeinc.com" },
    ]
  });
});

test("source-policy snapshots reject inherited registry metadata", () => {
  const inherited = Object.create({ id: "archive", adapter: "archive", sourceType: "retail", host: "archive.example" });
  assert.throws(() => registryModule.createSourcePolicySnapshot({ sources: [inherited] }), /plain|own|metadata|record/i);
});

test("source-policy snapshots reject a top-level accessor without invoking it", () => {
  let reads = 0;
  const registry = {};
  Object.defineProperty(registry, "sources", { enumerable: true, get() { reads++; return []; } });
  assert.throws(() => registryModule.createSourcePolicySnapshot(registry), /plain|own|data|accessor|record/i);
  assert.equal(reads, 0);
});

test("accepts the configured collection and same-host product paths", async () => {
  const { sources: [source] } = await loadSourceRegistry(registryPath);
  assert.equal(resolveAllowedUrl("https://ferriswheelpress.com/collections/all", source).href,
    "https://ferriswheelpress.com/collections/all");
  assert.equal(resolveAllowedUrl("https://ferriswheelpress.com/products/blue-ink", source).href,
    "https://ferriswheelpress.com/products/blue-ink");
  assert.equal(resolveAllowedUrl("https://ferriswheelpress.com/robots.txt", source).pathname, "/robots.txt");
});

test("rejects unknown and lookalike hosts", async () => {
  const { sources: [source] } = await loadSourceRegistry(registryPath);
  assert.throws(() => resolveAllowedUrl("https://example.com/products/blue-ink", source));
  assert.throws(() => resolveAllowedUrl("https://shop.ferriswheelpress.com/products/blue-ink", source));
});

test("normalizes HTTP to HTTPS only on the configured host", async () => {
  const { sources: [source] } = await loadSourceRegistry(registryPath);
  assert.equal(resolveAllowedUrl("http://ferriswheelpress.com/products/blue-ink", source).href,
    "https://ferriswheelpress.com/products/blue-ink");
  assert.throws(() => resolveAllowedUrl("http://example.com/products/blue-ink", source));
});

test("rejects credentials, fragments, and paths outside configured boundaries", async () => {
  const { sources: [source] } = await loadSourceRegistry(registryPath);
  assert.throws(() => resolveAllowedUrl("https://user:pass@ferriswheelpress.com/products/blue-ink", source));
  assert.throws(() => resolveAllowedUrl("https://ferriswheelpress.com/products/blue-ink#details", source));
  assert.throws(() => resolveAllowedUrl("https://ferriswheelpress.com/products-archive/blue-ink", source));
});

test("rejects a cross-host redirect target", async () => {
  const { sources: [source] } = await loadSourceRegistry(registryPath);
  const redirectLocation = new URL("https://example.com/products/blue-ink");
  assert.throws(() => resolveAllowedUrl(redirectLocation, source));
});

test("accepts only the reviewed Ferris media hosts and exact paths", async () => {
  const { sources: [source] } = await loadSourceRegistry(registryPath);
  assert.equal(typeof registryModule.resolveAllowedMediaUrl, "function");
  assert.equal(registryModule.resolveAllowedMediaUrl("https://cdn.shopify.com/s/files/1/0001/product.jpg?v=1", source.media).href,
    "https://cdn.shopify.com/s/files/1/0001/product.jpg?v=1");
  assert.equal(registryModule.resolveAllowedMediaUrl("https://ferriswheelpress.com/cdn/shop/files/product.jpg?v=1", source.media).href,
    "https://ferriswheelpress.com/cdn/shop/files/product.jpg?v=1");
  assert.equal(registryModule.resolveAllowedMediaUrl("https://ferriswheelpress.com/cdn/shop/products/product.jpg?v=1", source.media).href,
    "https://ferriswheelpress.com/cdn/shop/products/product.jpg?v=1");
  for (const value of [
    "https://cdn.shopify.com.evil.example/s/files/1/0001/product.jpg",
    "https://shopify.com/s/files/1/0001/product.jpg",
    "https://cdn.shopify.com/files/1/0001/product.jpg",
    "https://cdn.shopify.com/s/files-archive/product.jpg",
    "https://ferriswheelpress.com.evil.example/cdn/shop/files/product.jpg",
    "https://ferriswheelpress.com:444/cdn/shop/files/product.jpg",
    "https://ferriswheelpress.com/cdn/shop/files-archive/product.jpg",
    "https://ferriswheelpress.com/cdn/shop/products-archive/product.jpg",
    "https://ferriswheelpress.com/cdn/files/product.jpg"
  ]) assert.throws(() => registryModule.resolveAllowedMediaUrl(value, source.media), /media|policy|allowlist|path|host/i);
});
