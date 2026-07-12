import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { loadSourceRegistry, resolveAllowedUrl } from "./source-registry.mjs";

const registryPath = fileURLToPath(
  new URL("../../../data/catalog/crawler-sources.json", import.meta.url),
);

test("loads the configured Ferris Wheel Press collection", async () => {
  const registry = await loadSourceRegistry(registryPath);
  assert.deepEqual(registry.sources, [
    {
      host: "ferriswheelpress.com",
      robots: "/robots.txt",
      collection: "/collections/all",
      productPrefix: "/products/",
      delay: 750,
      concurrency: 1,
      genericFallback: true,
    },
  ]);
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
