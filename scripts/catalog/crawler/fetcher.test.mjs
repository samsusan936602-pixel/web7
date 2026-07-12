import assert from "node:assert/strict";
import test from "node:test";

import { createFetcher } from "./fetcher.mjs";

const source = { host: "example.com", collection: "/collections/all", productPrefix: "/products/" };
const response = (body = "ok", init = {}) => new Response(body, { status: 200, ...init });

test("runs only one active request and preserves queue order", async () => {
  let active = 0;
  let peak = 0;
  const releases = [];
  const fetcher = createFetcher({
    fetchImpl: async (url) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((resolve) => releases.push(resolve));
      active--;
      return response(url);
    }, delayMs: 0, maxAttempts: 3, maxBytes: 100, sleep: async () => {}
  });
  const first = fetcher("https://example.com/products/a", source);
  const second = fetcher("https://example.com/products/b", source);
  await new Promise(setImmediate);
  assert.equal(peak, 1);
  releases.shift()();
  await new Promise(setImmediate);
  assert.equal(peak, 1);
  releases.shift()();
  assert.deepEqual(await Promise.all([first, second]), ["https://example.com/products/a", "https://example.com/products/b"]);
});

test("applies one user agent and records timestamp path and status for every serialized request", async () => {
  const events = [];
  const times = [1000, 1750];
  const fetcher = createFetcher({ fetchImpl: async (url, init) => {
    assert.equal(init.headers.get("user-agent"), "SlowPaperCatalogCrawler/1.0");
    return response(url);
  }, delayMs: 750, maxAttempts: 1, maxBytes: 100, sleep: async () => {},
  userAgent: "SlowPaperCatalogCrawler/1.0", now: () => times.shift(), onRequest: (event) => events.push(event) });
  await fetcher("https://example.com/robots.txt", { ...source, robots: "/robots.txt" });
  await fetcher("https://example.com/collections/all", { ...source, robots: "/robots.txt" });
  assert.deepEqual(events, [
    { timestamp: 1000, path: "/robots.txt", status: 200, attempt: 1 },
    { timestamp: 1750, path: "/collections/all", status: 200, attempt: 1 },
  ]);
});

test("sleeps for the minimum delay between requests", async () => {
  const sleeps = [];
  const fetcher = createFetcher({ fetchImpl: async () => response(), delayMs: 750, maxAttempts: 3,
    maxBytes: 100, sleep: async (ms) => sleeps.push(ms) });
  await fetcher("https://example.com/products/a", source);
  await fetcher("https://example.com/products/b", source);
  assert.deepEqual(sleeps, [750]);
});

test("retries 429 and 503 with bounded backoff", async () => {
  const statuses = [429, 503, 200];
  const sleeps = [];
  const fetcher = createFetcher({ fetchImpl: async () => response("", { status: statuses.shift() }), delayMs: 10,
    maxAttempts: 3, maxBytes: 100, sleep: async (ms) => sleeps.push(ms) });
  assert.equal(await fetcher("https://example.com/products/a", source), "");
  assert.deepEqual(sleeps, [10, 20]);
});

test("does not retry 404", async () => {
  let calls = 0;
  const fetcher = createFetcher({ fetchImpl: async () => { calls++; return response("missing", { status: 404 }); },
    delayMs: 0, maxAttempts: 3, maxBytes: 100, sleep: async () => {} });
  await assert.rejects(fetcher("https://example.com/products/a", source), /404/);
  assert.equal(calls, 1);
});

test("aborts a request after the timeout", async () => {
  const fetcher = createFetcher({ fetchImpl: async (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
  }), delayMs: 0, maxAttempts: 1, maxBytes: 100, timeoutMs: 5, sleep: async () => {} });
  await assert.rejects(fetcher("https://example.com/products/a", source), /timed out/i);
});

test("rejects bodies over the byte limit", async () => {
  const fetcher = createFetcher({ fetchImpl: async () => response("123456"), delayMs: 0, maxAttempts: 1,
    maxBytes: 5, sleep: async () => {} });
  await assert.rejects(fetcher("https://example.com/products/a", source), /response.*large/i);
});

test("rejects a redirect outside the source allowlist", async () => {
  const fetcher = createFetcher({ fetchImpl: async () => response("bad", { headers: { location: "https://evil.example/products/a" }, status: 302 }),
    delayMs: 0, maxAttempts: 1, maxBytes: 100, sleep: async () => {} });
  await assert.rejects(fetcher("https://example.com/products/a", source), /Host is not allowlisted/);
});

