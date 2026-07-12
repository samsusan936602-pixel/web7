import { createHash } from "node:crypto";

import { canonicalJson, compareCodeUnits } from "./candidate-store.mjs";

const STATUSES = new Set(["reviewable", "needs-input", "blocked"]);
const HASH = /^[a-f0-9]{64}$/;
const SAFE_ID = /^(?!\.\.?$)[^<>:"/\\|?*\u0000-\u001f]{1,128}$/u;

function hash(value) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function canonicalClone(value) {
  return JSON.parse(canonicalJson(value));
}

function presence(present, value) {
  return present ? { present: true, value } : { present: false };
}

function changes(before, after, pointer = "", beforePresent = true, afterPresent = true) {
  if (beforePresent === afterPresent && (!beforePresent || canonicalJson(before) === canonicalJson(after))) return [];
  const beforeObject = before !== null && typeof before === "object" && !Array.isArray(before);
  const afterObject = after !== null && typeof after === "object" && !Array.isArray(after);
  if (!beforePresent || !afterPresent || !beforeObject || !afterObject) return [{ path: pointer || "/",
    operation: !beforePresent ? "add" : !afterPresent ? "remove" : "replace",
    before: presence(beforePresent, before), after: presence(afterPresent, after) }];
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort(compareCodeUnits);
  return keys.flatMap((key) => changes(before[key], after[key],
    `${pointer}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`,
    Object.hasOwn(before, key), Object.hasOwn(after, key)));
}

function assertArtifactBinding(record) {
  if (record.candidate.source !== record.source || record.candidate.id !== record.id)
    throw new TypeError("candidate artifact identity does not match review record");
  if (hash(record.candidate) !== record.revision) throw new Error("candidate artifact revision hash mismatch");
  if (record.candidate.status !== record.status || canonicalJson(record.candidate.reasons) !== canonicalJson(record.reasons) ||
      canonicalJson(record.candidate.evidence) !== canonicalJson(record.evidence))
    throw new Error("review status, reasons, or evidence does not match the candidate artifact");
}

function assertCandidateArtifact(candidate, revision, source, id, label) {
  if (!candidate || typeof candidate !== "object") throw new TypeError(`${label} candidate artifact is malformed`);
  if (!HASH.test(revision ?? "") || hash(candidate) !== revision) throw new Error(`${label} candidate artifact revision mismatch`);
  if (candidate.source !== source || candidate.id !== id) throw new Error(`${label} candidate artifact identity mismatch`);
  if (!STATUSES.has(candidate.status)) throw new TypeError(`${label} candidate artifact status is malformed`);
  if (!Array.isArray(candidate.reasons) || candidate.reasons.some((reason) => typeof reason !== "string" || !reason.trim()))
    throw new TypeError(`${label} candidate artifact reasons are malformed`);
  if (candidate.status !== "reviewable" && candidate.reasons.length === 0) throw new TypeError(`${label} candidate artifact requires reasons`);
  if (!Array.isArray(candidate.evidence) || candidate.evidence.length === 0) throw new TypeError(`${label} candidate artifact evidence is malformed`);
}

function normalizeRecord(record) {
  if (!record || typeof record !== "object") throw new TypeError("review record must be an object");
  if (!SAFE_ID.test(record.source ?? "") || !SAFE_ID.test(record.id ?? "")) throw new TypeError("review record requires safe source and id");
  if (!HASH.test(record.revision ?? "")) throw new TypeError("review record requires a sha256 revision");
  if (!STATUSES.has(record.status)) throw new TypeError(`invalid review status: ${record.status}`);
  if (!Array.isArray(record.reasons) || record.reasons.some((reason) => typeof reason !== "string" || !reason.trim()))
    throw new TypeError("review reasons must be non-empty strings");
  if (record.status !== "reviewable" && record.reasons.length === 0) throw new TypeError(`${record.status} record requires a reason`);
  if (!Array.isArray(record.evidence) || record.evidence.length === 0) throw new TypeError("review record requires evidence");
  if (!record.candidate || typeof record.candidate !== "object") throw new TypeError("review record requires candidate content");
  assertArtifactBinding(record);
  const previous = record.previous ?? null;
  if (previous !== null && (!HASH.test(previous.revision ?? "") || !previous.candidate || typeof previous.candidate !== "object"))
    throw new TypeError("previous candidate revision is malformed");
  if (previous) assertCandidateArtifact(previous.candidate, previous.revision, record.source, record.id, "previous");
  const normalized = {
    source: record.source, id: record.id, revision: record.revision, status: record.status,
    reasons: [...record.reasons].sort(compareCodeUnits),
    evidence: record.evidence.map(canonicalClone).sort((a, b) => compareCodeUnits(canonicalJson(a), canonicalJson(b))),
    candidate: canonicalClone(record.candidate),
    previousRevision: previous?.revision ?? null,
    previousCandidate: previous ? canonicalClone(previous.candidate) : null,
    changes: previous ? changes(previous.candidate, record.candidate) : []
  };
  return normalized;
}

export function buildReviewManifest(records) {
  if (!Array.isArray(records)) throw new TypeError("records must be an array");
  const normalized = records.map(normalizeRecord).sort((a, b) =>
    compareCodeUnits(a.source, b.source) || compareCodeUnits(a.id, b.id) || compareCodeUnits(a.revision, b.revision));
  const identities = new Set();
  const revisions = new Set();
  for (const record of normalized) {
    const identity = `${record.source}\0${record.id}`;
    if (identities.has(identity)) throw new Error(`duplicate candidate identity: ${record.source}/${record.id}`);
    if (revisions.has(record.revision)) throw new Error(`duplicate candidate revision: ${record.revision}`);
    identities.add(identity);
    revisions.add(record.revision);
  }
  const summary = { reviewable: 0, "needs-input": 0, blocked: 0 };
  for (const record of normalized) summary[record.status]++;
  const payload = { schemaVersion: 1, sources: [...new Set(normalized.map(({ source }) => source))], summary, records: normalized };
  return { revision: hash(payload), ...payload };
}

function assertApprovalShape(approval) {
  if (!approval || typeof approval !== "object" || Array.isArray(approval)) throw new TypeError("approval shape must be an object");
  const expected = ["approvedBy", "candidateRevisions", "manifestRevision", "signature", "source"];
  const actual = Object.keys(approval).sort();
  if (actual.length !== expected.length || actual.some((key, index) => key !== expected[index]))
    throw new TypeError("approval shape contains missing or unexpected fields");
  if (!HASH.test(approval.manifestRevision ?? "")) throw new TypeError("approval manifest revision is malformed");
  if (!SAFE_ID.test(approval.source ?? "")) throw new TypeError("approval source is malformed");
  if (!Array.isArray(approval.candidateRevisions)) throw new TypeError("approval candidate revisions must be an array");
  if (typeof approval.approvedBy !== "string" || !approval.approvedBy.trim() || approval.approvedBy.length > 256)
    throw new TypeError("approval approvedBy signature identity is malformed");
  if (typeof approval.signature !== "string" || !approval.signature.trim() || approval.signature.length > 512)
    throw new TypeError("approval signature is malformed");
}

export function validateApproval(manifest, approval) {
  if (!manifest || typeof manifest !== "object" || !HASH.test(manifest.revision ?? "")) throw new TypeError("manifest is malformed");
  if (!Array.isArray(manifest.records)) throw new TypeError("manifest records are malformed");
  const rebuilt = buildReviewManifest(manifest.records.map((record) => ({
    source: record.source, id: record.id, revision: record.revision, status: record.status,
    reasons: record.reasons, evidence: record.evidence, candidate: record.candidate,
    previous: record.previousRevision === null ? null : { revision: record.previousRevision, candidate: record.previousCandidate }
  })));
  if (canonicalJson(rebuilt) !== canonicalJson(manifest)) throw new Error("manifest shape, summary, records, or revision is not canonical");
  const { revision } = manifest;
  assertApprovalShape(approval);
  if (approval.manifestRevision !== revision) throw new Error("approval names a stale or different manifest revision");
  if (!manifest.sources.includes(approval.source)) throw new Error("approval names a different or unknown source");
  if (approval.candidateRevisions.length === 0) throw new Error("approval must explicitly include at least one candidate revision");
  const seen = new Set();
  const approved = [];
  for (const candidateRevision of approval.candidateRevisions) {
    if (!HASH.test(candidateRevision ?? "")) throw new TypeError("approval candidate revision is malformed");
    if (seen.has(candidateRevision)) throw new Error(`duplicate approved candidate revision: ${candidateRevision}`);
    seen.add(candidateRevision);
    const record = manifest.records.find(({ revision: value }) => value === candidateRevision);
    if (!record) throw new Error(`unknown or stale candidate revision: ${candidateRevision}`);
    if (record.source !== approval.source) throw new Error(`candidate revision belongs to a different source: ${candidateRevision}`);
    if (record.status !== "reviewable") throw new Error(`candidate revision is ${record.status} and cannot be approved: ${candidateRevision}`);
    approved.push(canonicalClone(record));
  }
  return approved;
}
