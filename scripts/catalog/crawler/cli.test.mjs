import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import sharp from "sharp";

import { buildReviewManifest } from "./review.mjs";
import { canonicalJson, readCurrentCandidate, writeCandidateRevision } from "./candidate-store.mjs";
import { checkpointPathFor, loadCrawlerCheckpoint, saveCrawlerCheckpoint } from "./checkpoint.mjs";
import { createDefaultDependencies, orchestrateCrawl, runCli } from "./cli.mjs";
import { downloadCandidateImage } from "./media.mjs";
import * as cliModule from "./cli.mjs";

function harness(overrides = {}) {
  const calls = [];
  const deps = {
    crawl: async (options) => { calls.push(["crawl", options]); return { discovered: 2, written: 2, blocked: 1 }; },
    manifest: async () => { calls.push(["manifest"]); return { reviewable: 1, "needs-input": 0, blocked: 1 }; },
    importApproved: async (options) => { calls.push(["import", options]); return { added: 0, updated: 0, unchanged: 1 }; },
    ...overrides,
  };
  return { deps, calls };
}

const atlasSource = {
  id: "atlas-stationers", host: "www.atlasstationers.com", sourceType: "retail", adapter: "shopify-retailer",
  robots: "/robots.txt", collection: "/collections/all", productPrefix: "/products/", delay: 1000, concurrency: 1,
  genericFallback: true, discoveryVersion: 1, completionPolicy: "target-bounded",
  pagination: { mode: "page", queryKeys: ["page"], maxPages: 276, requireCursorAfterPageOne: false },
  media: [
    { host: "cdn.shopify.com", pathPrefix: "/s/files/" },
    { host: "www.atlasstationers.com", pathPrefix: "/cdn/shop/files/" },
    { host: "www.atlasstationers.com", pathPrefix: "/cdn/shop/products/" },
  ],
};

const truphaeSource = {
  id: "truphae", host: "www.truphaeinc.com", sourceType: "retail", adapter: "shopify-retailer",
  robots: "/robots.txt", collection: "/collections/all", productPrefix: "/products/", delay: 1000, concurrency: 1,
  genericFallback: true, discoveryVersion: 1, completionPolicy: "target-bounded",
  pagination: { mode: "page", queryKeys: ["page"], maxPages: 108, requireCursorAfterPageOne: false },
  media: [
    { host: "cdn.shopify.com", pathPrefix: "/s/files/" },
    { host: "www.truphaeinc.com", pathPrefix: "/cdn/shop/files/" },
    { host: "www.truphaeinc.com", pathPrefix: "/cdn/shop/products/" },
  ],
};

const ferrisSource = {
  id: "ferris-wheel-press", host: "ferriswheelpress.com", sourceType: "retail", adapter: "ferris-wheel-press",
  robots: "/robots.txt", collection: "/collections/all", productPrefix: "/products/", delay: 750, concurrency: 1,
  genericFallback: true, discoveryVersion: 2, completionPolicy: "complete-catalog",
  pagination: { mode: "shopify-cursor", queryKeys: ["page", "phcursor"], maxPages: 14, requireCursorAfterPageOne: true },
  media: [
    { host: "cdn.shopify.com", pathPrefix: "/s/files/" },
    { host: "ferriswheelpress.com", pathPrefix: "/cdn/shop/files/" },
    { host: "ferriswheelpress.com", pathPrefix: "/cdn/shop/products/" },
  ],
};

async function seedVerifiedCandidates(root, count) {
  const candidateRoot = path.join(root, "data/catalog/candidates");
  await Promise.all(Array.from({ length: count }, (_, index) => {
    const id = `existing-${String(index).padStart(3, "0")}`;
    const title = `Existing Atlas candidate ${id}`;
    const productUrl = `https://www.atlasstationers.com/products/${id}`;
    return writeCandidateRevision({
      source: "atlas-stationers", id, status: "needs-input", reasons: ["offline-seed"],
      sourceAdapter: "shopify-retailer", sourceType: "retail", retrievedAt: "2026-07-14T04:00:00.000Z",
      evidence: [
        { field: "identity", url: productUrl, productId: id },
        { field: "title", url: productUrl, value: title },
      ],
      product: { supplierProductId: id, sourceProductUrl: productUrl, title },
    }, candidateRoot);
  }));
}