test("rejects a cross-host final response URL even when fetch returns 200", async () => {
  const redirected = response("bad");
  Object.defineProperty(redirected, "url", { value: "https://evil.example/products/a" });
  const fetcher = createFetcher({ fetchImpl: async () => redirected, delayMs: 0, maxAttempts: 1,
    maxBytes: 100, sleep: async () => {} });
  await assert.rejects(fetcher("https://example.com/products/a", source), /Host is not allowlisted/);
});

test("keeps the timeout active while the response body stalls", async () => {
  const fetcher = createFetcher({ fetchImpl: async (_url, { signal }) => {
    const body = new ReadableStream({ start(controller) {
      controller.enqueue(new TextEncoder().encode("start"));
      signal.addEventListener("abort", () => controller.error(signal.reason));
      setTimeout(() => controller.error(new Error("Body remained stalled")), 30);
    } });
    return response(body);
  }, delayMs: 0, maxAttempts: 1,
    maxBytes: 100, timeoutMs: 5, sleep: async () => {} });
  await assert.rejects(fetcher("https://example.com/products/a", source), /timed out/i);
});

test("validates bounded numeric limits and caps retry waits", async () => {
  for (const maxAttempts of [0, -1, 1.5, 4, Infinity, NaN]) {
    assert.throws(() => createFetcher({ fetchImpl: async () => response(), delayMs: 0, maxAttempts,
      maxBytes: 100, sleep: async () => {} }), /maxAttempts/);
  }
  for (const maxBytes of [0, -1, 1.5, Infinity, NaN]) {
    assert.throws(() => createFetcher({ fetchImpl: async () => response(), delayMs: 0, maxAttempts: 1,
      maxBytes, sleep: async () => {} }), /maxBytes/);
  }
  for (const delayMs of [-1, 1.5, 60_001, Infinity, NaN]) {
    assert.throws(() => createFetcher({ fetchImpl: async () => response(), delayMs, maxAttempts: 1,
      maxBytes: 100, sleep: async () => {} }), /delayMs/);
  }
  for (const timeoutMs of [0, -1, 1.5, 60_001, Infinity, NaN]) {
    assert.throws(() => createFetcher({ fetchImpl: async () => response(), delayMs: 0, maxAttempts: 1,
      maxBytes: 100, timeoutMs, sleep: async () => {} }), /timeoutMs/);
  }
  const sleeps = [];
  const fetcher = createFetcher({ fetchImpl: async () => response("", { status: 503 }), delayMs: 60_000,
    maxAttempts: 3, maxBytes: 100, sleep: async (ms) => sleeps.push(ms) });
  await assert.rejects(fetcher("https://example.com/products/a", source), /503|attempts/);
  assert.deepEqual(sleeps, [60_000, 60_000]);
});

test("honors the configured base delay exactly between queued requests", async () => {
  const sleeps = [];
  const fetcher = createFetcher({ fetchImpl: async () => response(), delayMs: 60_000, maxAttempts: 1,
    maxBytes: 100, sleep: async (ms) => sleeps.push(ms) });
  await fetcher("https://example.com/products/a", source);
  await fetcher("https://example.com/products/b", source);
  assert.deepEqual(sleeps, [60_000]);
});

test("cancels retryable response bodies before another attempt", async () => {
  let attempts = 0;
  let cancellations = 0;
  const fetcher = createFetcher({ fetchImpl: async () => {
    attempts++;
    if (attempts === 3) return response("ok");
    return response(new ReadableStream({ cancel() { cancellations++; } }), { status: attempts === 1 ? 429 : 503 });
  }, delayMs: 0, maxAttempts: 3, maxBytes: 100, sleep: async () => {} });
  assert.equal(await fetcher("https://example.com/products/a", source), "ok");
  assert.equal(cancellations, 2);
});

test("cancels the response body when the byte limit is exceeded", async () => {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode("123456")); },
    cancel() { cancelled = true; }
  });
  const fetcher = createFetcher({ fetchImpl: async () => response(body), delayMs: 0, maxAttempts: 1,
    maxBytes: 5, sleep: async () => {} });
  await assert.rejects(fetcher("https://example.com/products/a", source), /response.*large/i);
  assert.equal(cancelled, true);
});
