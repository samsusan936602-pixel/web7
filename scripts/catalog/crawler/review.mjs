import { createHash } from "node:crypto";

import { canonicalJson } from "./candidate-store.mjs";

const STATUSES = new Set(["reviewable", "needs-input", "blocked"]);
const HASH = /^[a-f0-9]{64}$/;
const SAFE_ID = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,127})$/;

function hash(value) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function canonicalClone(value) {
  return JSON.parse(canonicalJson(value));
}

function changes(before, after, pointer = "") {
  if (before === undefined && after === undefined) return [];
  if (before !== undefined && after !== undefined && canonicalJson(before) === canonicalJson(after)) return [];
  const beforeObject = before !== null && typeof before === "object" && !Array.isArray(before);
  const afterObject = after !== null && typeof after === "object" && !Array.isArray(after);
  if (!beforeObject || !afterObject) return [{ path: pointer || "/",
    before: before === undefined ? null : before, after: after === undefined ? null : after }];
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  return keys.flatMap((key) => changes(before[key], after[key],
    `${pointer}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`));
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
  const previous = record.previous ?? null;
  if (previous !== null && (!HASH.test(previous.revision ?? "") || !previous.candidate || typeof previous.candidate !== "object"))
    throw new TypeError("previous candidate revision is malformed");
  const normalized = {
    source: record.source, id: record.id, revision: record.revision, status: record.status,
    reasons: [...record.reasons].sort(),
    evidence: record.evidence.map(canonicalClone).sort((a, b) => canonicalJson(a).localeCompare(canonicalJson(b))),
    candidate: canonicalClone(record.candidate),
    previousRevision: previous?.revision ?? null,
    changes: previous ? changes(previous.candidate, record.candidate) : []
  };
  return normalized;
}

export function buildReviewManifest(records) {
  if (!Array.isArray(records)) throw new TypeError("records must be an array");
  const normalized = records.map(normalizeRecord).sort((a, b) =>
    a.source.localeCompare(b.source) || a.id.localeCompare(b.id) || a.revision.localeCompare(b.revision));
  const identities = new Set();
  for (const record of normalized) {
    const identity = `${record.source}\0${record.id}`;
    if (identities.has(identity)) throw new Error(`duplicate candidate identity: ${record.source}/${record.id}`);
    identities.add(identity);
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
  const { revision, ...payload } = manifest;
  if (hash(payload) !== revision) throw new Error("modified manifest does not match its revision");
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
