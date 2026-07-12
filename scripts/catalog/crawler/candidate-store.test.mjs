import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { canonicalJson, readCurrentCandidate, writeCandidateRevision } from "./candidate-store.mjs";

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

test("preserves earlier revisions and idempotently resumes immutable publication", async (t) => {
  const { root } = await sandbox(t);
  const first = await writeCandidateRevision(candidate(), root);
  const changed = candidate(); changed.product.title = "Blue Ink 2026";
  const second = await writeCandidateRevision(changed, root);
  assert.notEqual(first.revision, second.revision);
  assert.deepEqual(JSON.parse(await readFile(first.path, "utf8")), candidate());
  const resumed = await writeCandidateRevision(changed, root);
  assert.equal(resumed.revision, second.revision);
  assert.equal(resumed.created, false);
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

test("rejects symbols, non-enumerable properties, and accessors during canonicalization", () => {
  const symbol = { ok: true }; symbol[Symbol("hidden")] = 1;
  const arraySymbol = [1]; arraySymbol[Symbol("hidden")] = 2;
  const hidden = { ok: true }; Object.defineProperty(hidden, "hidden", { value: 1 });
  const accessor = { ok: true }; Object.defineProperty(accessor, "value", { enumerable: true, get: () => 1 });
  for (const value of [symbol, arraySymbol, hidden, accessor]) assert.throws(() => canonicalJson(value), /symbol|enumerable|accessor|data propert/i);
});

test("selects current deterministically from immutable verified revisions without pointers or locks", async (t) => {
  const { root: baseRoot } = await sandbox(t);
  const older = { ...candidate(), product: { title: "Older" }, sourceRevisionTimestamp: "2026-07-01T00:00:00.000Z" };
  const newerA = { ...candidate(), product: { title: "New A" }, sourceRevisionTimestamp: "2026-07-02T00:00:00.000Z" };
  const newerB = { ...candidate(), product: { title: "New B" }, sourceRevisionTimestamp: "2026-07-02T00:00:00.000Z" };
  const schedules = [[newerB, older, newerA], [older, newerA, newerB], [newerA, newerB, older]];
  const selections = [];
  for (const [index, schedule] of schedules.entries()) {
    const root = path.join(baseRoot, `schedule-${index}`);
    const writes = await Promise.all(schedule.map((value) => writeCandidateRevision(value, root)));
    const newest = writes.filter((_item, writeIndex) => schedule[writeIndex] !== older).map(({ revision }) => revision).sort().at(-1);
    const selected = await readCurrentCandidate("ferris-wheel-press", "ink-1", root);
    assert.equal(selected.revision, newest);
    assert.equal("currentPath" in selected, false);
    const directory = path.dirname(writes[0].path);
    await writeFile(path.join(directory, ".interrupted.tmp"), "partial");
    await writeFile(path.join(directory, "stale.txt"), "old pointer");
    selections.push((await readCurrentCandidate("ferris-wheel-press", "ink-1", root)).revision);
    assert.deepEqual((await readdir(path.dirname(directory))).filter((name) => name.includes("lock") || name === "current"), []);
  }
  assert.equal(new Set(selections).size, 1);
});

test("falls back to revision hash and uses Unicode code-unit ordering", async (t) => {
  const { root } = await sandbox(t);
  const inputs = [{ ...candidate(), product: { title: "\u00e9" } }, { ...candidate(), product: { title: "\ud83d\ude00" } }];
  const results = [];
  for (const input of inputs.reverse()) results.push(await writeCandidateRevision(input, root));
  const expected = results.map(({ revision }) => revision).sort().at(-1);
  assert.equal((await readCurrentCandidate("ferris-wheel-press", "ink-1", root)).revision, expected);
});

test("rejects hash-named symlink revision entries without reading or returning outside paths", async (t) => {
  const { parent, root } = await sandbox(t);
  const value = candidate();
  const bytes = canonicalJson(value);
  const revision = createHash("sha256").update(bytes).digest("hex");
  const outside = path.join(parent, "outside.json");
  await writeFile(outside, bytes);
  const revisions = path.join(root, value.source, value.id, "revisions");
  await mkdir(revisions, { recursive: true });
  const planted = path.join(revisions, `${revision}.json`);
  let outsideMarker = outside;
  try { await symlink(outside, planted, "file"); }
  catch (error) {
    if (error.code !== "EPERM") throw error;
    const outsideDirectory = path.join(parent, "outside-directory");
    await mkdir(outsideDirectory);
    outsideMarker = path.join(outsideDirectory, "candidate.json");
    await writeFile(outsideMarker, bytes);
    await symlink(outsideDirectory, planted, "junction");
  }
  await assert.rejects(writeCandidateRevision(value, root), /regular|symbolic link|reparse/i);
  await assert.rejects(readCurrentCandidate(value.source, value.id, root), /regular|symbolic link|reparse/i);
  assert.equal((await lstat(planted)).isSymbolicLink(), true);
  assert.equal(await readFile(outsideMarker, "utf8"), bytes);
});