async function runBoundedAtlasCrawl(t, { verifiedCount, products, checkpointProducts = [], secondPageProducts = [] }) {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-atlas-budget-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [atlasSource] }));
  await seedVerifiedCandidates(root, verifiedCount);
  const productUrls = [...checkpointProducts, ...products, ...secondPageProducts]
    .map((id) => `https://www.atlasstationers.com/products/${id}`);
  const checkpointPath = path.join(root, "data/catalog/crawler-checkpoints/atlas-stationers.json");
  await saveCrawlerCheckpoint({ path: checkpointPath, value: {
    discovery: { version: 1, visitedPages: [], productUrls: checkpointProducts
      .map((id) => `https://www.atlasstationers.com/products/${id}`) },
    crawl: { completed: productUrls, failures: [], mediaRequests: [] }, requests: [],
  } });
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(url);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
    if (url.endsWith("/collections/all")) return new Response([
      ...products.map((id) => `<a href="/products/${id}">${id}</a>`),
      '<a href="/collections/all?page=2">2</a>',
    ].join("\n"), { status: 200 });
    if (url.endsWith("/collections/all?page=2")) return new Response([
      ...secondPageProducts.map((id) => `<a href="/products/${id}">${id}</a>`),
      '<a href="/collections/all?page=3">3</a>',
    ].join("\n"), { status: 200 });
    assert.fail(`unexpected request: ${url}`);
  };
  const result = await runCli(["crawl", "--source", "atlas-stationers"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
  return { root, result, requested, checkpoint: await loadCrawlerCheckpoint({
    path: checkpointPath, source: { id: "atlas-stationers", discoveryVersion: 1 },
    backupRoot: path.join(root, "data/catalog/crawler-checkpoints/backups"),
  }) };
}

test("crawl invokes only the crawl pipeline and prints a deterministic summary", async () => {
  const { deps, calls } = harness();
  const result = await runCli(["crawl", "--source", "ferris-wheel-press"], deps);
  assert.equal(result.exitCode, 0);
  assert.equal(result.summary, "crawl ok source=ferris-wheel-press discovered=2 written=2 blocked=1");
  assert.deepEqual(calls, [["crawl", { source: "ferris-wheel-press" }]]);
});

test("offline Atlas and Truphae crawls isolate equal Shopify IDs and checkpoints", async (t) => {
  const atlasRoot = await mkdtemp(path.join(os.tmpdir(), "crawler-atlas-isolation-"));
  const truphaeRoot = await mkdtemp(path.join(os.tmpdir(), "crawler-truphae-isolation-"));
  t.after(() => Promise.all([
    rm(atlasRoot, { recursive: true, force: true }),
    rm(truphaeRoot, { recursive: true, force: true }),
  ]));
  const noise = '<aside>Rated 4.9 by 812 reviewers. Free shipping in two days.</aside>';
  const productHtml = async (fixtureName, productUrl) => {
    const fixture = await readFile(new URL(`./fixtures/${fixtureName}`, import.meta.url), "utf8");
    const match = fixture.match(/<script type="application\/json">\s*([\s\S]*?)\s*<\/script>/);
    assert.ok(match, `${fixtureName} has product JSON`);
    const value = JSON.parse(match[1]);
    value.product.id = 910001;
    value.product.url = productUrl;
    value.product.images = [];
    return `<html><body>${noise}<script type="application/json">${JSON.stringify(value)}</script></body></html>`;
  };
  const runs = [
    { source: atlasSource, root: atlasRoot, fixture: "atlas-product.html",
      urls: ["https://www.atlasstationers.com/products/test-notebook"] },
    { source: truphaeSource, root: truphaeRoot, fixture: "truphae-product.html",
      urls: ["https://www.truphaeinc.com/products/test-fountain-pen", "https://www.truphaeinc.com/products/z-failure"] },
  ];
  const requested = new Map();
  let atlasCheckpointBytes;
  for (const run of runs) {
    const candidateRoot = path.join(run.root, "data/catalog/candidates");
    const checkpointPath = path.join(run.root, `data/catalog/crawler-checkpoints/${run.source.id}.json`);
    const productUrl = run.urls[0];
    const html = await productHtml(run.fixture, productUrl);
    requested.set(run.source.id, []);
    const saveCheckpoint = async (crawl) => saveCrawlerCheckpoint({ path: checkpointPath, value: {
      discovery: { version: 1, visitedPages: [`https://${run.source.host}${run.source.collection}`], productUrls: run.urls },
      crawl, requests: [],
    } });
    const crawl = () => orchestrateCrawl({ sourceName: run.source.id, deps: {
      loadCheckpoint: async () => ({ completed: [], failures: [], mediaRequests: [] }),
      saveCheckpoint,
      discover: async () => { requested.get(run.source.id).push(`https://${run.source.host}${run.source.collection}`); return run.urls; },
      fetchProduct: async (url) => {
        requested.get(run.source.id).push(url);
        if (url.endsWith("/z-failure")) throw new Error("offline fixture failure");
        return html;
      },
      parseProduct: (page, url) => {
        const parsed = cliModule.parseAdapterProduct({ adapter: run.source.adapter, html: page, pageUrl: url,
          retrievedAt: "2026-07-14T04:00:00.000Z" });
        return { ...parsed, id: String(parsed.supplier.productId), images: parsed.product.images };
      },
      downloadMedia: async () => assert.fail("copy outside bound product images must not trigger media acquisition"),
      buildCandidate: (context) => cliModule.buildCandidateArtifact({ ...context,
        sourceName: run.source.id, sourcePolicy: run.source }),
      writeRevision: (candidate) => writeCandidateRevision(candidate, candidateRoot),
      writeManifest: async () => ({ reviewable: 0, "needs-input": 1, blocked: 0 }),
    } });
    const result = await runCli(["crawl", "--source", run.source.id], { crawl,
      manifest: async () => assert.fail("crawl must not invoke manifest command"),
      importApproved: async () => assert.fail("crawl must not import") });
    assert.equal(result.exitCode, 0, result.summary);
    if (run.source.id === "atlas-stationers") atlasCheckpointBytes = await readFile(checkpointPath);
  }
  const atlasCheckpointPath = path.join(atlasRoot, "data/catalog/crawler-checkpoints/atlas-stationers.json");
  const atlas = await readCurrentCandidate("atlas-stationers", "910001", path.join(atlasRoot, "data/catalog/candidates"));
  const truphae = await readCurrentCandidate("truphae", "910001", path.join(truphaeRoot, "data/catalog/candidates"));
  assert.equal(atlas.candidate.source, "atlas-stationers");
  assert.equal(truphae.candidate.source, "truphae");
  assert.notEqual(atlas.candidate.product.sourceProductUrl, truphae.candidate.product.sourceProductUrl);
  assert.equal(JSON.stringify(atlas.candidate).includes("Rated 4.9"), false);
  assert.equal(JSON.stringify(truphae.candidate).includes("Free shipping"), false);
  assert.deepEqual(requested.get("atlas-stationers"), [
    "https://www.atlasstationers.com/collections/all",
    "https://www.atlasstationers.com/products/test-notebook",
  ]);
  assert.deepEqual(requested.get("truphae"), [
    "https://www.truphaeinc.com/collections/all",
    "https://www.truphaeinc.com/products/test-fountain-pen",
    "https://www.truphaeinc.com/products/z-failure",
  ]);
  const truphaeCheckpoint = await loadCrawlerCheckpoint({
    path: path.join(truphaeRoot, "data/catalog/crawler-checkpoints/truphae.json"),
    source: { id: "truphae", discoveryVersion: 1 },
    backupRoot: path.join(truphaeRoot, "data/catalog/crawler-checkpoints/backups"),
  });
  assert.deepEqual(truphaeCheckpoint.crawl.failures,
    [{ url: "https://www.truphaeinc.com/products/z-failure", error: "offline fixture failure" }]);
  assert.deepEqual(await readFile(atlasCheckpointPath), atlasCheckpointBytes);
});

test("default Truphae wiring stays target-bounded and source-scoped offline", async (t) => {
  const cliSource = await readFile(new URL("./cli.mjs", import.meta.url), "utf8");
  assert.match(cliSource, /writeManifest:\s*async \(\) => defaultManifest\(root, runtime\.trustedHumanReviewers\)/,
    "default crawl must keep manifest writes inside its injected root before this integration may run");
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-truphae-default-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"),
    JSON.stringify({ sources: [atlasSource, truphaeSource] }));
  const candidateRoot = path.join(root, "data/catalog/candidates");
  const atlasCandidate = (id) => {
    const productUrl = `https://www.atlasstationers.com/products/seed-${id}`;
    return {
      source: "atlas-stationers", id, status: "needs-input", reasons: ["offline-seed"],
      sourceAdapter: "shopify-retailer", sourceType: "retail", retrievedAt: "2026-07-14T04:00:00.000Z",
      evidence: [
        { field: "identity", url: productUrl, productId: id },
        { field: "title", url: productUrl, value: `Offline seed ${id}` },
      ],
      product: { supplierProductId: id, sourceProductUrl: productUrl, title: `Offline seed ${id}` },
    };
  };
  const atlasIds = ["930001", ...Array.from({ length: 198 }, (_, index) => `seed-${String(index).padStart(3, "0")}`)];
  await Promise.all(atlasIds.map((id) => writeCandidateRevision(atlasCandidate(id), candidateRoot)));
  const atlasBefore = await readCurrentCandidate("atlas-stationers", "930001", candidateRoot);
  const atlasCheckpointPath = checkpointPathFor(root, "atlas-stationers");
  await saveCrawlerCheckpoint({ path: atlasCheckpointPath, value: {
    discovery: { version: 1, visitedPages: [], productUrls: [] },
    crawl: { completed: [], failures: [], mediaRequests: [] }, requests: [{ source: "atlas-sentinel" }],
  } });
  const atlasCheckpointBytes = await readFile(atlasCheckpointPath);
  const fixture = await readFile(new URL("./fixtures/truphae-product.html", import.meta.url), "utf8");
  const match = fixture.match(/<script type="application\/json">\s*([\s\S]*?)\s*<\/script>/);
  assert.ok(match, "Truphae fixture has product JSON");
  const value = JSON.parse(match[1]);
  value.product.images = [];
  value.product.handle = "test-fountain-pen";
  const noise = '<aside>Rated 4.9 by 812 reviewers. Free shipping in two days.</aside>';
  const productHtml = `<html><body>${noise}<script type="application/ld+json">${JSON.stringify({
    '@type': 'Product', name: value.product.title, url: value.product.url,
    offers: value.product.variants.map((variant) => ({ '@type': 'Offer',
      url: `${value.product.url}?variant=${variant.id}`, sku: variant.sku, price: '32.00', priceCurrency: 'USD' })),
  })}</script></body></html>`;
  const requested = [];
  let endpointMode = "wrong-handle";
  const fetchImpl = async (url) => {
    requested.push(url);
    if (url === "https://www.truphaeinc.com/robots.txt") {
      return new Response(endpointMode === "robots-denied"
        ? "User-agent: *\nAllow: /products/\nDisallow: /products/test-fountain-pen.js"
        : "User-agent: *\nAllow: /", { status: 200 });
    }
    if (url === "https://www.truphaeinc.com/collections/all") {
      return new Response([
        '<a href="/products/test-fountain-pen">Test Fountain Pen</a>',
        '<a href="/collections/all?page=2">2</a>',
      ].join("\n"), { status: 200 });
    }
    if (url === "https://www.truphaeinc.com/collections/all?page=2") {
      return new Response("<p>No additional offline products</p>", { status: 200 });
    }
    if (url === "https://www.truphaeinc.com/products/test-fountain-pen") {
      return new Response(productHtml, { status: 200 });
    }
    if (url === "https://www.truphaeinc.com/products/test-fountain-pen.js") {
      if (endpointMode === "non-json") return new Response("not json", { status: 200,
        headers: { "content-type": "application/json" } });
      if (endpointMode === "redirect") return new Response(null, { status: 302,
        headers: { location: "https://evil.example/products/stolen.js" } });
      if (endpointMode === "request-failure") return new Response("unavailable", { status: 503 });
      const endpointProduct = endpointMode === "wrong-handle"
        ? { ...value.product, handle: "wrong-product" } : value.product;
      return new Response(JSON.stringify(endpointProduct), { status: 200,
        headers: { "content-type": "application/json" } });
    }
    assert.fail(`unexpected offline request: ${url}`);
  };
  const rejected = await runCli(["crawl", "--source", "truphae"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
  assert.equal(rejected.exitCode, 0, rejected.summary);
  assert.match(rejected.summary, /source=truphae discovered=1 written=0/);
  const firstAttemptEnd = requested.length;
  let truphaeCheckpoint = await loadCrawlerCheckpoint({ path: checkpointPathFor(root, "truphae"),
    source: { id: "truphae", discoveryVersion: 1 },
    backupRoot: path.join(root, "data/catalog/crawler-checkpoints/backups") });
  assert.match(truphaeCheckpoint.crawl.failures[0].error, /identity.*match/i);

  for (const [mode, expected] of [
    ["non-json", /malformed json/i],
    ["redirect", /host.*allowlisted|redirect/i],
    ["request-failure", /http 503|attempt/i],
    ["robots-denied", /robots denied.*json/i],
  ]) {
    endpointMode = mode;
    const failed = await runCli(["crawl", "--source", "truphae"],
      createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
    assert.equal(failed.exitCode, 0, `${mode}: ${failed.summary}`);
    assert.match(failed.summary, /source=truphae discovered=1 written=0/);
    truphaeCheckpoint = await loadCrawlerCheckpoint({ path: checkpointPathFor(root, "truphae"),
      source: { id: "truphae", discoveryVersion: 1 },
      backupRoot: path.join(root, "data/catalog/crawler-checkpoints/backups") });
    assert.match(truphaeCheckpoint.crawl.failures[0].error, expected, mode);
  }

  endpointMode = "valid";
  const retryStart = requested.length;
  const result = await runCli(["crawl", "--source", "truphae"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
  assert.equal(result.exitCode, 0, result.summary);
  assert.match(result.summary, /source=truphae discovered=1 written=1/);
  assert.deepEqual(requested.slice(0, firstAttemptEnd), [
    "https://www.truphaeinc.com/robots.txt",
    "https://www.truphaeinc.com/collections/all",
    "https://www.truphaeinc.com/products/test-fountain-pen",
    "https://www.truphaeinc.com/products/test-fountain-pen.js",
  ]);
  assert.deepEqual(requested.slice(retryStart), [
    "https://www.truphaeinc.com/robots.txt",
    "https://www.truphaeinc.com/products/test-fountain-pen",
    "https://www.truphaeinc.com/products/test-fountain-pen.js",
  ]);
  const truphae = await readCurrentCandidate("truphae", "930001", candidateRoot);
  assert.equal(truphae.candidate.sourceAdapter, "shopify-retailer");
  assert.equal(truphae.candidate.product.sourceProductUrl,
    "https://www.truphaeinc.com/products/test-fountain-pen");
  assert.equal(JSON.stringify(truphae.candidate).includes("Rated 4.9"), false);
  assert.equal(JSON.stringify(truphae.candidate).includes("Free shipping"), false);
  assert.equal((await readCurrentCandidate("atlas-stationers", "930001", candidateRoot)).revision,
    atlasBefore.revision);
  assert.deepEqual(await readFile(atlasCheckpointPath), atlasCheckpointBytes);
  const truphaeCheckpointPath = checkpointPathFor(root, "truphae");
  assert.equal(truphaeCheckpointPath, path.join(root, "data/catalog/crawler-checkpoints/truphae.json"));
  truphaeCheckpoint = await loadCrawlerCheckpoint({ path: truphaeCheckpointPath,
    source: { id: "truphae", discoveryVersion: 1 },
    backupRoot: path.join(root, "data/catalog/crawler-checkpoints/backups") });
  assert.deepEqual(truphaeCheckpoint.discovery.productUrls,
    ["https://www.truphaeinc.com/products/test-fountain-pen"]);
  assert.equal(truphaeCheckpoint.discovery.nextPage, undefined);
  assert.deepEqual(truphaeCheckpoint.crawl.completed,
    ["https://www.truphaeinc.com/products/test-fountain-pen"]);
  assert.deepEqual(truphaeCheckpoint.crawl.failures, []);
  assert.equal(truphaeCheckpoint.requests.filter(({ path: requestPath }) =>
    requestPath === "/products/test-fountain-pen").length, 6);
  assert.equal(truphaeCheckpoint.requests.filter(({ path: requestPath }) =>
    requestPath === "/products/test-fountain-pen.js").length, 6);

  const resumeStart = requested.length;
  const resumed = await runCli(["crawl", "--source", "truphae"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
  assert.equal(resumed.exitCode, 0, resumed.summary);
  assert.match(resumed.summary, /source=truphae discovered=1 written=0/);
  assert.deepEqual(requested.slice(resumeStart), ["https://www.truphaeinc.com/robots.txt"]);
  const manifest = JSON.parse(await readFile(path.join(root, "data/catalog/review-manifest.json"), "utf8"));
  assert.equal(manifest.records.some(({ source, id }) => source === "truphae" && id === "930001"), true);
});

test("default retail endpoint rejects a non-JSON content type and records the product failure", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-retail-content-type-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [truphaeSource] }));
  const fixture = await readFile(new URL("./fixtures/truphae-product.html", import.meta.url), "utf8");
  const product = JSON.parse(fixture.match(/<script type="application\/json">\s*([\s\S]*?)\s*<\/script>/)[1]).product;
  product.handle = "test-fountain-pen";
  product.images = [];
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(url);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
    if (url.endsWith("/collections/all")) return new Response('<a href="/products/test-fountain-pen">Test</a>', { status: 200 });
    if (url.endsWith("/products/test-fountain-pen")) return new Response("<html>canonical page</html>", { status: 200 });
    if (url.endsWith("/products/test-fountain-pen.js")) return new Response(JSON.stringify(product), { status: 200,
      headers: { "content-type": "text/html; charset=utf-8" } });
    assert.fail(`unexpected request: ${url}`);
  };
  const result = await runCli(["crawl", "--source", "truphae"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
  assert.equal(result.exitCode, 0, result.summary);
  assert.match(result.summary, /written=0/);
  const checkpoint = await loadCrawlerCheckpoint({ path: checkpointPathFor(root, "truphae"),
    source: { id: "truphae", discoveryVersion: 1 },
    backupRoot: path.join(root, "data/catalog/crawler-checkpoints/backups") });
  assert.match(checkpoint.crawl.failures[0].error, /content.?type.*json/i);
  assert.deepEqual(requested, [
    "https://www.truphaeinc.com/robots.txt",
    "https://www.truphaeinc.com/collections/all",
    "https://www.truphaeinc.com/products/test-fountain-pen",
    "https://www.truphaeinc.com/products/test-fountain-pen.js",
  ]);
});

test("default retail wiring accepts exact Shopify text/javascript JSON and completes the candidate", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-retail-shopify-javascript-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [truphaeSource] }));
  const fixture = await readFile(new URL("./fixtures/truphae-product.html", import.meta.url), "utf8");
  const product = JSON.parse(fixture.match(/<script type="application\/json">\s*([\s\S]*?)\s*<\/script>/)[1]).product;
  product.handle = "test-fountain-pen";
  product.images = [];
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(url);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
    if (url.endsWith("/collections/all")) return new Response('<a href="/products/test-fountain-pen">Test</a>', { status: 200 });
    if (url.endsWith("/products/test-fountain-pen")) return new Response("<html>canonical page</html>", { status: 200 });
    if (url.endsWith("/products/test-fountain-pen.js")) return new Response(JSON.stringify(product), { status: 200,
      headers: { "content-type": "text/javascript; charset=utf-8" } });
    assert.fail(`unexpected request: ${url}`);
  };

  const result = await runCli(["crawl", "--source", "truphae"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));

  assert.equal(result.exitCode, 0, result.summary);
  assert.match(result.summary, /source=truphae discovered=1 written=1 blocked=0/);
  const checkpoint = await loadCrawlerCheckpoint({ path: checkpointPathFor(root, "truphae"),
    source: { id: "truphae", discoveryVersion: 1 },
    backupRoot: path.join(root, "data/catalog/crawler-checkpoints/backups") });
  assert.deepEqual(checkpoint.crawl.completed, ["https://www.truphaeinc.com/products/test-fountain-pen"]);
  assert.deepEqual(checkpoint.crawl.failures, []);
  const current = await readCurrentCandidate("truphae", String(product.id), path.join(root, "data/catalog/candidates"));
  assert.equal(String(current.candidate.product.supplierProductId), String(product.id));
  assert.deepEqual(requested, [
    "https://www.truphaeinc.com/robots.txt",
    "https://www.truphaeinc.com/collections/all",
    "https://www.truphaeinc.com/products/test-fountain-pen",
    "https://www.truphaeinc.com/products/test-fountain-pen.js",
  ]);
});

