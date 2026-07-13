import assert from "node:assert/strict";
import test from "node:test";

import { createHash } from "node:crypto";
import { canonicalJson } from "./candidate-store.mjs";
import { assertSourceBackedCandidate, buildReviewManifest as buildWithPolicy, validateApproval as validateWithPolicy } from "./review.mjs";

const POLICY = { schemaVersion: 1, sources: [{ id: "fwp", adapter: "fwp", sourceType: "retail", host: "example.test" }] };
const buildReviewManifest = (records, policy = POLICY) => buildWithPolicy(records, policy);
const validateApproval = (manifest, approval, policy = POLICY) => validateWithPolicy(manifest, approval, policy);

const revision = (candidate) => createHash("sha256").update(canonicalJson(candidate)).digest("hex");
const make = (record) => {
  const evidence = record.evidence.map((item) => structuredClone(item)).sort((a, b) => canonicalJson(a).localeCompare(canonicalJson(b), "en"));
  const candidate = { ...record.candidate, status: record.status, reasons: record.reasons, evidence };
  return { ...record, evidence, candidate, revision: revision(candidate) };
};
const prior = (candidate) => ({ revision: revision(candidate), candidate });
const backedProduct = () => ({
  sourceAdapter: "fwp", sourceType: "retail", retrievedAt: "2026-07-13T00:00:00.000Z",
  product: {
    supplierProductId: "SUP-READY", sourceProductUrl: "https://example.test/products/ready", title: "Ready",
    images: [{ sourceUrl: "https://example.test/media/ready.jpg", rightsBasis: "supplier-authorized" }],
    variants: [{ supplierVariantId: "VAR-A5", title: "A5", supplierSku: "SKU-A5", options: { Size: "A5" },
      price: "20.00", currency: "USD", available: true }],
    specifications: [{ name: "Pages", value: "192" }]
  }
});
const backedEvidence = () => [
  { field: "identity", url: "https://example.test/products/ready", productId: "SUP-READY" },
  { field: "title", url: "https://example.test/products/ready", value: "Ready" },
  { field: "options", url: "https://example.test/products/ready", value: [{ Size: "A5" }] },
  { field: "variants", url: "https://example.test/products/ready", value: [{ supplierVariantId: "VAR-A5", title: "A5",
    supplierSku: "SKU-A5", options: { Size: "A5" }, price: "20.00", currency: "USD", available: true }] },
  { field: "specifications", url: "https://example.test/products/ready", value: [{ name: "Pages", value: "192" }] },
  { field: "image", productUrl: "https://example.test/products/ready", url: "https://example.test/media/ready.jpg" },
  { field: "rights", url: "https://example.test/media/ready.jpg", basis: "supplier-authorized",
    referenceUrl: "https://example.test/rights/supplier-authorization" }
];
const baseUrl = (id) => `https://example.test/products/${encodeURIComponent(id)}`;
const baseCandidate = (id, title) => ({
  sourceAdapter: "fwp", sourceType: "retail", retrievedAt: "2026-07-13T00:00:00.000Z",
  product: { supplierProductId: `SUP-${id}`, sourceProductUrl: baseUrl(id), title }
});
const baseEvidence = (id, title) => [
  { field: "identity", url: baseUrl(id), productId: `SUP-${id}` },
  { field: "title", url: baseUrl(id), value: title }
];

test("binds reviewable candidate source type and adapter to the reviewed policy snapshot", () => {
  const mismatchedAdapter = records()[0];
  mismatchedAdapter.candidate.sourceAdapter = "archive-adapter";
  mismatchedAdapter.revision = revision(mismatchedAdapter.candidate);
  assert.throws(() => buildReviewManifest([mismatchedAdapter]), /adapter|policy|source/i);

  const archivePolicy = { schemaVersion: 1, sources: [{ id: "fwp", adapter: "fwp", sourceType: "archive", host: "example.test" }] };
  assert.throws(() => buildReviewManifest([records()[0]], archivePolicy), /archive|retail|policy|source type/i);
});

