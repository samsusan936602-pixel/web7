import assert from "node:assert/strict";
import { test } from "node:test";

import { orchestrateCrawl, runCli } from "./cli.mjs";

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

test("crawl invokes only the crawl pipeline and prints a deterministic summary", async () => {
  const { deps, calls } = harness();
  const result = await runCli(["crawl", "--source", "ferris-wheel-press"], deps);
  assert.equal(result.exitCode, 0);
  assert.equal(result.summary, "crawl ok source=ferris-wheel-press discovered=2 written=2 blocked=1");
  assert.deepEqual(calls, [["crawl", { source: "ferris-wheel-press" }]]);
});

test("manifest cannot crawl, approve, or import", async () => {
  const { deps, calls } = harness();
  const result = await runCli(["manifest"], deps);
  assert.equal(result.exitCode, 0);
  assert.equal(result.summary, "manifest ok reviewable=1 needs-input=0 blocked=1");
  assert.deepEqual(calls, [["manifest"]]);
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
    loadCheckpoint: async () => state,
    saveCheckpoint: async (value) => { Object.assign(state, structuredClone(value)); calls.push("checkpoint"); },
    discover: async () => ["https://example/products/own", "https://example/products/licensed"],
    fetchProduct: async (url) => `<html>${url}</html>`,
    parseProduct: (_html, url) => ({ id: url.split("/").at(-1), status: url.endsWith("licensed") ? "blocked" : "reviewable",
      reasons: url.endsWith("licensed") ? ["licensed-or-third-party-ip"] : [], images: url.endsWith("own") ? ["https://img/own.jpg"] : [] }),
    downloadMedia: async (_image, id) => { calls.push(`media:${id}`); return { candidatePath: "media/a.jpg", sha256: "a".repeat(64) }; },
    buildCandidate: ({ parsed, media }) => ({ source: "ferris-wheel-press", id: parsed.id, status: parsed.status,
      reasons: parsed.reasons, evidence: [{ field: "product" }], product: { images: media } }),
    writeRevision: async (candidate) => { calls.push(`revision:${candidate.id}`); return { revision: candidate.id }; },
    writeManifest: async (records) => { calls.push(`manifest:${records.length}`); return { reviewable: 1, "needs-input": 0, blocked: 1 }; },
    importApproved: async () => { throw new Error("crawl imported"); },
  } });
  assert.deepEqual(result, { discovered: 2, written: 2, blocked: 1, failed: 0,
    summary: { reviewable: 1, "needs-input": 0, blocked: 1 } });
  assert.deepEqual(calls.filter((x) => x.startsWith("media")), ["media:own"]);
  assert.equal(state.completed.length, 2);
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
