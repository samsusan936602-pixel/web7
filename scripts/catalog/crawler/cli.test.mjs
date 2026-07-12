import assert from "node:assert/strict";
import { test } from "node:test";

import { runCli } from "./cli.mjs";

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
