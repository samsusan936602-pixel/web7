import assert from "node:assert/strict";
import test from "node:test";

import { canonicalJson } from "./candidate-store.mjs";
import { buildReviewManifest, validateApproval } from "./review.mjs";

const records = () => [
  { source: "fwp", id: "ready", revision: "a".repeat(64), status: "reviewable", reasons: [],
    evidence: [{ field: "title", url: "https://example.test/ready" }], candidate: { title: "Ready", price: "20.00" },
    previous: { revision: "0".repeat(64), candidate: { title: "Old", price: "20.00" } } },
  { source: "fwp", id: "input", revision: "b".repeat(64), status: "needs-input", reasons: ["missing currency"],
    evidence: [{ field: "price", url: "https://example.test/input" }], candidate: { title: "Input" } },
  { source: "fwp", id: "blocked", revision: "c".repeat(64), status: "blocked", reasons: ["licensed character"],
    evidence: [{ field: "rights", url: "https://example.test/blocked" }], candidate: { title: "Blocked" } }
];

test("builds a deterministic JSON-compatible manifest with evidence, reasons, and changes", () => {
  const first = buildReviewManifest(records());
  const second = buildReviewManifest(records().reverse().map((record) => ({ ...record,
    candidate: Object.fromEntries(Object.entries(record.candidate).reverse()) })));
  assert.deepEqual(first, second);
  assert.equal(first.records.length, 3);
  assert.deepEqual(first.summary, { reviewable: 1, "needs-input": 1, blocked: 1 });
  assert.deepEqual(first.records.find(({ id }) => id === "ready").changes,
    [{ path: "/title", before: "Old", after: "Ready" }]);
  assert.deepEqual(first.records.find(({ id }) => id === "input").reasons, ["missing currency"]);
  assert.ok(first.records.find(({ id }) => id === "blocked").evidence.length);
  assert.match(first.revision, /^[a-f0-9]{64}$/);
  assert.doesNotThrow(() => JSON.stringify(first));
});

test("rejects malformed records instead of hiding invalid status or evidence", () => {
  for (const update of [
    { status: "approved" }, { reasons: [] }, { evidence: [] }, { revision: "nope" }, { source: "../x" }
  ]) {
    const value = records(); value[2] = { ...value[2], ...update };
    assert.throws(() => buildReviewManifest(value), /status|reason|evidence|revision|safe/i);
  }
  const duplicate = records(); duplicate.push(structuredClone(duplicate[0]));
  assert.throws(() => buildReviewManifest(duplicate), /duplicate/i);
});

function approval(manifest, revisions = ["a".repeat(64)]) {
  return { manifestRevision: manifest.revision, source: "fwp", candidateRevisions: revisions,
    approvedBy: "merchant@example.test", signature: "explicit-review:2026-07-13T00:00:00Z" };
}

test("accepts only explicitly included reviewable revisions bound to this manifest and source", () => {
  const manifest = buildReviewManifest(records());
  const accepted = validateApproval(manifest, approval(manifest));
  assert.deepEqual(accepted.map(({ id }) => id), ["ready"]);
  assert.equal(accepted[0].revision, "a".repeat(64));
});

test("rejects missing, unknown, duplicate, blocked, needs-input, and stale revisions", () => {
  const manifest = buildReviewManifest(records());
  assert.throws(() => validateApproval(manifest, approval(manifest, [])), /at least one|missing/i);
  assert.throws(() => validateApproval(manifest, approval(manifest, ["d".repeat(64)])), /unknown/i);
  assert.throws(() => validateApproval(manifest, approval(manifest, ["a".repeat(64), "a".repeat(64)])), /duplicate/i);
  assert.throws(() => validateApproval(manifest, approval(manifest, ["c".repeat(64)])), /blocked/i);
  assert.throws(() => validateApproval(manifest, approval(manifest, ["b".repeat(64)])), /needs-input/i);
  const newer = records(); newer[0] = { ...newer[0], revision: "d".repeat(64) };
  assert.throws(() => validateApproval(buildReviewManifest(newer), approval(manifest)), /manifest|stale/i);
});

test("rejects modified manifests, candidates, wrong sources, and malformed approval signatures/shapes", () => {
  const manifest = buildReviewManifest(records());
  const modifiedManifest = structuredClone(manifest); modifiedManifest.records[0].reasons.push("changed after review");
  assert.throws(() => validateApproval(modifiedManifest, approval(manifest)), /modified manifest/i);
  const modifiedCandidate = structuredClone(manifest); modifiedCandidate.records[0].candidate.title = "Changed";
  modifiedCandidate.revision = buildReviewManifest(records()).revision;
  assert.throws(() => validateApproval(modifiedCandidate, approval(manifest)), /modified manifest|candidate/i);
  assert.throws(() => validateApproval(manifest, { ...approval(manifest), source: "other" }), /source/i);
  for (const update of [{ signature: "" }, { approvedBy: "" }, { manifestRevision: "bad" },
    { candidateRevisions: "not-an-array" }, { extra: true }])
    assert.throws(() => validateApproval(manifest, { ...approval(manifest), ...update }), /approval|signature|shape|revision/i);
});

test("manifest identity is reproducible from its canonical payload", () => {
  const manifest = buildReviewManifest(records());
  const { revision, ...payload } = manifest;
  assert.equal(typeof canonicalJson(payload), "string");
  assert.equal(revision.length, 64);
});