test("default retail endpoint rejects malformed UTF-8 JSON bytes before candidate write", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-retail-invalid-utf8-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [truphaeSource] }));
  const fixture = await readFile(new URL("./fixtures/truphae-product.html", import.meta.url), "utf8");
  const product = JSON.parse(fixture.match(/<script type="application\/json">\s*([\s\S]*?)\s*<\/script>/)[1]).product;
  product.handle = "test-fountain-pen";
  product.title = "INVALID_UTF8_SENTINEL";
  product.images = [];
  const json = JSON.stringify(product);
  const [prefix, suffix] = json.split("INVALID_UTF8_SENTINEL");
  const before = new TextEncoder().encode(prefix);
  const after = new TextEncoder().encode(suffix);
  const malformed = new Uint8Array(before.length + 2 + after.length);
  malformed.set(before);
  malformed.set([0xc3, 0x28], before.length);
  malformed.set(after, before.length + 2);
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(url);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
    if (url.endsWith("/collections/all")) return new Response('<a href="/products/test-fountain-pen">Test</a>', { status: 200 });
    if (url.endsWith("/products/test-fountain-pen")) return new Response("<html>canonical page</html>", { status: 200 });
    if (url.endsWith("/products/test-fountain-pen.js")) return new Response(malformed, { status: 200,
      headers: { "content-type": "application/json; charset=utf-8" } });
    assert.fail(`unexpected request: ${url}`);
  };
  const result = await runCli(["crawl", "--source", "truphae"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
  assert.equal(result.exitCode, 0, result.summary);
  assert.match(result.summary, /written=0/);
  const checkpoint = await loadCrawlerCheckpoint({ path: checkpointPathFor(root, "truphae"),
    source: { id: "truphae", discoveryVersion: 1 },
    backupRoot: path.join(root, "data/catalog/crawler-checkpoints/backups") });
  assert.match(checkpoint.crawl.failures[0].error, /utf-8/i);
  await assert.rejects(readCurrentCandidate("truphae", String(product.id),
    path.join(root, "data/catalog/candidates")), /no candidate revisions/i);
  assert.deepEqual(requested, [
    "https://www.truphaeinc.com/robots.txt",
    "https://www.truphaeinc.com/collections/all",
    "https://www.truphaeinc.com/products/test-fountain-pen",
    "https://www.truphaeinc.com/products/test-fountain-pen.js",
  ]);
});

test("default discovery passes the reviewed registry pagination mode unchanged", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-pagination-mode-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [atlasSource] }));
  let observedMode = null;
  const result = await runCli(["crawl", "--source", "atlas-stationers"], createDefaultDependencies(root, {
    fetchImpl: async (url) => url.endsWith("/robots.txt")
      ? new Response("User-agent: *\nAllow: /", { status: 200 })
      : new Response("<p>No products</p>", { status: 200 }),
    sleep: async () => {},
    discoverProductUrls: async (options) => {
      observedMode = options.source.pagination.mode;
      return { productUrls: [], checkpoint: { visitedPages: [], productUrls: [] } };
    },
  }));
  assert.equal(result.exitCode, 1);
  assert.match(result.summary, /no product links/i);
  assert.equal(observedMode, "page");
});

test("default retail crawl rejects an encoded product separator before product or JSON contact", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-retail-encoded-handle-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [truphaeSource] }));
  const requested = [];
  const fetchImpl = async (url) => {
    requested.push(url);
    if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
    if (url.endsWith("/collections/all")) return new Response('<a href="/products/bad%252Fhandle">Bad</a>', { status: 200 });
    assert.fail(`encoded handle must fail before product contact: ${url}`);
  };
  const result = await runCli(["crawl", "--source", "truphae"],
    createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
  assert.equal(result.exitCode, 1, result.summary);
  assert.match(result.summary, /no product links/i);
  assert.deepEqual(requested, [
    "https://www.truphaeinc.com/robots.txt",
    "https://www.truphaeinc.com/collections/all",
  ]);
});

test("every default source rejects unsafe direct product handles before product contact", async (t) => {
  for (const source of [ferrisSource, atlasSource, truphaeSource]) {
    const root = await mkdtemp(path.join(os.tmpdir(), `crawler-direct-handle-${source.id}-`));
    t.after(() => rm(root, { recursive: true, force: true }));
    await mkdir(path.join(root, "data/catalog"), { recursive: true });
    await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [source] }));
    const requested = [];
    const fetchImpl = async (url) => {
      requested.push(url);
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
      if (url.endsWith("/collections/all")) return new Response([
        '<a href="/products/single%2Fslash">single slash</a>',
        '<a href="/products/double%252Fslash">double slash</a>',
        '<a href="/products/single%5Cbackslash">single backslash</a>',
        '<a href="/products/double%255Cbackslash">double backslash</a>',
        '<a href="/products/mixed%25255Cseparator">mixed separator</a>',
        '<a href="/products/encoded%2520space">unsafe whitespace</a>',
        '<a href="/products/c1%C2%85control">C1 control</a>',
        '<a href="/products/zero%E2%80%8Bwidth">formatting character</a>',
      ].join(""), { status: 200 });
      assert.fail(`unsafe direct handle must fail before product contact: ${url}`);
    };
    const result = await runCli(["crawl", "--source", source.id],
      createDefaultDependencies(root, { fetchImpl, sleep: async () => {} }));
    assert.equal(result.exitCode, 1, `${source.id}: ${result.summary}`);
    assert.match(result.summary, /no product links/i);
    assert.deepEqual(requested, [
      `https://${source.host}/robots.txt`,
      `https://${source.host}/collections/all`,
    ], source.id);
  }
});

test("target-bounded Atlas fetches one complete page even when 205 candidates are already verified", async (t) => {
  const products = ["page-one-a", "page-one-b"];
  const { result, requested, checkpoint } = await runBoundedAtlasCrawl(t, { verifiedCount: 205, products });
  assert.equal(result.exitCode, 0, result.summary);
  assert.match(result.summary, /discovered=2/);
  assert.deepEqual(requested, [
    "https://www.atlasstationers.com/robots.txt",
    "https://www.atlasstationers.com/collections/all",
  ]);
  assert.deepEqual(checkpoint.discovery.productUrls, products.map((id) => `https://www.atlasstationers.com/products/${id}`));
  assert.equal(checkpoint.discovery.nextPage, "https://www.atlasstationers.com/collections/all?page=2");
});

test("target-bounded Atlas stops after the completed page that reaches 200 aggregate candidates", async (t) => {
  const products = Array.from({ length: 50 }, (_, index) => `page-one-${String(index).padStart(2, "0")}`);
  const { result, requested, checkpoint } = await runBoundedAtlasCrawl(t, { verifiedCount: 150, products });
  assert.equal(result.exitCode, 0, result.summary);
  assert.match(result.summary, /discovered=50/);
  assert.equal(requested.includes("https://www.atlasstationers.com/collections/all?page=2"), false);
  assert.equal(checkpoint.discovery.productUrls.length, 50);
  assert.equal(checkpoint.discovery.nextPage, "https://www.atlasstationers.com/collections/all?page=2");
});

test("resumed discovered-only URLs do not consume the verified-candidate discovery budget", async (t) => {
  const checkpointProducts = Array.from({ length: 49 }, (_, index) => `resumed-${String(index).padStart(2, "0")}`);
  const secondPageProducts = ["page-one-new", ...Array.from({ length: 49 }, (_, index) => `page-two-${String(index).padStart(2, "0")}`)];
  const { result, requested, checkpoint } = await runBoundedAtlasCrawl(t, {
    verifiedCount: 150,
    checkpointProducts,
    products: ["page-one-new", "resumed-00"],
    secondPageProducts,
  });
  assert.equal(result.exitCode, 0, result.summary);
  assert.deepEqual(requested, [
    "https://www.atlasstationers.com/robots.txt",
    "https://www.atlasstationers.com/collections/all",
    "https://www.atlasstationers.com/collections/all?page=2",
  ]);
  assert.equal(checkpoint.discovery.productUrls.length, 99);
  assert.equal(checkpoint.discovery.nextPage, "https://www.atlasstationers.com/collections/all?page=3");
});

test("candidate budgets count only revisions verified by readCurrentCandidate", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-verified-budget-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await seedVerifiedCandidates(root, 2);
  await mkdir(path.join(root, "data/catalog/candidates/atlas-stationers/discovered-only/revisions/media"), { recursive: true });
  assert.equal(await cliModule.verifiedCandidateCount(path.join(root, "data/catalog/candidates")), 2);
});

test("manifest cannot crawl, approve, import, generate storefront data, or call Shopify", async () => {
  const { deps, calls } = harness({
    approve: async () => assert.fail("manifest must not approve"),
    buildStorefront: async () => assert.fail("manifest must not generate storefront data"),
    shopify: async () => assert.fail("manifest must not call Shopify"),
  });
  const result = await runCli(["manifest"], deps);
  assert.equal(result.exitCode, 0);
  assert.equal(result.summary, "manifest ok reviewable=1 needs-input=0 blocked=1");
  assert.deepEqual(calls, [["manifest"]]);
});

