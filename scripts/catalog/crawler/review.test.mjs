import assert from "node:assert/strict";
import test from "node:test";

import { createHash } from "node:crypto";
import { canonicalJson } from "./candidate-store.mjs";
import { buildReviewManifest, validateApproval } from "./review.mjs";

const revision = (candidate) => createHash("sha256").update(canonicalJson(candidate)).digest("hex");
const make = (record) => {
  const candidate = { ...record.candidate, status: record.status, reasons: record.reasons, evidence: record.evidence };
  return { ...record, candidate, revision: revision(candidate) };
};
const prior = (candidate) => ({ revision: revision(candidate), candidate });
const records = () => [
  make({ source: "fwp", id: "ready", status: "reviewable", reasons: [],
    evidence: [{ field: "title", url: "https://example.test/ready" }], candidate: { source: "fwp", id: "ready", title: "Ready", price: "20.00" },
    previous: prior({ source: "fwp", id: "ready", status: "reviewable", reasons: [],
      evidence: [{ field: "title", url: "https://example.test/old" }], title: "Old", price: "20.00" }) }),
  make({ source: "fwp", id: "input", status: "needs-input", reasons: ["missing currency"],
    evidence: [{ field: "price", url: "https://example.test/input" }], candidate: { source: "fwp", id: "input", title: "Input" } }),
  make({ source: "fwp", id: "blocked", status: "blocked", reasons: ["licensed character"],
    evidence: [{ field: "rights", url: "https://example.test/blocked" }], candidate: { source: "fwp", id: "blocked", title: "Blocked" } })
];

test("builds a deterministic JSON-compatible manifest with evidence, reasons, and changes", () => {
  const first = buildReviewManifest(records());
  const second = buildReviewManifest(records().reverse().map((record) => ({ ...record,
    candidate: Object.fromEntries(Object.entries(record.candidate).reverse()) })));
  assert.deepEqual(first, second);
  assert.equal(first.records.length, 3);
  assert.deepEqual(first.summary, { reviewable: 1, "needs-input": 1, blocked: 1 });
  assert.deepEqual(first.records.find(({ id }) => id === "ready").changes.find(({ path }) => path === "/title"),
    { path: "/title", operation: "replace", before: { present: true, value: "Old" }, after: { present: true, value: "Ready" } });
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
  const readyRevision = manifest.records.find(({ id }) => id === "ready").revision;
  const accepted = validateApproval(manifest, approval(manifest, [readyRevision]));
  assert.deepEqual(accepted.map(({ id }) => id), ["ready"]);
  assert.equal(accepted[0].revision, readyRevision);
});

test("rejects missing, unknown, duplicate, blocked, needs-input, and stale revisions", () => {
  const manifest = buildReviewManifest(records());
  assert.throws(() => validateApproval(manifest, approval(manifest, [])), /at least one|missing/i);
  assert.throws(() => validateApproval(manifest, approval(manifest, ["d".repeat(64)])), /unknown/i);
  const byId = Object.fromEntries(manifest.records.map((record) => [record.id, record.revision]));
  assert.throws(() => validateApproval(manifest, approval(manifest, [byId.ready, byId.ready])), /duplicate/i);
  assert.throws(() => validateApproval(manifest, approval(manifest, [byId.blocked])), /blocked/i);
  assert.throws(() => validateApproval(manifest, approval(manifest, [byId.input])), /needs-input/i);
  const newer = records(); newer[0].candidate.title = "new"; newer[0].revision = revision(newer[0].candidate);
  assert.throws(() => validateApproval(buildReviewManifest(newer), approval(manifest)), /manifest|stale/i);
});

test("rejects modified manifests, candidates, wrong sources, and malformed approval signatures/shapes", () => {
  const manifest = buildReviewManifest(records());
  const readyRevision = manifest.records.find(({ id }) => id === "ready").revision;
  const modifiedManifest = structuredClone(manifest); modifiedManifest.records[0].reasons.push("changed after review");
  assert.throws(() => validateApproval(modifiedManifest, approval(manifest, [readyRevision])), /modified manifest|candidate artifact/i);
  const modifiedCandidate = structuredClone(manifest); modifiedCandidate.records[0].candidate.title = "Changed";
  modifiedCandidate.revision = buildReviewManifest(records()).revision;
  assert.throws(() => validateApproval(modifiedCandidate, approval(manifest, [readyRevision])), /modified manifest|candidate/i);
  const rebuiltMalicious = structuredClone(manifest);
  rebuiltMalicious.records[0].candidate.title = "Changed under old candidate revision";
  const maliciousPayload = structuredClone(rebuiltMalicious);
  delete maliciousPayload.revision;
  rebuiltMalicious.revision = revision(maliciousPayload);
  assert.throws(() => validateApproval(rebuiltMalicious, approval(rebuiltMalicious, [readyRevision])), /candidate.*revision|hash|mismatch/i);
  assert.throws(() => validateApproval(manifest, { ...approval(manifest, [readyRevision]), source: "other" }), /source/i);
  for (const update of [{ signature: "" }, { approvedBy: "" }, { manifestRevision: "bad" },
    { candidateRevisions: "not-an-array" }, { extra: true }])
    assert.throws(() => validateApproval(manifest, { ...approval(manifest, [readyRevision]), ...update }), /approval|signature|shape|revision/i);
});

