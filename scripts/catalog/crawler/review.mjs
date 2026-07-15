import { createHash } from "node:crypto";

import { canonicalJson, compareCodeUnits } from "./candidate-store.mjs";
import { assertPlainData } from "./plain-data.mjs";
import { hasEligibleImageDimensions, hasOnlyUnverifiedCandidateImageFields, hasValidCandidateImageTransportAudit,
  isTrustedHumanReviewer } from "../image-review-policy.mjs";

const STATUSES = new Set(["reviewable", "needs-input", "blocked"]);
const AUTHORIZED_IMAGE_RIGHTS = new Set([
  "supplier-authorized",
  "manufacturer-authorized",
  "licensed-library",
  "merchant-owned"
]);
const HASH = /^[a-f0-9]{64}$/;
const SAFE_ID = /^(?!\.\.?$)[^<>:"/\\|?*\u0000-\u001f]{1,128}$/u;
const REVIEWED_SOURCE_TYPES = new Set(["official", "retail", "aggregator", "archive"]);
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

function validSourceUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new TypeError(`${label} must be an absolute source URL`); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash) {
    throw new TypeError(`${label} must be a canonical HTTP(S) source URL`);
  }
  if (value !== url.href) throw new TypeError(`${label} must already equal its canonical URL href`);
  return url.href;
}

function assertPlainRecord(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new TypeError(`${label} must be a plain own-property record`);
  }
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (typeof key !== "string" || !descriptor?.enumerable || !("value" in descriptor)) {
      throw new TypeError(`${label} must contain only enumerable own data properties`);
    }
  }
}

function exactEvidence(evidence, field, predicate) {
  return evidence.some((item) => item && typeof item === "object" && item.field === field && predicate(item));
}

function validScalarProvenance(field, value, provenance, price, priceScale) {
  if (!Array.isArray(provenance) || provenance.length === 0) return false;
  const observationField = field === "priceScale" ? "price" : field;
  const expectedValue = field === "priceScale" ? price : value;
  return provenance.every((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || ![Object.prototype, null].includes(Object.getPrototypeOf(entry))) return false;
    const expectedKeys = observationField === "price" ? "path,scale,source,value" : "path,source,value";
    if (Object.keys(entry).sort().join(",") !== expectedKeys) return false;
    return typeof entry.source === "string" && Boolean(entry.source.trim()) &&
      typeof entry.path === "string" && Boolean(entry.path.trim()) &&
      canonicalJson(entry.value) === canonicalJson(expectedValue) &&
      (observationField !== "price" || entry.scale === priceScale);
  });
}

function normalizeSourcePolicy(policy) {
  assertPlainData(policy, "reviewed source policy");
  assertPlainRecord(policy, "reviewed source policy");
  if (policy.schemaVersion !== 1 || !Array.isArray(policy.sources)) {
    throw new TypeError("reviewed source policy snapshot is required");
  }
  const sources = policy.sources.map((source) => {
    assertPlainRecord(source, "reviewed source policy entry");
    if (Object.keys(source).sort().join(",") !== "adapter,host,id,sourceType" ||
        !SAFE_ID.test(source.id ?? "") || !SAFE_ID.test(source.adapter ?? "") ||
        !REVIEWED_SOURCE_TYPES.has(source.sourceType) || typeof source.host !== "string" || !source.host.trim()) {
      throw new TypeError("reviewed source policy entry is malformed");
    }
    return canonicalClone(source);
  }).sort((a, b) => compareCodeUnits(a.id, b.id));
  if (new Set(sources.map(({ id }) => id)).size !== sources.length) throw new Error("reviewed source policy contains duplicate source IDs");
  return { schemaVersion: 1, sources };
}