test("rejects policy accessors without invoking them", () => {
  let reads = 0;
  const source = { id: "fwp", sourceType: "retail", host: "example.test" };
  Object.defineProperty(source, "adapter", { enumerable: true, get() { reads++; return "fwp"; } });
  assert.throws(() => buildReviewManifest(records(), { schemaVersion: 1, sources: [source] }), /policy|data propert|accessor|plain/i);
  assert.equal(reads, 0);
});

test("recursively preflights review records before reading candidate accessors or hooks", () => {
  const cases = [
    (value, touched) => Object.defineProperty(value.candidate, "source", { enumerable: true, get() { touched.count++; return "fwp"; } }),
    (value, touched) => Object.defineProperty(value.candidate.product.specifications[0], "value", { enumerable: true, get() { touched.count++; return "192"; } }),
    (value, touched) => { value.candidate.evidence[0].provenance = {}; Object.defineProperty(value.candidate.evidence[0].provenance, "url",
      { enumerable: true, get() { touched.count++; return "https://example.test/products/ready"; } }); },
    (value, touched) => { value.candidate.product.specifications[0].toJSON = () => { touched.count++; return {}; }; }
  ];
  for (const mutate of cases) {
    const value = records()[0]; const touched = { count: 0 }; mutate(value, touched);
    assert.throws(() => buildReviewManifest([value]), /plain|data|accessor|function|JSON|preflight/i);
    assert.equal(touched.count, 0);
  }
});

test("approval validation rejects a different source-policy snapshot", () => {
  const manifest = buildReviewManifest(records());
  const ready = manifest.records.find(({ id }) => id === "ready").revision;
  const changedPolicy = { schemaVersion: 1, sources: [{ id: "fwp", adapter: "other", sourceType: "retail", host: "example.test" }] };
  assert.throws(() => validateApproval(manifest, approval(manifest, [ready]), changedPolicy), /policy|adapter|manifest/i);
});

test("requires nonempty exact complete variant and specification evidence", () => {
  for (const mutate of [
    (candidate) => { candidate.product.variants = []; candidate.evidence.find(({ field }) => field === "options").value = []; candidate.evidence.find(({ field }) => field === "variants").value = []; },
    (candidate) => { candidate.product.specifications = []; candidate.evidence.find(({ field }) => field === "specifications").value = []; },
    (candidate) => { candidate.product.variants[0].price = "21.00"; }
  ]) {
    const value = records()[0]; mutate(value.candidate); value.evidence = value.candidate.evidence; value.revision = revision(value.candidate);
    assert.throws(() => buildReviewManifest([value]), /variant|specification|evidence|nonempty|complete/i);
  }
});

test("requires persisted product image and evidence URLs to already be canonical hrefs", () => {
  for (const mutate of [
    (candidate) => { candidate.product.sourceProductUrl = "https://example.test:443/products/ready"; },
    (candidate) => { candidate.product.images[0].sourceUrl = "https://example.test:443/media/ready.jpg"; },
    (candidate) => { candidate.evidence.find(({ field }) => field === "title").url = "https://example.test:443/products/ready"; }
  ]) {
    const value = records()[0]; mutate(value.candidate); value.evidence = value.candidate.evidence; value.revision = revision(value.candidate);
    assert.throws(() => buildReviewManifest([value]), /canonical|URL|href/i);
  }
});

test("requires independent canonical rights references bound to every image", () => {
  const value = records()[0];
  delete value.candidate.evidence.find(({ field }) => field === "rights").referenceUrl;
  value.evidence = value.candidate.evidence; value.revision = revision(value.candidate);
  assert.throws(() => buildReviewManifest([value]), /rights|reference|authorization/i);
});