test("default manifest writes canonical root-scoped duplicate suggestions from its verified records", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-duplicate-manifest-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"),
    JSON.stringify({ sources: [atlasSource, truphaeSource] }));
  const candidateRoot = path.join(root, "data/catalog/candidates");
  const candidate = (source, id, vendor, sku) => {
    const host = source === "atlas-stationers" ? "www.atlasstationers.com" : "www.truphaeinc.com";
    const productUrl = `https://${host}/products/${id}`;
    return {
      source, id, status: "needs-input", reasons: ["offline-test"],
      sourceAdapter: "shopify-retailer", sourceType: "retail", retrievedAt: "2026-07-14T04:00:00.000Z",
      evidence: [
        { field: "identity", url: productUrl, productId: id },
        { field: "title", url: productUrl, value: `Original ${id}` },
      ],
      product: { supplierProductId: id, sourceProductUrl: productUrl, title: `Original ${id}`,
        vendor, sku, variants: [] },
    };
  };
  const atlas = await writeCandidateRevision(candidate("atlas-stationers", "a", "LAMY", "L17EF"), candidateRoot);
  const truphae = await writeCandidateRevision(candidate("truphae", "b", " lamy ", "l17ef"), candidateRoot);

  const result = await runCli(["manifest"], createDefaultDependencies(root));
  assert.equal(result.exitCode, 0, result.summary);
  const reviewPath = path.join(root, "data/catalog/review-manifest.json");
  const duplicatePath = path.join(root, "data/catalog/duplicate-groups.json");
  const review = JSON.parse(await readFile(reviewPath, "utf8"));
  const duplicateBytes = await readFile(duplicatePath, "utf8");
  const duplicates = JSON.parse(duplicateBytes);
  assert.equal(Object.hasOwn(review, "groups"), false, "review-manifest schema must remain unchanged");
  assert.deepEqual(duplicates, { schemaVersion: 1, groups: [{
    key: "lamy\u0000L17EF",
    members: [
      { source: "atlas-stationers", id: "a", revision: atlas.revision },
      { source: "truphae", id: "b", revision: truphae.revision },
    ],
  }] });
  assert.equal(duplicateBytes, canonicalJson(duplicates));
  assert.deepEqual(duplicates.groups[0].members,
    review.records.map(({ source, id, revision }) => ({ source, id, revision })));
});

test("default manifest skips only empty media-created candidate directories", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-empty-candidate-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const revisions = path.join(root, "data/catalog/candidates/ferris-wheel-press/42/revisions");
  await mkdir(path.join(revisions, "media"), { recursive: true });
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [ferrisSource] }));

  const empty = await runCli(["manifest"], createDefaultDependencies(root));
  assert.equal(empty.exitCode, 0, empty.summary);
  assert.equal(empty.summary, "manifest ok reviewable=0 needs-input=0 blocked=0");

  const foreign = path.join(revisions, "not-a-valid-revision.json");
  await writeFile(foreign, "{}");
  const unexpected = await runCli(["manifest"], createDefaultDependencies(root));
  assert.equal(unexpected.exitCode, 1);
  assert.match(unexpected.summary, /unrecognized.*revision/i);
  await rm(foreign);

  await writeFile(path.join(revisions, `${"a".repeat(64)}.json`), "{malformed");
  const tampered = await runCli(["manifest"], createDefaultDependencies(root));
  assert.equal(tampered.exitCode, 1);
  assert.match(tampered.summary, /hash mismatch/i);
});

test("import requires an explicit approval path", async () => {
  const { deps, calls } = harness();
  const result = await runCli(["import"], deps);
  assert.equal(result.exitCode, 2);
  assert.match(result.summary, /--approval is required/);
  assert.deepEqual(calls, []);
});

test("dry-run is passed to importer and the CLI performs no other production writes", async () => {
  const { deps, calls } = harness();
  const result = await runCli(["import", "--approval", "review.json", "--dry-run"], deps);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(calls, [["import", { approvalPath: "review.json", dryRun: true }]]);
});

test("unknown commands, sources, flags, duplicates, and shell-like positional text fail closed", async () => {
  for (const argv of [
    ["nope"], ["crawl", "--source", "unknown"], ["manifest", "--approve"],
    ["crawl", "--source", "ferris-wheel-press", "--source", "ferris-wheel-press"],
    ["crawl", "--source", "ferris-wheel-press;echo", "owned"],
  ]) {
    const { deps, calls } = harness();
    const result = await runCli(argv, deps);
    assert.equal(result.exitCode, 2, argv.join(" "));
    assert.deepEqual(calls, []);
  }
});

test("pipeline failures have deterministic nonzero status and sanitized one-line output", async () => {
  const { deps } = harness({ crawl: async () => { throw new Error("robots denied\nsecret"); } });
  const result = await runCli(["crawl", "--source", "ferris-wheel-press"], deps);
  assert.equal(result.exitCode, 1);
  assert.equal(result.summary, "crawl failed: robots denied secret");
});

test("offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing", async () => {
  const calls = [];
  const state = { completed: [], failures: [] };
  const result = await orchestrateCrawl({ sourceName: "ferris-wheel-press", deps: {
    mediaPolicy: [{ host: "cdn.shopify.com", pathPrefix: "/s/files/" }],
    loadCheckpoint: async () => state,
    saveCheckpoint: async (value) => { Object.assign(state, structuredClone(value)); calls.push("checkpoint"); },
    discover: async () => ["https://example/products/own", "https://example/products/licensed"],
    fetchProduct: async (url) => `<html>${url}</html>`,
    parseProduct: (_html, url) => ({ id: url.split("/").at(-1), status: url.endsWith("licensed") ? "needs-input" : "reviewable",
      mediaEligible: true, reasons: [], images: [`https://img/${url.split("/").at(-1)}.jpg`] }),
    downloadMedia: async (image, id, binding) => {
      const productUrl = `https://example/products/${id}`;
      assert.equal(binding.productUrl, productUrl);
      assert.deepEqual(binding.imageEvidence, { productUrl, sourceUrl: image });
      assert.equal(typeof binding.onAudit, "function");
      binding.onAudit({ phase: "attempt", host: "cdn.shopify.com", path: `/s/files/${id}.jpg` });
      binding.onAudit({ phase: "response", host: "cdn.shopify.com", path: `/s/files/${id}.jpg`, status: 200 });
      calls.push(`media:${id}`); return { candidatePath: "media/a.jpg", sha256: "a".repeat(64) };
    },
    buildCandidate: ({ parsed, media }) => ({ source: "ferris-wheel-press", id: parsed.id, status: parsed.status,
      reasons: parsed.reasons, evidence: [{ field: "product" }], product: { images: media } }),
    writeRevision: async (candidate) => { calls.push(`revision:${candidate.id}`); return { revision: candidate.id }; },
    writeManifest: async (records) => { calls.push(`manifest:${records.length}`); return { reviewable: 1, "needs-input": 1, blocked: 0 }; },
    importApproved: async () => { throw new Error("crawl imported"); },
  } });
  assert.deepEqual(result, { discovered: 2, written: 2, blocked: 0, failed: 0,
    summary: { reviewable: 1, "needs-input": 1, blocked: 0 } });
  assert.deepEqual(calls.filter((x) => x.startsWith("media")), ["media:licensed", "media:own"]);
  assert.equal(state.completed.length, 2);
  assert.deepEqual(state.mediaRequests, [
    { phase: "attempt", host: "cdn.shopify.com", path: "/s/files/licensed.jpg" },
    { phase: "response", host: "cdn.shopify.com", path: "/s/files/licensed.jpg", status: 200 },
    { phase: "attempt", host: "cdn.shopify.com", path: "/s/files/own.jpg" },
    { phase: "response", host: "cdn.shopify.com", path: "/s/files/own.jpg", status: 200 }
  ]);
  assert.deepEqual(state.mediaPolicy, [{ host: "cdn.shopify.com", pathPrefix: "/s/files/" }]);
});

test("discovery-only results are checkpointed before product processing", async () => {
  const calls = [];
  const checkpoint = { completed: [], failures: [] };
  const result = await orchestrateCrawl({ sourceName: "ferris-wheel-press", deps: {
    loadCheckpoint: async () => checkpoint,
    discover: async () => { calls.push("discover"); return []; },
    saveCheckpoint: async (value) => { calls.push("checkpoint"); Object.assign(checkpoint, structuredClone(value)); },
    fetchProduct: async () => assert.fail("no products should be fetched"),
    parseProduct: async () => assert.fail("no products should be parsed"),
    downloadMedia: async () => assert.fail("no media should be downloaded"),
    buildCandidate: async () => assert.fail("no candidate should be built"),
    writeRevision: async () => assert.fail("no revision should be written"),
    writeManifest: async () => { calls.push("manifest"); return { reviewable: 0, "needs-input": 0, blocked: 0 }; },
  } });
  assert.deepEqual(calls, ["discover", "checkpoint", "manifest"]);
  assert.equal(result.discovered, 0);
});

test("saved discovery checkpoints retain their strategy version", () => {
  assert.deepEqual(cliModule.versionDiscoveryCheckpoint({
    visitedPages: ["page"], productUrls: ["product"], nextPage: "next",
  }, 2), {
    version: 2, visitedPages: ["page"], productUrls: ["product"], nextPage: "next",
  });
});

test("migration followed by discovery persistence preserves unknown top-level checkpoint state", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-checkpoint-passthrough-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const checkpointPath = path.join(root, "ferris-wheel-press.json");
  const old = {
    discovery: { visitedPages: ["old-page"], productUrls: ["existing-product"] },
    crawl: { completed: ["existing-product"], failures: [], mediaRequests: [] },
    requests: [{ phase: "attempt", host: "example.com", path: "/old" }],
    media: { hashes: ["abc"], candidates: [{ id: "immutable", revision: "def" }] },
  };
  await writeFile(checkpointPath, JSON.stringify(old));
  const loaded = await loadCrawlerCheckpoint({
    path: checkpointPath,
    source: { id: "ferris-wheel-press", discoveryVersion: 2 },
    backupRoot: path.join(root, "backups"),
    now: () => new Date("2026-07-14T05:00:00.000Z"),
  });

  await saveCrawlerCheckpoint({ path: checkpointPath, value: cliModule.crawlerCheckpointValue({
    passthrough: loaded.passthrough,
    discovery: { visitedPages: ["new-page"], productUrls: loaded.discovery.productUrls },
    discoveryVersion: 2,
    crawl: loaded.crawl,
    requests: loaded.requests,
  }) });

  const persisted = JSON.parse(await readFile(checkpointPath, "utf8"));
  assert.equal(canonicalJson(persisted.media), canonicalJson(old.media));
  assert.deepEqual(persisted.discovery, {
    version: 2, visitedPages: ["new-page"], productUrls: ["existing-product"],
  });
});

test("checkpoint passthrough cannot override reserved state and rejects non-plain data without invoking accessors", () => {
  const context = { discovery: {}, discoveryVersion: 2, crawl: {}, requests: [] };
  assert.throws(() => cliModule.crawlerCheckpointValue({ ...context,
    passthrough: { discovery: { version: 999 } },
  }), /passthrough.*discovery|reserved/i);

  let invoked = false;
  const accessor = {};
  Object.defineProperty(accessor, "media", { enumerable: true, get() { invoked = true; return {}; } });
  assert.throws(() => cliModule.crawlerCheckpointValue({ ...context, passthrough: accessor }), /plain|data property/i);
  assert.equal(invoked, false);
  assert.throws(() => cliModule.crawlerCheckpointValue({ ...context, passthrough: Object.create({ inherited: true }) }), /plain/i);
});