export function assertSourceBackedCandidate(candidate, sourcePolicy, { trustedHumanReviewers } = {}) {
  assertPlainData(candidate, "source-backed candidate");
  assertPlainRecord(candidate, "source-backed candidate");
  for (const key of ["status", "sourceAdapter", "sourceType", "retrievedAt"]) {
    if (!Object.hasOwn(candidate, key)) throw new TypeError(`source-backed candidate requires own ${key} property`);
  }
  if (!sourcePolicy || candidate.sourceAdapter !== sourcePolicy.adapter) throw new Error("candidate source adapter does not match reviewed source policy");
  if (candidate.sourceType !== sourcePolicy.sourceType) throw new Error("candidate source type does not match reviewed source policy");
  if (candidate.status === "reviewable" && sourcePolicy.sourceType === "archive") {
    throw new Error("legacy archive sources cannot create new reviewable candidates");
  }
  const retrieved = Date.parse(candidate.retrievedAt);
  if (!Number.isFinite(retrieved) || new Date(retrieved).toISOString() !== candidate.retrievedAt) {
    throw new TypeError("reviewable candidate requires an exact ISO retrieval date");
  }
  const product = candidate.product;
  assertPlainRecord(product, "candidate product");
  if (!(["string", "number"].includes(typeof product.supplierProductId)) || String(product.supplierProductId).length === 0) {
    throw new TypeError("reviewable candidate requires a canonical product ID");
  }
  const productUrl = validSourceUrl(product.sourceProductUrl, "canonical product page");
  if (new URL(productUrl).host !== sourcePolicy.host) throw new Error("canonical product page host does not match reviewed source policy");
  if (typeof product.title !== "string" || !product.title.trim()) throw new TypeError("reviewable candidate requires a title");
  if (!Array.isArray(candidate.evidence)) throw new TypeError("reviewable candidate requires field evidence");
  const evidence = candidate.evidence;
  for (const item of evidence) {
    assertPlainRecord(item, "candidate evidence");
    if (Object.hasOwn(item, "url")) validSourceUrl(item.url, `${item.field ?? "candidate"} evidence URL`);
    if (Object.hasOwn(item, "productUrl")) validSourceUrl(item.productUrl, `${item.field ?? "candidate"} evidence product URL`);
    if (Object.hasOwn(item, "referenceUrl")) validSourceUrl(item.referenceUrl, `${item.field ?? "candidate"} rights reference URL`);
  }
  if (!exactEvidence(evidence, "identity", (item) => item.url === productUrl && item.productId === product.supplierProductId)) {
    throw new Error("canonical product identity lacks exact page evidence");
  }
  if (!exactEvidence(evidence, "title", (item) => item.url === productUrl && item.value === product.title)) {
    throw new Error("title lacks field-level product-page evidence");
  }
  if (candidate.status !== "reviewable") return;
  const hasPrice = Object.hasOwn(product, "price") && product.price !== null && product.price !== undefined;
  const hasPriceScale = Object.hasOwn(product, "priceScale") && product.priceScale !== null && product.priceScale !== undefined;
  if (hasPrice !== hasPriceScale || (hasPriceScale && (typeof product.priceScale !== "string" || !product.priceScale))) {
    throw new Error("price and priceScale require one complete consistent observation set");
  }
  for (const field of ["description", "sku", "price", "priceScale", "currency"]) {
    if (!Object.hasOwn(product, field) || product[field] === null || product[field] === undefined) continue;
    if (!exactEvidence(evidence, field, (item) => item.url === productUrl &&
        canonicalJson(item.value) === canonicalJson(product[field]) &&
        validScalarProvenance(field, product[field], item.provenance, product.price, product.priceScale))) {
      throw new Error(`${field} lacks exact indexed field-level source provenance`);
    }
  }
  if (hasPrice) {
    const priceEvidence = evidence.find((item) => item.field === "price" && item.url === productUrl &&
      canonicalJson(item.value) === canonicalJson(product.price));
    const scaleEvidence = evidence.find((item) => item.field === "priceScale" && item.url === productUrl && item.value === product.priceScale);
    if (!priceEvidence || !scaleEvidence || canonicalJson(priceEvidence.provenance) !== canonicalJson(scaleEvidence.provenance)) {
      throw new Error("price and priceScale must retain the same complete indexed observation set");
    }
  }
  if (!Array.isArray(product.variants) || product.variants.length === 0) throw new Error("reviewable candidate requires nonempty variant evidence");
  for (const variant of product.variants) {
    assertPlainRecord(variant, "candidate variant");
    if (!(["string", "number"].includes(typeof variant.supplierVariantId)) || String(variant.supplierVariantId).length === 0) {
      throw new Error("candidate variant requires stable supplier variant identity");
    }
    assertPlainRecord(variant.options, "candidate variant options");
  }
  const options = (product.variants ?? []).map((variant) => variant?.options ?? {});
  if (!exactEvidence(evidence, "options", (item) => item.url === productUrl && canonicalJson(item.value) === canonicalJson(options))) {
    throw new Error("variant options are unsupported by exact field-level evidence");
  }
  if (!exactEvidence(evidence, "variants", (item) => item.url === productUrl && canonicalJson(item.value) === canonicalJson(product.variants))) {
    throw new Error("variants lack exact complete field-level evidence");
  }
  const specifications = product.specifications ?? [];
  if (!Array.isArray(specifications) || specifications.length === 0 || !exactEvidence(evidence, "specifications",
    (item) => item.url === productUrl && canonicalJson(item.value) === canonicalJson(specifications))) {
    throw new Error("specifications require nonempty exact field-level evidence");
  }
  if (!Array.isArray(product.images) || product.images.length < 3) {
    throw new Error("reviewable candidate requires at least three distinct eligible exact-product images");
  }
  const imageEvidence = evidence.filter((item) => item.field === "image");
  const rightsEvidence = evidence.filter((item) => item.field === "rights");
  const imageUrls = product.images.map((image) => image?.sourceUrl);
  const evidenceImageUrls = imageEvidence.map((item) => item.url);
  const rightsImageUrls = rightsEvidence.map((item) => item.url);
  if (new Set(imageUrls).size !== imageUrls.length || new Set(evidenceImageUrls).size !== evidenceImageUrls.length ||
      new Set(rightsImageUrls).size !== rightsImageUrls.length ||
      canonicalJson([...imageUrls].sort(compareCodeUnits)) !== canonicalJson([...evidenceImageUrls].sort(compareCodeUnits))) {
    throw new Error("candidate image URL and evidence sets contain duplicates or extras");
  }
  const authorizedImageUrls = [];
  const imageHashes = new Set();
  for (const image of product.images) {
    assertPlainRecord(image, "candidate image");
    const sourceUrl = validSourceUrl(image?.sourceUrl, "source image URL");
    if (typeof image.rightsBasis !== "string" || !image.rightsBasis.trim()) throw new Error("image reuse rights basis is unrecorded");
    if (!exactEvidence(evidence, "image", (item) => item.productUrl === productUrl && item.url === sourceUrl)) {
      throw new Error("product-page and exact source image evidence do not match");
    }
    if (image.status !== "eligible" || !HASH.test(image.sha256 ?? "") || !hasEligibleImageDimensions(image) ||
        !hasValidCandidateImageTransportAudit(image)) {
      throw new Error("reviewable candidate images must be technically eligible with recorded content hashes and positive integer dimensions whose longest side is at least 1600 px");
    }
    imageHashes.add(image.sha256);
    if (image.visualReview !== "passed" || image.semanticMatch !== "exact-product" || image.watermark !== false) {
      throw new Error("every image requires passed exact-product visual review and semantic review with no visible watermark");
    }
    const reviewedAt = image.reviewedAt;
    const reviewedAtTime = typeof reviewedAt === "string" ? Date.parse(reviewedAt) : Number.NaN;
    if (image.reviewType !== "human" || !isTrustedHumanReviewer(image.reviewer, trustedHumanReviewers) ||
        !Object.hasOwn(image, "reviewedAt") || !Number.isFinite(reviewedAtTime) ||
        new Date(reviewedAtTime).toISOString() !== reviewedAt ||
        typeof image.reviewReason !== "string" || !image.reviewReason.trim()) {
      throw new Error("every image review requires reviewType human, a trusted human reviewer ID, canonical reviewed timestamp, and reason");
    }
    if (image.rightsBasis === "unverified") {
      if (!hasOnlyUnverifiedCandidateImageFields(image)) {
        throw new Error("unverified image must not carry authorization-only rights fields");
      }
      if (rightsEvidence.some((item) => item.url === sourceUrl)) {
        throw new Error("unverified image must not carry contradictory authorization evidence");
      }
      continue;
    }
    authorizedImageUrls.push(sourceUrl);
    if (!AUTHORIZED_IMAGE_RIGHTS.has(image.rightsBasis) ||
        !exactEvidence(evidence, "rights", (item) => item.url === sourceUrl && item.basis === image.rightsBasis &&
        typeof item.referenceUrl === "string" && item.referenceUrl !== sourceUrl && item.referenceUrl !== productUrl)) {
      throw new Error("image reuse rights basis lacks explicit evidence");
    }
  }
  if (imageHashes.size < 3) throw new Error("reviewable candidate requires at least three distinct eligible image hashes");
  if (canonicalJson([...authorizedImageUrls].sort(compareCodeUnits)) !== canonicalJson([...rightsImageUrls].sort(compareCodeUnits))) {
    throw new Error("candidate rights evidence contains missing or extra authorized image URLs");
  }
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

function normalizeRecord(record, policyBySource, options) {
  assertPlainData(record, "review record");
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
  assertSourceBackedCandidate(record.candidate, policyBySource.get(record.source), options);
  const previous = record.previous ?? null;
  if (previous !== null && (!HASH.test(previous.revision ?? "") || !previous.candidate || typeof previous.candidate !== "object"))
    throw new TypeError("previous candidate revision is malformed");
  if (previous) assertCandidateArtifact(previous.candidate, previous.revision, record.source, record.id, "previous");
  const normalized = {
    source: record.source, id: record.id, revision: record.revision, status: record.status,
    reasons: [...record.reasons].sort(compareCodeUnits),
    evidence: record.evidence.map(canonicalClone),
    candidate: canonicalClone(record.candidate),
    previousRevision: previous?.revision ?? null,
    previousCandidate: previous ? canonicalClone(previous.candidate) : null,
    changes: previous ? changes(previous.candidate, record.candidate) : []
  };
  return normalized;
}

export function buildReviewManifest(records, sourcePolicy, options) {
  if (!Array.isArray(records)) throw new TypeError("records must be an array");
  const policy = normalizeSourcePolicy(sourcePolicy);
  const policyBySource = new Map(policy.sources.map((source) => [source.id, source]));
  const normalized = records.map((record) => normalizeRecord(record, policyBySource, options)).sort((a, b) =>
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
  const payload = { schemaVersion: 2, sourcePolicy: policy, sources: [...new Set(normalized.map(({ source }) => source))], summary, records: normalized };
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

export function validateApproval(manifest, approval, sourcePolicy, options) {
  if (!manifest || typeof manifest !== "object" || !HASH.test(manifest.revision ?? "")) throw new TypeError("manifest is malformed");
  if (!Array.isArray(manifest.records)) throw new TypeError("manifest records are malformed");
  const policy = normalizeSourcePolicy(sourcePolicy);
  if (canonicalJson(manifest.sourcePolicy) !== canonicalJson(policy)) throw new Error("approval source policy does not match manifest policy snapshot");
  const rebuilt = buildReviewManifest(manifest.records.map((record) => ({
    source: record.source, id: record.id, revision: record.revision, status: record.status,
    reasons: record.reasons, evidence: record.evidence, candidate: record.candidate,
    previous: record.previousRevision === null ? null : { revision: record.previousRevision, candidate: record.previousCandidate }
  })), policy, options);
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