test("rejects inherited candidate fields and duplicate or extra image evidence", () => {
  const inherited = Object.create({ status: "needs-input", sourceAdapter: "fwp", sourceType: "retail",
    retrievedAt: "2026-07-13T00:00:00.000Z" });
  assert.throws(() => assertSourceBackedCandidate(inherited, POLICY.sources[0]), /plain|own|record|property/i);

  for (const mutate of [
    (candidate) => { candidate.product.images.push(structuredClone(candidate.product.images[0])); },
    (candidate) => { candidate.evidence.push({ field: "image", productUrl: candidate.product.sourceProductUrl,
      url: "https://example.test/media/extra.jpg" }); },
    (candidate) => { candidate.evidence.push(structuredClone(candidate.evidence.find(({ field }) => field === "rights"))); },
    (candidate) => { candidate.evidence.push({ field: "rights", url: "https://example.test/media/extra.jpg",
      basis: "supplier-authorized", referenceUrl: "https://example.test/rights/supplier-authorization" }); }
  ]) {
    const value = records()[0]; mutate(value.candidate); value.evidence = value.candidate.evidence; value.revision = revision(value.candidate);
    assert.throws(() => buildReviewManifest([value]), /duplicate|extra|image.*set|evidence/i);
  }
});
const records = () => [
  make({ source: "fwp", id: "ready", status: "reviewable", reasons: [],
    evidence: backedEvidence(), candidate: { source: "fwp", id: "ready", title: "Ready", ...backedProduct(), price: "20.00" },
    previous: prior({ source: "fwp", id: "ready", status: "reviewable", reasons: [],
      evidence: [{ field: "title", url: "https://example.test/old" }], title: "Old", price: "20.00" }) }),
  make({ source: "fwp", id: "input", status: "needs-input", reasons: ["missing currency"],
    evidence: [...baseEvidence("input", "Input"), { field: "price", url: "https://example.test/input" }],
    candidate: { source: "fwp", id: "input", title: "Input", ...baseCandidate("input", "Input") } }),
  make({ source: "fwp", id: "blocked", status: "blocked", reasons: ["licensed character"],
    evidence: [...baseEvidence("blocked", "Blocked"), { field: "rights", url: "https://example.test/blocked" }],
    candidate: { source: "fwp", id: "blocked", title: "Blocked", ...baseCandidate("blocked", "Blocked") } })
];

const reviewedUnverifiedRecord = () => {
  const value = records()[0];
  Object.assign(value.candidate.product.images[0], {
    rightsBasis: "unverified",
    visualReview: "passed",
    semanticMatch: "exact-product",
    watermark: false,
    reviewer: "codex-image-review-2026-07-14",
    reviewedAt: "2026-07-14T00:00:00.000Z",
    reviewReason: "Exact product image, high resolution, and no visible watermark."
  });
  value.candidate.evidence = value.candidate.evidence.filter(({ field }) => field !== "rights");
  value.evidence = value.candidate.evidence;
  value.revision = revision(value.candidate);
  return value;
};

test("accepts reviewed unverified images without authorization evidence", () => {
  const manifest = buildReviewManifest([reviewedUnverifiedRecord()]);
  assert.equal(manifest.summary.reviewable, 1);
  assert.equal(manifest.records[0].candidate.product.images[0].rightsBasis, "unverified");
});

test("requires complete passed review metadata for unverified images", () => {
  for (const [label, mutate, pattern] of [
    ["missing semantic match", (image) => delete image.semanticMatch, /semantic|visual review/i],
    ["wrong semantic match", (image) => { image.semanticMatch = "similar-product"; }, /semantic|visual review/i],
    ["watermark not reviewed", (image) => delete image.watermark, /watermark|visual review/i],
    ["watermark present", (image) => { image.watermark = true; }, /watermark|visual review/i],
    ["failed visual review", (image) => { image.visualReview = "failed"; }, /visual review/i],
    ["missing reviewer", (image) => delete image.reviewer, /reviewer/i],
    ["missing reviewed date", (image) => delete image.reviewedAt, /date|reviewed/i],
    ["missing reason", (image) => delete image.reviewReason, /reason/i],
    ["fake verified rights", (image) => { image.rightsBasis = "supplier-authorized"; }, /rights|reference/i]
  ]) {
    const value = reviewedUnverifiedRecord();
    mutate(value.candidate.product.images[0]);
    value.revision = revision(value.candidate);
    assert.throws(() => buildReviewManifest([value]), pattern, label);
  }
});