test("real candidate builder retains source facts and fails absent specifications and media closed", () => {
  assert.equal(typeof cliModule.buildCandidateArtifact, "function");
  const url = "https://ferriswheelpress.com/products/source-backed";
  const variant = { id: 101, title: "Fine", sku: "PEN-F", options: { Nib: "Fine" },
    price: 2200, priceScale: "minor", currency: "USD", available: true };
  const parsed = {
    id: "SUP-1", status: "reviewable", reasons: [], category: "Fountain Pens",
    supplier: { name: "Ferris Wheel Press", productId: "SUP-1" }, source: { retrievedAt: "2026-07-13T00:00:00.000Z" },
    product: { title: "Source Backed Pen", description: null, variants: [variant], specifications: [], images: [] },
    genericEvidence: { evidence: {
      supplierProductId: [{ source: "embedded-json", path: "scripts[0].$.product.id", value: "SUP-1" }],
      title: [{ source: "embedded-json", path: "scripts[0].$.product.title", value: "Source Backed Pen" }],
      variants: [{ source: "embedded-json", path: "scripts[0].$.product.variants[0]", value: variant }],
      options: [{ source: "embedded-json", path: "scripts[0].$.product.options[0]", value: { name: "Nib", values: ["Fine"] } }]
    } }
  };
  const policy = { id: "ferris-wheel-press", adapter: "ferris-wheel-press", sourceType: "retail", host: "ferriswheelpress.com" };
  const candidate = cliModule.buildCandidateArtifact({ parsed, media: [], url, sourceName: policy.id, sourcePolicy: policy });
  assert.equal(candidate.status, "needs-input");
  assert.deepEqual({ sourceAdapter: candidate.sourceAdapter, sourceType: candidate.sourceType, retrievedAt: candidate.retrievedAt },
    { sourceAdapter: policy.adapter, sourceType: policy.sourceType, retrievedAt: parsed.source.retrievedAt });
  assert.equal(candidate.product.supplierProductId, "SUP-1");
  assert.equal(candidate.product.sourceProductUrl, url);
  assert.deepEqual(candidate.product.specifications, []);
  assert.deepEqual(candidate.product.images, []);
  assert.equal(candidate.product.variants[0].supplierVariantId, 101);
  assert.equal(candidate.evidence.some(({ field }) => field === "title"), true);
  assert.equal(candidate.evidence.some(({ field }) => field === "variants"), true);
  assert.equal(candidate.evidence.some(({ field }) => field === "rights"), false);
  assert.match(candidate.reasons.join(" "), /specification|media/i);
  assert.equal(candidate.reasons.some((reason) => reason.includes("rights")), false);
});

test("candidate vendor comes from the parsed supplier brand", () => {
  const parsed = completeParsedProduct();
  parsed.supplier.name = "LAMY";
  const candidate = cliModule.buildCandidateArtifact({ parsed, media: [reviewedUnverifiedImage],
    url: "https://retailer.example/products/test-pen", sourceName: "test-retailer",
    sourcePolicy: { adapter: "shopify-retailer", sourceType: "retail" } });
  assert.equal(candidate.product.vendor, "LAMY");
});

test("candidate builder rejects a missing or non-string supplier brand", () => {
  for (const name of [undefined, null, "", "   ", 42]) {
    const parsed = completeParsedProduct();
    parsed.supplier.name = name;
    assert.throws(() => cliModule.buildCandidateArtifact({ parsed, media: [],
      url: "https://retailer.example/products/test-pen", sourceName: "test-retailer",
      sourcePolicy: { adapter: "shopify-retailer", sourceType: "retail" } }), /supplier.*name/i);
  }
});

test("CLI adapter lookup selects the source-neutral Shopify parser", async () => {
  const parsed = cliModule.parseAdapterProduct({ adapter: "shopify-retailer",
    html: await readFile(new URL("./fixtures/truphae-product.html", import.meta.url), "utf8"),
    pageUrl: "https://www.truphaeinc.com/products/test-fountain-pen", retrievedAt: "2026-07-14T04:00:00.000Z" });
  assert.equal(parsed.supplier.name, "LAMY");
  assert.throws(() => cliModule.parseAdapterProduct({ adapter: "unknown", html: "", pageUrl: "https://example.test/products/x",
    retrievedAt: "2026-07-14T04:00:00.000Z" }), /unknown.*adapter/i);
});

test("Shopify product endpoint evidence is bounded and exactly bound to the requested product", async () => {
  const fixture = await readFile(new URL("./fixtures/truphae-product.html", import.meta.url), "utf8");
  const product = JSON.parse(fixture.match(/<script type="application\/json">\s*([\s\S]*?)\s*<\/script>/)[1]).product;
  product.handle = "test-fountain-pen";
  const pageUrl = "https://www.truphaeinc.com/products/test-fountain-pen";
  const contentType = "application/json; charset=utf-8";
  const html = cliModule.shopifyProductEndpointHtml({ text: JSON.stringify(product), pageUrl, contentType });
  const parsed = cliModule.parseAdapterProduct({ adapter: "shopify-retailer", html, pageUrl,
    retrievedAt: "2026-07-14T04:00:00.000Z" });
  assert.equal(parsed.supplier.productId, 930001);
  assert.equal(parsed.supplier.name, "LAMY");
  assert.equal(parsed.product.variants.length, 1);
  assert.doesNotThrow(() => cliModule.shopifyProductEndpointHtml({
    text: JSON.stringify(product), pageUrl, contentType: "text/javascript; charset=utf-8" }));
  const matchingOwnership = structuredClone(product);
  matchingOwnership.variants = matchingOwnership.variants.map((variant) => ({ ...variant, product_id: product.id }));
  assert.doesNotThrow(() => cliModule.shopifyProductEndpointHtml({
    text: JSON.stringify(matchingOwnership), pageUrl, contentType }));

  for (const [name, text, requested = pageUrl] of [
    ["malformed JSON", "{"],
    ["non-record JSON", "[]"],
    ["non-positive identity", JSON.stringify({ ...product, id: 0 })],
    ["wrong handle", JSON.stringify({ ...product, handle: "other" })],
    ["wrong page URL", JSON.stringify({ ...product, url: "/products/other" })],
    ["prototype key", `{"__proto__":{},"id":930001,"handle":"test-fountain-pen","url":"${pageUrl}"}`],
    ["oversized JSON", JSON.stringify({ ...product, description: "x".repeat(1024 * 1024) })],
    ["noncanonical requested URL", JSON.stringify(product), `${pageUrl}?variant=940001`],
    ["contradictory variant ownership", JSON.stringify({ ...product,
      variants: product.variants.map((variant) => ({ ...variant, product_id: 999 })) })],
    ["malformed variant ownership", JSON.stringify({ ...product,
      variants: product.variants.map((variant) => ({ ...variant, product_id: "not-an-id" })) })],
    ["single encoded slash", JSON.stringify({ ...product, handle: "bad/handle",
      url: "/products/bad%2Fhandle" }), "https://www.truphaeinc.com/products/bad%2Fhandle"],
    ["double encoded slash", JSON.stringify({ ...product, handle: "bad%2Fhandle",
      url: "/products/bad%252Fhandle" }), "https://www.truphaeinc.com/products/bad%252Fhandle"],
    ["single encoded backslash", JSON.stringify({ ...product, handle: "bad\\handle",
      url: "/products/bad%5Chandle" }), "https://www.truphaeinc.com/products/bad%5Chandle"],
    ["double encoded backslash", JSON.stringify({ ...product, handle: "bad%5Chandle",
      url: "/products/bad%255Chandle" }), "https://www.truphaeinc.com/products/bad%255Chandle"],
    ["mixed encoded separator", JSON.stringify({ ...product, handle: "bad%255Cother",
      url: "/products/bad%25255Cother" }), "https://www.truphaeinc.com/products/bad%25255Cother"],
  ]) {
    assert.throws(() => cliModule.shopifyProductEndpointHtml({ text, pageUrl: requested, contentType }),
      /json|record|identity|match|plain|large|canonical|prototype|malformed|handle/i, name);
  }
  for (const rejectedContentType of [undefined, "", "text/html", "text/plain", "application/javascript", "application/jsonp"]) {
    assert.throws(() => cliModule.shopifyProductEndpointHtml({ text: JSON.stringify(product), pageUrl,
      contentType: rejectedContentType }), /content.?type.*json/i);
  }
});

test("Shopify product endpoint Content-Type permits only SP and HTAB as optional whitespace", () => {
  const pageUrl = "https://www.truphaeinc.com/products/test-fountain-pen";
  const text = JSON.stringify({ id: 930001, handle: "test-fountain-pen", url: "/products/test-fountain-pen", variants: [] });
  for (const contentType of [
    "application/json",
    "Application/Json \t; \tcharset \t= \t\"utf-8\"\t ",
    "TEXT/JAVASCRIPT\t;\tCHARSET\t=\tUTF-8 \t",
  ]) {
    assert.doesNotThrow(() => cliModule.shopifyProductEndpointHtml({ text, pageUrl, contentType }), contentType);
  }
  for (const contentType of [
    "application/json\u00a0",
    "text/javascript\u2003;charset=utf-8",
    "application/json\n",
    "text/javascript\r;charset=utf-8",
    "application/json\f",
    "text/javascript\v",
    "application/json; charset=utf-8; profile=extra",
    "text/javascript; profile=extra",
  ]) {
    assert.throws(() => cliModule.shopifyProductEndpointHtml({ text, pageUrl, contentType }),
      /content.?type/i, JSON.stringify(contentType));
  }
});

function completeParsedProduct() {
  const variant = { id: 101, title: "Fine", sku: "PEN-F", options: { Nib: "Fine" },
    price: 2200, priceScale: "minor", currency: "USD", available: true };
  return {
    id: "SUP-1", status: "reviewable", reasons: [], category: "Fountain Pens",
    supplier: { name: "Ferris Wheel Press", productId: "SUP-1" }, source: { retrievedAt: "2026-07-14T00:00:00.000Z" },
    product: { title: "Source Backed Pen", description: "A source-backed fountain pen.", sku: "PEN-F",
      price: 2200, priceScale: "minor", currency: "USD", variants: [variant],
      specifications: [{ name: "Material", value: "Resin" }], images: [] },
    specificationEvidence: [{ source: "product-page", value: "Resin" }],
    genericEvidence: { evidence: {
      supplierProductId: [{ source: "embedded-json", path: "scripts[0].$.product.id", value: "SUP-1" }],
      title: [{ source: "embedded-json", path: "scripts[0].$.product.title", value: "Source Backed Pen" }],
      description: [{ source: "embedded-json", path: "scripts[0].$.product.description", value: "A source-backed fountain pen." }],
      sku: [{ source: "embedded-json", path: "scripts[0].$.product.sku", value: "PEN-F" }],
      price: [{ source: "embedded-json", path: "scripts[0].$.product.variants[0].price", value: 2200, scale: "minor" }],
      currency: [{ source: "embedded-json", path: "scripts[0].$.product.variants[0].currency", value: "USD" }],
      variants: [{ source: "embedded-json", path: "scripts[0].$.product.variants[0]", value: variant }],
      options: [{ source: "embedded-json", path: "scripts[0].$.product.options[0]", value: { name: "Nib", values: ["Fine"] } }]
    } }
  };
}

const HUMAN_REVIEWER = "human:550e8400-e29b-41d4-a716-446655440000";
const UNTRUSTED_HUMAN_REVIEWER = "human:550e8400-e29b-41d4-a716-446655440001";
const TRUSTED_HUMAN_REVIEWERS = new Set([HUMAN_REVIEWER]);
const buildReviewedCandidate = (input) => cliModule.buildCandidateArtifact({
  ...input,
  trustedHumanReviewers: TRUSTED_HUMAN_REVIEWERS,
});

const reviewedUnverifiedImage = {
  candidatePath: "media/unverified.jpg",
  sourceUrl: "https://cdn.shopify.com/s/files/1/0001/unverified.jpg",
  mimeType: "image/jpeg",
  width: 2400,
  height: 1800,
  sha256: "a".repeat(64),
  status: "eligible",
  rightsBasis: "unverified",
  visualReview: "passed",
  semanticMatch: "exact-product",
  watermark: false,
  reviewType: "human",
  reviewer: HUMAN_REVIEWER,
  reviewedAt: "2026-07-14T00:00:00.000Z",
  reviewReason: "Exact product hero image; sharp 2400 x 1800 original with no visible watermark."
};