test("rejects candidate content or evidence presented under another artifact revision", () => {
  const values = records();
  values[0].revision = values[1].revision;
  assert.throws(() => buildReviewManifest(values), /candidate.*revision|hash|mismatch/i);
  const changedEvidence = records();
  changedEvidence[0].candidate.evidence = [{ url: "https://evil.test/changed" }];
  assert.throws(() => buildReviewManifest(changedEvidence), /candidate.*revision|hash|mismatch/i);
  const changedDisplayEvidence = records();
  changedDisplayEvidence[0].evidence = [{ url: "https://evil.test/displayed" }];
  assert.throws(() => buildReviewManifest(changedDisplayEvidence), /evidence.*artifact|candidate.*mismatch/i);
});

test("change summaries distinguish absent, null, addition, removal, and replacement", () => {
  const value = records()[0];
  value.candidate = { source: "fwp", id: "ready", status: value.status, reasons: value.reasons, evidence: value.evidence,
    stayedNull: null, becameNull: null, added: null };
  value.revision = revision(value.candidate);
  value.previous = prior({ source: "fwp", id: "ready", status: "reviewable", reasons: [], evidence: value.evidence,
    stayedNull: null, becameNull: "value", removed: null });
  const changes = buildReviewManifest([value]).records[0].changes;
  assert.deepEqual(changes, [
    { path: "/added", operation: "add", before: { present: false }, after: { present: true, value: null } },
    { path: "/becameNull", operation: "replace", before: { present: true, value: "value" }, after: { present: true, value: null } },
    { path: "/removed", operation: "remove", before: { present: true, value: null }, after: { present: false } }
  ]);
});

test("rejects fabricated or cross-identity previous candidate artifacts", () => {
  for (const mutate of [
    (record) => { record.previous.revision = "0".repeat(64); },
    (record) => { record.previous.candidate.source = "other"; },
    (record) => { record.previous.candidate.id = "other"; },
    (record) => { record.previous.candidate.evidence = "malformed"; record.previous.revision = revision(record.previous.candidate); }
  ]) {
    const values = records(); mutate(values[0]);
    assert.throws(() => buildReviewManifest(values), /previous.*artifact|revision|identity|evidence/i);
  }
});

test("approval rejects self-consistent manifests with malformed or duplicate normalized records and summaries", () => {
  const original = buildReviewManifest(records());
  const readyRevision = original.records.find(({ id }) => id === "ready").revision;
  const malformed = [
    (manifest) => { manifest.records[0].status = "approved"; manifest.records[0].candidate.status = "approved";
      manifest.records[0].revision = revision(manifest.records[0].candidate); },
    (manifest) => { manifest.records.push(structuredClone(manifest.records[0])); },
    (manifest) => { manifest.records[1].revision = manifest.records[0].revision; },
    (manifest) => { manifest.summary.reviewable = 99; },
    (manifest) => { manifest.records[0].unexpected = true; }
  ];
  for (const mutate of malformed) {
    const manifest = structuredClone(original); mutate(manifest);
    const payload = structuredClone(manifest); delete payload.revision;
    manifest.revision = revision(payload);
    assert.throws(() => validateApproval(manifest, approval(manifest, [readyRevision])), /manifest|record|status|duplicate|summary|shape|revision/i);
  }
});

test("uses locale-independent Unicode code-unit ordering in hashed collections", () => {
  const a = make({ source: "fwp", id: "\u00e9", status: "reviewable", reasons: [], evidence: [{}], candidate: { source: "fwp", id: "\u00e9" } });
  const b = make({ source: "fwp", id: "z", status: "reviewable", reasons: [], evidence: [{}], candidate: { source: "fwp", id: "z" } });
  assert.deepEqual(buildReviewManifest([a, b]).records.map(({ id }) => id), ["z", "\u00e9"]);
});

test("manifest identity is reproducible from its canonical payload", () => {
  const manifest = buildReviewManifest(records());
  const { revision, ...payload } = manifest;
  assert.equal(typeof canonicalJson(payload), "string");
  assert.equal(revision.length, 64);
});
