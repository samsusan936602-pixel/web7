import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { writeCandidateRevision } from "./candidate-store.mjs";

async function sandbox(t) {
  const parent = await mkdtemp(path.join(tmpdir(), "candidate-store-"));
  t.after(() => rm(parent, { recursive: true, force: true }));
  return { parent, root: path.join(parent, "data", "catalog", "candidates") };
}

const candidate = () => ({ source: "ferris-wheel-press", id: "ink-1", status: "reviewable",
  product: { title: "Blue Ink", price: { amount: "20.00", currency: "CAD" } },
  evidence: [{ url: "https://example.test/ink-1", field: "title" }], reasons: [] });

test("uses canonical JSON for stable content identity without mutating input", async (t) => {
  const { root } = await sandbox(t);
  const firstInput = candidate();
  const before = structuredClone(firstInput);
  const first = await writeCandidateRevision(firstInput, root);
  const reordered = { evidence: firstInput.evidence, product: { price: { currency: "CAD", amount: "20.00" }, title: "Blue Ink" },
    reasons: [], status: "reviewable", id: "ink-1", source: "ferris-wheel-press" };
  const second = await writeCandidateRevision(reordered, root);
  assert.equal(first.revision, second.revision);
  assert.equal(first.created, true);
  assert.equal(second.created, false);
  assert.deepEqual(firstInput, before);
  assert.deepEqual(JSON.parse(await readFile(first.path, "utf8")), before);
});

test("preserves earlier revisions and resumes when the current pointer is absent or stale", async (t) => {
  const { root } = await sandbox(t);
  const first = await writeCandidateRevision(candidate(), root);
  const changed = candidate(); changed.product.title = "Blue Ink 2026";
  const second = await writeCandidateRevision(changed, root);
  assert.notEqual(first.revision, second.revision);
  assert.deepEqual(JSON.parse(await readFile(first.path, "utf8")), candidate());
  await rm(second.currentPath);
  const resumed = await writeCandidateRevision(changed, root);
  assert.equal(resumed.revision, second.revision);
  assert.equal(resumed.created, false);
  assert.equal((await readFile(resumed.currentPath, "utf8")).trim(), second.revision);
});

test("publishes concurrent identical revisions atomically without temporary residue", async (t) => {
  const { root } = await sandbox(t);
  const results = await Promise.all(Array.from({ length: 8 }, () => writeCandidateRevision(candidate(), root)));
  assert.equal(new Set(results.map(({ revision }) => revision)).size, 1);
  const revisionDir = path.dirname(results[0].path);
  assert.deepEqual((await readdir(revisionDir)).filter((name) => name.startsWith(".")), []);
  assert.deepEqual(JSON.parse(await readFile(results[0].path, "utf8")), candidate());
});

test("rejects unsafe identities, non-JSON values, prototype keys, and symlink escape routes", async (t) => {
  const { parent, root } = await sandbox(t);
  for (const value of [
    { ...candidate(), id: "../outside" },
    { ...candidate(), source: "C:\\outside" },
    { ...candidate(), product: { amount: undefined } },
    { ...candidate(), product: { amount: 1n } },
    JSON.parse('{"source":"safe","id":"x","__proto__":{"polluted":true}}')
  ]) await assert.rejects(writeCandidateRevision(value, root), /safe|JSON|unsupported|prototype/i);
  const outside = path.join(parent, "outside");
  await mkdir(outside, { recursive: true });
  await mkdir(path.dirname(root), { recursive: true });
  await symlink(outside, root, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(writeCandidateRevision(candidate(), root), /symbolic link|junction|reparse/i);
  assert.deepEqual(await readdir(outside), []);
  assert.equal((await lstat(root)).isSymbolicLink(), true);
});

test("never overwrites a pre-planted revision artifact", async (t) => {
  const { root } = await sandbox(t);
  const initial = await writeCandidateRevision(candidate(), root);
  await writeFile(initial.path, "tampered\n");
  await assert.rejects(writeCandidateRevision(candidate(), root), /collision|does not match/i);
});