const reviewedImages = (template = reviewedUnverifiedImage) => [1, 2, 3].map((index) => ({
  ...template,
  candidatePath: `media/reviewed-${index}.jpg`,
  sourceUrl: `https://cdn.shopify.com/s/files/1/0001/reviewed-${index}.jpg`,
  sha256: String(index).repeat(64),
  reviewReason: `Exact product view ${index}; sharp original with no visible watermark.`
}));

test("candidate builder retains scalar facts only with exact indexed field provenance", () => {
  const url = "https://ferriswheelpress.com/products/source-backed";
  const candidate = buildReviewedCandidate({ parsed: completeParsedProduct(), media: reviewedImages(), url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  for (const field of ["description", "sku", "price", "priceScale", "currency"]) {
    const item = candidate.evidence.find((entry) => entry.field === field);
    assert.ok(item, `${field} evidence is retained`);
    assert.equal(item.url, url);
    assert.equal(item.value, candidate.product[field]);
    assert.equal(item.provenance.every(({ source, path }) => typeof source === "string" && typeof path === "string"), true);
  }

  const unsupported = completeParsedProduct();
  unsupported.genericEvidence.evidence.description = [];
  unsupported.genericEvidence.evidence.price = [{ source: "embedded-json", path: "scripts[0].$.product.variants[0].price", value: 9999, scale: "minor" }];
  const closed = buildReviewedCandidate({ parsed: unsupported, media: reviewedImages(), url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(Object.hasOwn(closed.product, "description"), false);
  assert.equal(Object.hasOwn(closed.product, "price"), false);
  assert.equal(Object.hasOwn(closed.product, "priceScale"), false);
  assert.equal(closed.status, "needs-input");
  assert.match(closed.reasons.join(" "), /description|price/i);
});

test("candidate builder requires complete consistent scalar observation sets and price scale pairs", () => {
  const url = "https://ferriswheelpress.com/products/source-backed";
  for (const [label, mutate, omitted] of [
    ["mixed description match and conflict", (parsed) => parsed.genericEvidence.evidence.description.push({
      source: "json-ld", path: "scripts[1].$.description", value: "Conflicting description."
    }), ["description"]],
    ["mixed currency match and conflict", (parsed) => parsed.genericEvidence.evidence.currency.push({
      source: "json-ld", path: "scripts[1].$.offers.currency", value: "CAD"
    }), ["currency"]],
    ["missing price scale", (parsed) => {
      delete parsed.product.priceScale;
      delete parsed.genericEvidence.evidence.price[0].scale;
    }, ["price", "priceScale"]],
    ["conflicting price scale", (parsed) => parsed.genericEvidence.evidence.price.push({
      source: "json-ld", path: "scripts[1].$.offers.price", value: 2200, scale: "major"
    }), ["price", "priceScale"]],
    ["malformed sku observation set", (parsed) => { parsed.genericEvidence.evidence.sku = { malformed: true }; }, ["sku"]],
  ]) {
    const parsed = completeParsedProduct();
    mutate(parsed);
    let candidate;
    assert.doesNotThrow(() => {
      candidate = buildReviewedCandidate({ parsed, media: reviewedImages(), url,
        sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
    }, label);
    assert.equal(candidate.status, "needs-input", label);
    for (const field of omitted) assert.equal(Object.hasOwn(candidate.product, field), false, `${label}: ${field}`);
  }
});

test("candidate builder retains reviewed unverified image provenance without fabricating rights evidence", () => {
  const url = "https://ferriswheelpress.com/products/source-backed";
  const oneImage = buildReviewedCandidate({ parsed: completeParsedProduct(), media: [reviewedUnverifiedImage], url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(oneImage.status, "needs-input");
  const media = reviewedImages();
  const candidate = buildReviewedCandidate({ parsed: completeParsedProduct(), media, url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(candidate.status, "reviewable");
  assert.equal(candidate.product.images[0].rightsBasis, "unverified");
  assert.equal(candidate.evidence.filter(({ field }) => field === "image").length, 3);
  assert.equal(candidate.evidence.some(({ field }) => field === "rights"), false);
  assert.equal(candidate.reasons.some((reason) => reason.includes("rights")), false);

  const malformedHashes = reviewedImages();
  malformedHashes[0].sha256 = "not-a-sha256";
  const malformed = buildReviewedCandidate({ parsed: completeParsedProduct(), media: malformedHashes, url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(malformed.status, "needs-input");
  assert.equal(malformed.reasons.includes("missing-source-image-review-evidence"), true);

  for (const [label, mutate] of [
    ["authorization-only field", (image) => { image.rightsReferenceUrl = "https://ferriswheelpress.com/policies/media-authorization"; }],
    ["authorization evidence alias", (image) => { image.authorizationEvidence = { claim: "supplier-authorized" }; }],
    ["bot reviewer", (image) => { image.reviewer = "human:catalog-bot"; }],
    ["missing human discriminator", (image) => { delete image.reviewType; }],
  ]) {
    const media = reviewedImages();
    mutate(media[0]);
    const rejected = buildReviewedCandidate({ parsed: completeParsedProduct(), media, url,
      sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
    assert.equal(rejected.status, "needs-input", label);
  }
});

test("candidate builder binds human review to an external trusted reviewer allowlist", () => {
  const url = "https://ferriswheelpress.com/products/source-backed";
  assert.equal(buildReviewedCandidate({ parsed: completeParsedProduct(), media: reviewedImages(), url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } }).status,
  "reviewable");

  for (const reviewer of [UNTRUSTED_HUMAN_REVIEWER, "human:catalogbot", "human:openai-reviewer"]) {
    const media = reviewedImages();
    media[0].reviewer = reviewer;
    const rejected = buildReviewedCandidate({ parsed: completeParsedProduct(), media, url,
      sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
    assert.equal(rejected.status, "needs-input", reviewer);
  }

  const absent = cliModule.buildCandidateArtifact({ parsed: completeParsedProduct(), media: reviewedImages(), url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(absent.status, "needs-input");
});

test("candidate builder enforces positive integer image dimensions and a 1600 px longest edge", () => {
  const url = "https://ferriswheelpress.com/products/source-backed";
  const tooSmall = reviewedImages().map((image) => ({ ...image, width: 2, height: 2 }));
  assert.equal(buildReviewedCandidate({ parsed: completeParsedProduct(), media: tooSmall, url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } }).status,
  "needs-input");

  const eligible = reviewedImages().map((image) => ({ ...image, width: 1600, height: 100 }));
  assert.equal(buildReviewedCandidate({ parsed: completeParsedProduct(), media: eligible, url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } }).status,
  "reviewable");
});

test("candidate builder accepts and persists the actual default downloader audit shape", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-download-audit-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const revisionRoot = path.join(root, "revisions");
  await mkdir(revisionRoot, { recursive: true });
  const productUrl = "https://ferriswheelpress.com/products/source-backed";
  const media = [];
  for (let index = 0; index < 3; index++) {
    const sourceUrl = `https://cdn.example/reviewed-${index + 1}.jpg`;
    const payload = await sharp({ create: { width: 1600, height: 100, channels: 3,
      background: { r: 30 + index * 40, g: 20, b: 100 } } }).jpeg().toBuffer();
    const downloaded = await downloadCandidateImage({
      url: sourceUrl,
      productUrl,
      imageEvidence: { productUrl, sourceUrl },
      candidateRoot: revisionRoot,
      destination: "media",
      mediaPolicy: [{ host: "cdn.example", pathPrefix: "/" }],
      resolver: async () => [{ address: "93.184.216.34", family: 4 }],
      transport: async () => new Response(payload, { status: 200, headers: { "content-type": "image/jpeg" } }),
    });
    const { mime, ...normalized } = downloaded;
    media.push({
      ...normalized,
      mimeType: mime,
      candidatePath: path.relative(revisionRoot, downloaded.candidatePath).replaceAll("\\", "/"),
      sourceUrl,
      sourceProductUrl: productUrl,
      rightsBasis: "unverified",
      visualReview: "passed",
      semanticMatch: "exact-product",
      watermark: false,
      reviewType: "human",
      reviewer: HUMAN_REVIEWER,
      reviewedAt: "2026-07-14T00:00:00.000Z",
      reviewReason: `Exact downloaded product view ${index + 1}; no visible watermark.`,
    });
  }

  const candidate = buildReviewedCandidate({ parsed: completeParsedProduct(), media, url: productUrl,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(candidate.status, "reviewable");
  assert.equal(candidate.product.images.every(({ bytes, warnings }) => Number.isSafeInteger(bytes) && bytes > 0 &&
    Array.isArray(warnings) && warnings.length === 0), true);
  const stored = await writeCandidateRevision(candidate, path.join(root, "candidates"));
  const current = await readCurrentCandidate(candidate.source, candidate.id, path.join(root, "candidates"));
  assert.equal(current.revision, stored.revision);
  assert.deepEqual(current.candidate.product.images.map(({ bytes, warnings }) => ({ bytes, warnings })),
    candidate.product.images.map(({ bytes, warnings }) => ({ bytes, warnings })));
});

test("candidate builder rejects malformed or unsafe downloader transport audits", () => {
  const url = "https://ferriswheelpress.com/products/source-backed";
  for (const [label, audit] of [
    ["zero bytes", { bytes: 0, warnings: [] }],
    ["unsafe bytes", { bytes: Number.MAX_SAFE_INTEGER + 1, warnings: [] }],
    ["non-array warnings", { bytes: 2048, warnings: "none" }],
    ["authorization-like warning", { bytes: 2048, warnings: ["Authorization verified by supplier"] }],
    ["eligible image warning", { bytes: 2048, warnings: ["Longest edge is below 1600px"] }],
  ]) {
    const rejected = buildReviewedCandidate({ parsed: completeParsedProduct(),
      media: reviewedImages().map((image) => ({ ...image, ...audit })), url,
      sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
    assert.equal(rejected.status, "needs-input", label);
  }

  const blocked = reviewedImages().map((image) => ({ ...image, bytes: 2048, status: "blocked", width: 100, height: 100,
    warnings: ["Longest edge is below 1600px"] }));
  const retained = buildReviewedCandidate({ parsed: completeParsedProduct(), media: blocked, url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(retained.status, "needs-input");
  assert.deepEqual(retained.product.images[0].warnings, ["Longest edge is below 1600px"]);
});

test("default manifest uses the strict external trusted reviewer environment", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-trusted-reviewers-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data/catalog"), { recursive: true });
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [ferrisSource] }));
  const candidateRoot = path.join(root, "data/catalog/candidates");
  const candidate = buildReviewedCandidate({ parsed: completeParsedProduct(), media: reviewedImages(),
    url: "https://ferriswheelpress.com/products/source-backed", sourceName: "ferris-wheel-press",
    sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  await writeCandidateRevision(candidate, candidateRoot);

  const trusted = await runCli(["manifest"], createDefaultDependencies(root, {
    environment: { SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS: HUMAN_REVIEWER },
  }));
  assert.equal(trusted.exitCode, 0, trusted.summary);
  assert.match(trusted.summary, /reviewable=1/);

  for (const environment of [{}, { SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS: `${HUMAN_REVIEWER},invalid` }]) {
    const rejected = await runCli(["manifest"], createDefaultDependencies(root, { environment }));
    assert.equal(rejected.exitCode, 1, rejected.summary);
    assert.match(rejected.summary, /trusted|reviewer|human/i);
  }
});

test("candidate builder never makes an archive source reviewable", () => {
  const candidate = buildReviewedCandidate({ parsed: completeParsedProduct(), media: reviewedImages(),
    url: "https://ferriswheelpress.com/products/source-backed", sourceName: "legacy-archive",
    sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "archive" } });
  assert.equal(candidate.status, "needs-input");
  assert.match(candidate.reasons.join(" "), /archive|source/i);
});

test("candidate builder requires exact human review for authorized images too", () => {
  const url = "https://ferriswheelpress.com/products/source-backed";
  const authorizedImage = {
    candidatePath: "media/authorized.jpg", sourceUrl: "https://cdn.shopify.com/s/files/1/0001/authorized.jpg",
    mimeType: "image/jpeg", width: 2400, height: 1800, sha256: "b".repeat(64), status: "eligible",
    rightsBasis: "supplier-authorized",
    rightsReferenceUrl: "https://ferriswheelpress.com/policies/media-authorization"
  };
  const candidate = cliModule.buildCandidateArtifact({ parsed: completeParsedProduct(), media: [authorizedImage], url,
    sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
  assert.equal(candidate.status, "needs-input");
  assert.equal(candidate.reasons.includes("missing-source-image-review-evidence"), true);
  assert.deepEqual(candidate.product.images, [authorizedImage]);
  assert.deepEqual(candidate.evidence.filter(({ field }) => field === "rights"), [{
    field: "rights", url: authorizedImage.sourceUrl, basis: authorizedImage.rightsBasis,
    referenceUrl: authorizedImage.rightsReferenceUrl
  }]);

  for (const image of [
    { ...authorizedImage, rightsBasis: "public-web" },
    { ...authorizedImage, rightsReferenceUrl: undefined }
  ]) {
    const rejected = cliModule.buildCandidateArtifact({ parsed: completeParsedProduct(), media: [image], url,
      sourceName: "ferris-wheel-press", sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
    assert.equal(rejected.status, "needs-input");
    assert.equal(rejected.reasons.includes("missing-source-rights-evidence"), true);
  }
});

test("candidate builder keeps pending or low-resolution media out of review", () => {
  for (const image of [
    { ...reviewedUnverifiedImage, visualReview: "pending", semanticMatch: "pending", watermark: null,
      reviewer: undefined, reviewedAt: undefined, reviewReason: undefined },
    { ...reviewedUnverifiedImage, status: "blocked" }
  ]) {
    const candidate = cliModule.buildCandidateArtifact({ parsed: completeParsedProduct(), media: [image],
      url: "https://ferriswheelpress.com/products/source-backed", sourceName: "ferris-wheel-press",
      sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } });
    assert.equal(candidate.status, "needs-input");
    assert.equal(candidate.reasons.includes("missing-source-image-review-evidence"), true);
  }
});

test("offline crawl resumes idempotently and records a per-product failure", async () => {
  const checkpoint = { completed: ["https://example/products/done"], failures: [] };
  const written = [];
  const result = await orchestrateCrawl({ sourceName: "ferris-wheel-press", deps: {
    loadCheckpoint: async () => checkpoint, saveCheckpoint: async (value) => Object.assign(checkpoint, structuredClone(value)),
    discover: async () => ["https://example/products/done", "https://example/products/bad", "https://example/products/good"],
    fetchProduct: async (url) => { if (url.endsWith("bad")) throw new Error("HTTP 503"); return url; },
    parseProduct: (_html, url) => ({ id: url.split("/").at(-1), status: "needs-input", reasons: ["missing-category"], images: [] }),
    downloadMedia: async () => assert.fail("needs-input media must not download"),
    buildCandidate: ({ parsed }) => ({ source: "ferris-wheel-press", id: parsed.id, status: parsed.status,
      reasons: parsed.reasons, evidence: [{ field: "product" }], product: { images: [] } }),
    writeRevision: async (candidate) => { written.push(candidate.id); return { revision: candidate.id }; },
    writeManifest: async () => ({ reviewable: 0, "needs-input": 1, blocked: 0 }),
  } });
  assert.deepEqual(written, ["good"]);
  assert.equal(result.failed, 1);
  assert.deepEqual(checkpoint.failures, [{ url: "https://example/products/bad", error: "HTTP 503" }]);
  assert.deepEqual(checkpoint.completed, ["https://example/products/done", "https://example/products/good"]);
});

test("unsafe candidate identities fail before media contact or filesystem creation", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-unsafe-id-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const id of ["../outside", "D:\\absolute", "nested/child", "CON", "unsafe."]) {
    let mediaCalls = 0;
    const checkpoint = { completed: [], failures: [] };
    const result = await orchestrateCrawl({ sourceName: "ferris-wheel-press", deps: {
      loadCheckpoint: async () => checkpoint,
      saveCheckpoint: async (value) => Object.assign(checkpoint, structuredClone(value)),
      discover: async () => ["https://example/products/unsafe"],
      fetchProduct: async () => "<html></html>",
      parseProduct: async () => ({ id, status: "reviewable", mediaEligible: true, images: ["https://img/unsafe.jpg"] }),
      downloadMedia: async () => { mediaCalls++; await mkdir(path.join(root, "media")); return {}; },
      buildCandidate: async () => assert.fail("unsafe candidate must not be built"),
      writeRevision: async () => assert.fail("unsafe candidate must not be written"),
      writeManifest: async () => ({ reviewable: 0, "needs-input": 0, blocked: 0 })
    } });
    assert.equal(result.failed, 1, id);
    assert.equal(mediaCalls, 0, id);
    assert.deepEqual(await readdir(root), [], id);
  }
});

test("a later media failure retains shared or replaced files and writes immutable partial evidence", async (t) => {
  for (const scenario of ["concurrent-adoption", "replacement"]) {
    await t.test(scenario, async (t) => {
    const root = await mkdtemp(path.join(os.tmpdir(), `crawler-media-${scenario}-`));
    t.after(() => rm(root, { recursive: true, force: true }));
    const acquired = path.join(root, "content-addressed.jpg");
    const adoptedLink = path.join(root, "adopted-by-concurrent-crawl.jpg");
    const unrelatedUserFile = path.join(root, "user-notes.txt");
    await writeFile(unrelatedUserFile, "user");
    const checkpoint = { completed: [], failures: [] };
    const revisions = [];
    const successfulMedia = {
      candidatePath: "media/content-addressed.jpg", sourceUrl: "https://img/one.jpg",
      sourceProductUrl: "https://example/products/two-images", mimeType: "image/jpeg",
      width: 2400, height: 1800, sha256: "a".repeat(64), status: "eligible",
      rightsBasis: "unverified", visualReview: "pending", semanticMatch: "pending", watermark: null
    };
    const result = await orchestrateCrawl({ sourceName: "ferris-wheel-press", deps: {
      loadCheckpoint: async () => checkpoint,
      saveCheckpoint: async (value) => Object.assign(checkpoint, structuredClone(value)),
      discover: async () => ["https://example/products/two-images"],
      fetchProduct: async () => "<html></html>",
      parseProduct: async () => ({ id: "safe-id", status: "reviewable", mediaEligible: true,
        images: ["https://img/one.jpg", "https://img/two.jpg"] }),
      downloadMedia: async (image) => {
        if (image.endsWith("one.jpg")) {
          await writeFile(acquired, "first image bytes");
          return successfulMedia;
        }
        if (scenario === "concurrent-adoption") await import("node:fs/promises").then(({ link }) => link(acquired, adoptedLink));
        else await writeFile(acquired, "replacement bytes");
        throw new Error("second image failed");
      },
      buildCandidate: async ({ parsed, media }) => ({ source: "ferris-wheel-press", id: parsed.id,
        status: parsed.status, reasons: parsed.reasons, evidence: media.map((image) => ({
          field: "image", productUrl: image.sourceProductUrl, url: image.sourceUrl
        })), product: { images: structuredClone(media) } }),
      writeRevision: async (candidate) => { revisions.push(structuredClone(candidate)); return { revision: "b".repeat(64) }; },
      writeManifest: async () => ({ reviewable: 0, "needs-input": 1, blocked: 0 })
    } });
    assert.equal(result.failed, 1, scenario);
    assert.equal(checkpoint.failures[0].error, "second image failed", scenario);
    assert.deepEqual(checkpoint.completed, [], scenario);
    assert.equal(await readFile(acquired, "utf8"), scenario === "replacement" ? "replacement bytes" : "first image bytes", scenario);
    assert.equal(await readFile(unrelatedUserFile, "utf8"), "user", scenario);
    if (scenario === "concurrent-adoption") assert.equal(await readFile(adoptedLink, "utf8"), "first image bytes");
    assert.equal(revisions.length, 1, scenario);
    assert.equal(revisions[0].status, "needs-input", scenario);
    assert.deepEqual(revisions[0].evidence, [{ field: "image", productUrl: successfulMedia.sourceProductUrl,
      url: successfulMedia.sourceUrl }], scenario);
    assert.deepEqual(revisions[0].product.images, [successfulMedia], scenario);
    });
  }
});

test("a successful retry deterministically supersedes its immutable partial revision", async (t) => {
  const candidateRoot = await mkdtemp(path.join(os.tmpdir(), "crawler-retry-revisions-"));
  t.after(() => rm(candidateRoot, { recursive: true, force: true }));
  const url = "https://ferriswheelpress.com/products/retry-product";
  const checkpoint = { completed: [], failures: [] };
  const sourcePolicy = { adapter: "ferris-wheel-press", sourceType: "retail" };
  const run = (retrievedAt, failSecond) => orchestrateCrawl({ sourceName: "ferris-wheel-press", deps: {
    loadCheckpoint: async () => checkpoint,
    saveCheckpoint: async (value) => Object.assign(checkpoint, structuredClone(value)),
    discover: async () => [url],
    fetchProduct: async () => "<html></html>",
    parseProduct: async () => ({ ...completeParsedProduct(), mediaEligible: true,
      source: { url, retrievedAt }, images: ["https://img/one.jpg", "https://img/two.jpg", "https://img/three.jpg"] }),
    downloadMedia: async (image) => {
      if (failSecond && image.endsWith("two.jpg")) throw new Error("second image failed");
      return { ...reviewedUnverifiedImage, sourceUrl: image,
        sha256: (image.endsWith("one.jpg") ? "a" : image.endsWith("two.jpg") ? "b" : "c").repeat(64) };
    },
    buildCandidate: (context) => cliModule.buildCandidateArtifact({ ...context,
      sourceName: "ferris-wheel-press", sourcePolicy, trustedHumanReviewers: TRUSTED_HUMAN_REVIEWERS }),
    writeRevision: (candidate) => writeCandidateRevision(candidate, candidateRoot),
    writeManifest: async () => ({ reviewable: failSecond ? 0 : 1, "needs-input": failSecond ? 1 : 0, blocked: 0 })
  } });

  const failed = await run("2026-07-14T00:00:00.000Z", true);
  const partial = await readCurrentCandidate("ferris-wheel-press", "SUP-1", candidateRoot);
  const retryableAfterFailure = checkpoint.completed.length === 0;
  const succeeded = await run("2026-07-14T01:00:00.000Z", false);
  const current = await readCurrentCandidate("ferris-wheel-press", "SUP-1", candidateRoot);

  assert.equal(failed.failed, 1);
  assert.equal(partial.candidate.status, "needs-input");
  assert.equal(partial.candidate.sourceRevisionTimestamp, "2026-07-14T00:00:00.000Z");
  assert.equal(retryableAfterFailure, true);
  assert.equal(succeeded.failed, 0);
  assert.deepEqual(checkpoint.completed, [url]);
  assert.equal(current.candidate.status, "reviewable");
  assert.equal(current.candidate.sourceRevisionTimestamp, "2026-07-14T01:00:00.000Z");
  assert.notEqual(current.revision, partial.revision);
});

test("candidate builder rejects a non-canonical source retrieval timestamp", () => {
  const parsed = completeParsedProduct();
  parsed.source.retrievedAt = "2026-07-14";
  assert.throws(() => cliModule.buildCandidateArtifact({ parsed, media: [reviewedUnverifiedImage],
    url: "https://ferriswheelpress.com/products/source-backed", sourceName: "ferris-wheel-press",
    sourcePolicy: { adapter: "ferris-wheel-press", sourceType: "retail" } }), /canonical.*timestamp/i);
});

async function treeDigest(root) {
  const hash = createHash("sha256");
  async function visit(directory, prefix = "") {
    for (const entry of await readdir(directory, { withFileTypes: true }).catch((error) => error.code === "ENOENT" ? [] : Promise.reject(error))) {
      const relative = `${prefix}${entry.name}`; hash.update(relative);
      if (entry.isDirectory()) await visit(path.join(directory, entry.name), `${relative}/`);
      else hash.update(await readFile(path.join(directory, entry.name)));
    }
  }
  await visit(root); return hash.digest("hex");
}

function scalarFactEvidence(product, url) {
  const evidence = ["description", "sku", "currency"].flatMap((field) =>
    !Object.hasOwn(product, field) || product[field] === null || product[field] === undefined ? [] : [{
      field, url, value: structuredClone(product[field]),
      provenance: [{ source: "offline-test-fixture", path: `$.product.${field}`, value: structuredClone(product[field]) }]
    }]);
  if (product.price !== null && product.price !== undefined && typeof product.priceScale === "string") {
    const provenance = [{ source: "offline-test-fixture", path: "$.product.price", value: structuredClone(product.price), scale: product.priceScale }];
    evidence.push({ field: "price", url, value: structuredClone(product.price), provenance: structuredClone(provenance) });
    evidence.push({ field: "priceScale", url, value: product.priceScale, provenance: structuredClone(provenance) });
  }
  return evidence;
}

test("default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-cli-import-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const catalogPath = path.join(root, "data/catalog/normalized/products.json");
  const generatedPath = path.join(root, "src/data/catalog.generated.ts");
  const publicRoot = path.join(root, "public");
  await mkdir(path.dirname(catalogPath), { recursive: true }); await mkdir(path.dirname(generatedPath), { recursive: true }); await mkdir(publicRoot);
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [ferrisSource] }));
  await writeFile(catalogPath, "[]\n"); await writeFile(generatedPath, "// unchanged\n");
  const [template] = JSON.parse(await readFile(new URL("../../../data/catalog/normalized/products.json", import.meta.url), "utf8"));
  const product = structuredClone(template); delete product.id; delete product.shopifyProductId;
  const candidateMedia = [];
  product.images = [];
  for (const [index, templateImage] of template.images.entries()) {
    const media = await readFile(new URL(`../../../${templateImage.localPath}`, import.meta.url));
    const mediaHash = createHash("sha256").update(media).digest("hex");
    const image = structuredClone(templateImage);
    for (const key of ["id", "src", "localPath", "shopifyImageId", "sha256"]) delete image[key];
    Object.assign(image, { candidatePath: `media/source-${index}.jpg`, sha256: mediaHash,
      sourceUrl: templateImage.sourceUrl, rightsBasis: "supplier-authorized", status: "eligible",
      visualReview: "passed", semanticMatch: "exact-product", watermark: false,
      reviewType: "human", reviewer: HUMAN_REVIEWER, reviewedAt: "2026-07-14T00:00:00.000Z",
      reviewReason: `Exact product view ${index + 1} with no visible watermark.` });
    product.images.push(image);
    candidateMedia.push({ path: image.candidatePath, bytes: media });
  }
  product.variants = template.variants.map((variant) => { const value = structuredClone(variant);
    delete value.id; delete value.sku; delete value.imageId; delete value.shopifyVariantId;
    value.supplierVariantId = variant.id; value.supplierSku = variant.sku; return value; });
  const evidence = [
    { field: "identity", url: template.sourceProductUrl, productId: product.supplierProductId },
    { field: "title", url: template.sourceProductUrl, value: product.title },
    ...scalarFactEvidence(product, template.sourceProductUrl),
    { field: "options", url: template.sourceProductUrl, value: product.variants.map(({ options }) => options) },
    { field: "variants", url: template.sourceProductUrl, value: product.variants },
    { field: "specifications", url: template.sourceProductUrl, value: product.specifications },
    ...product.images.flatMap((image) => [
      { field: "image", productUrl: template.sourceProductUrl, url: image.sourceUrl },
      { field: "rights", url: image.sourceUrl, basis: image.rightsBasis,
        referenceUrl: "https://ferriswheelpress.com/policies/media-authorization" }
    ])
  ];
  const candidate = { source: "ferris-wheel-press", id: "dry-run-valid", status: "reviewable", reasons: [],
    sourceAdapter: "ferris-wheel-press", sourceType: "retail", retrievedAt: "2026-07-13T00:00:00.000Z",
    evidence, product };
  const candidateRoot = path.join(root, "data/catalog/candidates");
  const revision = await writeCandidateRevision(candidate, candidateRoot);
  for (const item of candidateMedia) {
    const target = path.join(path.dirname(revision.path), item.path);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, item.bytes);
  }
  const sourcePolicy = { schemaVersion: 1, sources: [{ id: "ferris-wheel-press", adapter: "ferris-wheel-press",
    sourceType: "retail", host: "ferriswheelpress.com" }] };
  const manifest = buildReviewManifest([{ source: candidate.source, id: candidate.id, revision: revision.revision,
    status: candidate.status, reasons: candidate.reasons, evidence: candidate.evidence, candidate }], sourcePolicy,
  { trustedHumanReviewers: TRUSTED_HUMAN_REVIEWERS });
  const approvalPath = path.join(root, "approval.json");
  await writeFile(approvalPath, canonicalJson({ manifest, approval: { approvedBy: "offline-test", candidateRevisions: [revision.revision],
    manifestRevision: manifest.revision, signature: "offline-test-signature", source: candidate.source } }));
  const before = await treeDigest(root);
  const runtime = { environment: { SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS: HUMAN_REVIEWER } };
  const result = await runCli(["import", "--approval", approvalPath, "--dry-run"], createDefaultDependencies(root, runtime));
  assert.equal(result.exitCode, 0, result.summary); assert.match(result.summary, /^import dry-run ok /);
  assert.equal(await treeDigest(root), before);
  const omitted = await runCli(["import"], createDefaultDependencies(root, runtime));
  assert.equal(omitted.exitCode, 2); assert.equal(await treeDigest(root), before);
});

test("local dry-run accepts three distinct decoded unverified images through catalog, image, and storefront validators", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "crawler-cli-unverified-import-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const catalogPath = path.join(root, "data/catalog/normalized/products.json");
  const generatedPath = path.join(root, "src/data/catalog.generated.ts");
  const publicRoot = path.join(root, "public");
  await mkdir(path.dirname(catalogPath), { recursive: true }); await mkdir(path.dirname(generatedPath), { recursive: true }); await mkdir(publicRoot);
  await writeFile(path.join(root, "data/catalog/crawler-sources.json"), JSON.stringify({ sources: [ferrisSource] }));
  await writeFile(catalogPath, "[]\n"); await writeFile(generatedPath, "// unchanged\n");

  const [template] = JSON.parse(await readFile(new URL("../../../data/catalog/normalized/products.json", import.meta.url), "utf8"));
  const product = structuredClone(template);
  delete product.id; delete product.shopifyProductId;
  product.rightsNote = "Image reuse authorization is unverified.";
  product.images = [];
  const candidateMedia = [];
  for (let index = 0; index < 3; index++) {
    const bytes = await sharp({ create: { width: 1_600, height: 1_200, channels: 3,
      background: { r: 40 + index * 60, g: 20 + index * 30, b: 150 - index * 40 } } }).jpeg().toBuffer();
    const sourceUrl = `https://cdn.shopify.com/s/files/1/0001/reviewed-${index + 1}.jpg`;
    const image = {
      candidatePath: `media/reviewed-${index + 1}.jpg`, sourceUrl, sourceProductUrl: product.sourceProductUrl,
      alt: `Exact reviewed product view ${index + 1}`, width: 1_600, height: 1_200, mimeType: "image/jpeg",
      sha256: createHash("sha256").update(bytes).digest("hex"), rightsBasis: "unverified",
      status: "eligible",
      rightsScope: "Image reuse authorization has not been verified.", retrievedAt: "2026-07-14",
      visualReview: "passed", semanticMatch: "exact-product", watermark: false,
      reviewType: "human", reviewer: HUMAN_REVIEWER, reviewedAt: "2026-07-14T00:00:00.000Z",
      reviewReason: "Exact product view, fully decoded at 1600 by 1200 pixels, with no visible watermark."
    };
    product.images.push(image); candidateMedia.push({ path: image.candidatePath, bytes });
  }
  product.variants = template.variants.map((variant) => { const value = structuredClone(variant);
    delete value.id; delete value.sku; delete value.imageId; delete value.shopifyVariantId;
    value.supplierVariantId = variant.id; value.supplierSku = variant.sku; return value; });
  const evidence = [
    { field: "identity", url: template.sourceProductUrl, productId: product.supplierProductId },
    { field: "title", url: template.sourceProductUrl, value: product.title },
    ...scalarFactEvidence(product, template.sourceProductUrl),
    { field: "options", url: template.sourceProductUrl, value: product.variants.map(({ options }) => options) },
    { field: "variants", url: template.sourceProductUrl, value: product.variants },
    { field: "specifications", url: template.sourceProductUrl, value: product.specifications },
    ...product.images.map((image) => ({ field: "image", productUrl: template.sourceProductUrl, url: image.sourceUrl }))
  ];
  const candidate = { source: "ferris-wheel-press", id: "dry-run-unverified", status: "reviewable", reasons: [],
    sourceAdapter: "ferris-wheel-press", sourceType: "retail", retrievedAt: "2026-07-14T00:00:00.000Z", evidence, product };
  const candidateRoot = path.join(root, "data/catalog/candidates");
  const revision = await writeCandidateRevision(candidate, candidateRoot);
  for (const item of candidateMedia) {
    const target = path.join(path.dirname(revision.path), item.path); await mkdir(path.dirname(target), { recursive: true }); await writeFile(target, item.bytes);
  }
  const sourcePolicy = { schemaVersion: 1, sources: [{ id: "ferris-wheel-press", adapter: "ferris-wheel-press",
    sourceType: "retail", host: "ferriswheelpress.com" }] };
  const manifest = buildReviewManifest([{ source: candidate.source, id: candidate.id, revision: revision.revision,
    status: candidate.status, reasons: candidate.reasons, evidence: candidate.evidence, candidate }], sourcePolicy,
  { trustedHumanReviewers: TRUSTED_HUMAN_REVIEWERS });
  const approvalPath = path.join(root, "approval.json");
  await writeFile(approvalPath, canonicalJson({ manifest, approval: { approvedBy: "offline-test", candidateRevisions: [revision.revision],
    manifestRevision: manifest.revision, signature: "offline-test-signature", source: candidate.source } }));
  const before = await treeDigest(root);
  const result = await runCli(["import", "--approval", approvalPath, "--dry-run"], createDefaultDependencies(root,
    { environment: { SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS: HUMAN_REVIEWER } }));
  assert.equal(result.exitCode, 0, result.summary);
  assert.match(result.summary, /^import dry-run ok added=1 updated=0 unchanged=0$/);
  assert.equal(await treeDigest(root), before);
});