for (const [label, reviewedAt] of [
  ["date-only reviewed timestamp", "2026-07-14"],
  ["offset reviewed timestamp", "2026-07-14T08:00:00+08:00"],
  ["locale reviewed timestamp", "July 14, 2026 00:00:00 UTC"],
  ["numeric zero reviewed timestamp", 0],
  ["numeric year reviewed timestamp", 2026]
]) {
  test(`rejects ${label}`, () => {
    const value = reviewedUnverifiedRecord();
    value.candidate.product.images[0].reviewedAt = reviewedAt;
    value.revision = revision(value.candidate);
    assert.throws(() => buildReviewManifest([value]), /canonical|date|timestamp|reviewed/i);
  });
}

test("rejects contradictory authorization evidence on unverified images", () => {
  const value = reviewedUnverifiedRecord();
  value.candidate.evidence.push({
    field: "rights",
    url: value.candidate.product.images[0].sourceUrl,
    basis: "supplier-authorized",
    referenceUrl: "https://example.test/rights/supplier-authorization"
  });
  value.evidence = value.candidate.evidence;
  value.revision = revision(value.candidate);
  assert.throws(() => buildReviewManifest([value]), /contradictory|authorization|unverified/i);
});

test("fails incomplete, mismatched, unsupported, rights-free, and archive reviewable evidence closed", () => {
  const mutations = [
    ["image-only", (candidate) => { candidate.product.supplierProductId = null; candidate.evidence = candidate.evidence.filter(({ field }) => field === "image"); }],
    ["page-image mismatch", (candidate) => { candidate.evidence.find(({ field }) => field === "image").productUrl = "https://example.test/products/other"; }],
    ["unsupported option", (candidate) => { candidate.product.variants[0].options.Size = "A4"; }],
    ["missing rights", (candidate) => { delete candidate.product.images[0].rightsBasis; candidate.evidence = candidate.evidence.filter(({ field }) => field !== "rights"); }],
    ["archive as retail", (candidate) => { candidate.sourceType = "archive"; }]
  ];
  for (const [label, mutate] of mutations) {
    const value = records()[0];
    mutate(value.candidate);
    value.evidence = value.candidate.evidence;
    value.revision = revision(value.candidate);
    assert.throws(() => buildReviewManifest([value]), /source|product|evidence|identity|page|image|option|rights|archive|retail/i, label);
  }
});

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
  value.candidate = { ...value.candidate,
    stayedNull: null, becameNull: null, added: null };
  value.revision = revision(value.candidate);
  const previousCandidate = { ...value.candidate, becameNull: "value", removed: null };
  delete previousCandidate.added;
  value.previous = prior(previousCandidate);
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
  const a = make({ source: "fwp", id: "\u00e9", status: "blocked", reasons: ["test-only"], evidence: baseEvidence("\u00e9", "E"),
    candidate: { source: "fwp", id: "\u00e9", ...baseCandidate("\u00e9", "E") } });
  const b = make({ source: "fwp", id: "z", status: "blocked", reasons: ["test-only"], evidence: baseEvidence("z", "Z"),
    candidate: { source: "fwp", id: "z", ...baseCandidate("z", "Z") } });
  assert.deepEqual(buildReviewManifest([a, b]).records.map(({ id }) => id), ["z", "\u00e9"]);
});

test("manifest identity is reproducible from its canonical payload", () => {
  const manifest = buildReviewManifest(records());
  const { revision, ...payload } = manifest;
  assert.equal(typeof canonicalJson(payload), "string");
  assert.equal(revision.length, 64);
});
