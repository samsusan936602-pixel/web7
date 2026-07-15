import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { link, lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { canonicalJson } from "./candidate-store.mjs";
import { buildReviewManifest } from "./review.mjs";
import { importApprovedCandidates } from "./import-local.mjs";
import { validateCatalog } from "../validate-catalog.mjs";
import { hasOnlyUnverifiedCatalogImageFields } from "../image-review-policy.mjs";

const fixture = JSON.parse(await readFile(new URL("./fixtures/approved-candidate.json", import.meta.url), "utf8"));
const hash = (value) => createHash("sha256").update(canonicalJson(value)).digest("hex");
const SOURCE_POLICY = { schemaVersion: 1, sources: [{ id: "paper-supplier", adapter: "paper-supplier", sourceType: "retail", host: "supplier.example" }] };
const HUMAN_REVIEWER = "human:550e8400-e29b-41d4-a716-446655440000";
const TRUSTED_HUMAN_REVIEWERS = new Set([HUMAN_REVIEWER]);
const MEDIA_BYTES = [
  Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]),
  Buffer.from([0xff, 0xd8, 1, 2, 2, 0xff, 0xd9]),
  Buffer.from([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]),
];
const MEDIA_PATHS = ["media/blue.jpg", "media/blue-2.jpg", "media/blue-3.jpg"];

async function writeCandidateMedia(revisionPath, candidate) {
  for (const [index] of candidate.product.images.entries()) {
    await writeFile(path.join(path.dirname(revisionPath), MEDIA_PATHS[index]), MEDIA_BYTES[index]);
  }
}

async function setup(t) {
  const root = await mkdtemp(path.join(tmpdir(), "local-import-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const candidateRoot = path.join(root, "candidates");
  const catalogPath = path.join(root, "data", "products.json");
  const publicRoot = path.join(root, "public");
  const generatedPath = path.join(root, "src", "catalog.generated.ts");
  const approvalPath = path.join(root, "approval.json");
  await mkdir(path.dirname(catalogPath), { recursive: true });
  await mkdir(path.dirname(generatedPath), { recursive: true });
  await mkdir(path.join(publicRoot, "products", "existing"), { recursive: true });
  await writeFile(catalogPath, JSON.stringify([{ id: "sp-existing", handle: "existing", variants: [], images: [] }], null, 2));
  await writeFile(generatedPath, "export const products = ['existing'];\n");
  await writeFile(path.join(publicRoot, "products", "existing", "keep.txt"), "keep");
  const candidate = structuredClone(fixture);
  const revision = hash(candidate);
  const revisionPath = path.join(candidateRoot, candidate.source, candidate.id, "revisions", `${revision}.json`);
  await mkdir(path.join(path.dirname(revisionPath), "media"), { recursive: true });
  await writeCandidateMedia(revisionPath, candidate);
  await writeFile(revisionPath, canonicalJson(candidate));
  const manifest = buildReviewManifest([{ source: candidate.source, id: candidate.id, revision, status: candidate.status,
    reasons: candidate.reasons, evidence: candidate.evidence, candidate }], SOURCE_POLICY,
  { trustedHumanReviewers: TRUSTED_HUMAN_REVIEWERS });
  const approval = { approvedBy: "reviewer", candidateRevisions: [revision], manifestRevision: manifest.revision,
    signature: "explicit local import approval", source: candidate.source };
  await writeFile(approvalPath, JSON.stringify({ manifest, approval }));
  return { root, candidateRoot, catalogPath, publicRoot, generatedPath, approvalPath, sourcePolicy: SOURCE_POLICY,
    trustedHumanReviewers: TRUSTED_HUMAN_REVIEWERS,
    candidate, revision, revisionPath };
}

const validate = async ({ catalog, catalogPath, publicRoot, generatedPath }) => {
  assert.deepEqual(JSON.parse(await readFile(catalogPath, "utf8")), catalog);
  for (const product of catalog.filter(({ handle }) => handle !== "existing"))
    for (const [index, image] of product.images.entries()) assert.deepEqual(
      await readFile(path.join(publicRoot, image.localPath.replace(/^public[\\/]/, ""))), MEDIA_BYTES[index]);
  const generatedBytes = Buffer.from(`export const count = ${catalog.length};\n`);
  await writeFile(generatedPath, generatedBytes);
  return { catalog: { ok: true }, media: { ok: true }, generated: { ok: true, bytes: generatedBytes } };
};

test("approved candidate fixture records genuinely eligible image dimensions", () => {
  assert.equal(fixture.product.images.length >= 3, true);
  for (const image of fixture.product.images) assert.equal(Math.max(image.width, image.height) >= 1600, true);
});

test("requires Task 6 approval and imports only its exact immutable candidate revision", async (t) => {
  const paths = await setup(t);
  await rm(paths.approvalPath);
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /approval/i);
  assert.equal(JSON.parse(await readFile(paths.catalogPath)).length, 1);
});

test("keeps a candidate blocked for missing reuse rights out of downstream import", async (t) => {
  const paths = await setup(t);
  const before = await snapshot(paths);
  const candidate = structuredClone(paths.candidate);
  candidate.status = "blocked";
  candidate.reasons = ["missing-reuse-rights"];
  candidate.evidence = candidate.evidence.filter(({ field }) => field !== "rights");
  delete candidate.product.images[0].rightsBasis;
  await replaceCandidate(paths, candidate);
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /blocked.*cannot be approved/i);
  assert.deepEqual(await snapshot(paths), before);
});

test("import rejects approval under a different reviewed source policy", async (t) => {
  const paths = await setup(t); const before = await snapshot(paths);
  const sourcePolicy = { schemaVersion: 1, sources: [{ ...SOURCE_POLICY.sources[0], adapter: "archive-adapter" }] };
  await assert.rejects(importApprovedCandidates({ ...paths, sourcePolicy, runValidation: validate }), /policy|adapter|manifest/i);
  assert.deepEqual(await snapshot(paths), before);
});

test("invalid approval and policy never trigger journal recovery or cleanup mutations", async (t) => {
  for (const mode of ["missing", "malformed", "stale-policy", "rights-invalid"]) await t.test(mode, async (t) => {
    const paths = await setup(t);
    await installRecoverableCatalogJournal(paths, `invalid-${mode}`);
    let sourcePolicy = paths.sourcePolicy;
    if (mode === "missing") await rm(paths.approvalPath);
    else if (mode === "malformed") await writeFile(paths.approvalPath, "{not-json");
    else if (mode === "stale-policy") sourcePolicy = { schemaVersion: 1,
      sources: [{ ...paths.sourcePolicy.sources[0], adapter: "stale-adapter" }] };
    else {
      const bundle = JSON.parse(await readFile(paths.approvalPath, "utf8"));
      const record = bundle.manifest.records.find(({ status }) => status === "reviewable");
      delete record.candidate.evidence.find(({ field }) => field === "rights").referenceUrl;
      record.evidence = structuredClone(record.candidate.evidence);
      record.revision = hash(record.candidate);
      const payload = structuredClone(bundle.manifest); delete payload.revision;
      bundle.manifest.revision = hash(payload);
      bundle.approval.candidateRevisions = [record.revision];
      bundle.approval.manifestRevision = bundle.manifest.revision;
      await writeFile(paths.approvalPath, JSON.stringify(bundle));
    }
    const before = await snapshot(paths);
    await assert.rejects(importApprovedCandidates({ ...paths, sourcePolicy, runValidation: validate }),
      /approval|policy|manifest|rights|reference|JSON/i);
    assert.deepEqual(await snapshot(paths), before, `${mode} mutated recovery state`);
  });
});

test("imports deterministic local identities without masquerading as supplier identities and preserves unrelated files", async (t) => {
  const paths = await setup(t);
  const result = await importApprovedCandidates({ ...paths, runValidation: validate });
  const catalog = JSON.parse(await readFile(paths.catalogPath));
  assert.equal(result.added, 1);
  assert.equal(catalog.length, 2);
  const product = catalog[1];
  assert.match(product.id, /^sp-local-[a-f0-9]{12}$/);
  assert.notEqual(product.id, product.supplierProductId);
  assert.match(product.variants[0].sku, /^SP-LW-[A-F0-9-]+$/);
  assert.notEqual(product.variants[0].sku, product.variants[0].supplierSku);
  assert.notEqual(product.variants[0].id, product.variants[0].supplierSku);
  assert.deepEqual(await readFile(path.join(paths.publicRoot, "products", "existing", "keep.txt"), "utf8"), "keep");
  assert.deepEqual(await readFile(path.join(paths.publicRoot, product.images[0].src)), MEDIA_BYTES[0]);
});

test("dry-run is deterministic and performs zero production writes", async (t) => {
  const paths = await setup(t);
  const beforeCatalog = await readFile(paths.catalogPath);
  const beforeFiles = await readdir(path.join(paths.publicRoot, "products"));
  const first = await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  const second = await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  assert.deepEqual(first, second);
  assert.deepEqual(await readFile(paths.catalogPath), beforeCatalog);
  assert.deepEqual(await readdir(path.join(paths.publicRoot, "products")), beforeFiles);
});

test("dry-run accepts an approved reviewed candidate with truthful unverified image rights without production writes", async (t) => {
  const paths = await setup(t);
  const candidate = structuredClone(paths.candidate);
  candidate.evidence = candidate.evidence.filter(({ field }) => field !== "rights");
  for (const [index, image] of candidate.product.images.entries()) {
    Object.assign(image, {
      bytes: MEDIA_BYTES[index].length,
      warnings: [],
      rightsBasis: "unverified",
      visualReview: "passed",
      semanticMatch: "exact-product",
      watermark: false,
      reviewType: "human",
      reviewer: HUMAN_REVIEWER,
      reviewedAt: "2026-07-14T00:00:00.000Z",
      reviewReason: "Exact source product view, high resolution, and no visible watermark.",
    });
    delete image.rightsReferenceUrl;
  }
  await replaceCandidate(paths, candidate);
  const before = await snapshot(paths);
  const result = await importApprovedCandidates({ ...paths, dryRun: true, runValidation: async (context) => {
    const rightsErrors = validateCatalog(context.catalog).filter((error) => error.includes("rightsBasis"));
    assert.deepEqual(rightsErrors, []);
    const normalized = context.catalog.find(({ supplierProductId }) => supplierProductId === candidate.product.supplierProductId);
    assert.ok(normalized);
    for (const image of normalized.images) {
      assert.equal(hasOnlyUnverifiedCatalogImageFields(image), true);
      assert.equal(Object.hasOwn(image, "bytes"), false);
      assert.equal(Object.hasOwn(image, "warnings"), false);
      assert.match(image.id, /^sp-local-[a-f0-9]{12}-img-\d{2}$/);
      assert.equal(image.shopifyImageId, null);
      assert.equal(typeof image.src, "string");
      assert.equal(String(image.shopifyImageId).includes("gid://"), false);
    }
    return validate(context);
  } });
  assert.equal(result.added, 1);
  assert.deepEqual(await snapshot(paths), before);
});

test("import rejects a candidate transport byte audit that does not match persisted media", async (t) => {
  const paths = await setup(t);
  const candidate = structuredClone(paths.candidate);
  for (const [index, image] of candidate.product.images.entries()) Object.assign(image, {
    bytes: MEDIA_BYTES[index].length,
    warnings: [],
  });
  candidate.product.images[0].bytes++;
  await replaceCandidate(paths, candidate);
  const before = await snapshot(paths);
  await assert.rejects(importApprovedCandidates({ ...paths, dryRun: true, runValidation: validate }), /byte count|transport audit/i);
  assert.deepEqual(await snapshot(paths), before);
});

test("import boundary rejects authorized images without exact human semantic and watermark review", async (t) => {
  const paths = await setup(t);
  const before = await snapshot(paths);
  const bundle = JSON.parse(await readFile(paths.approvalPath, "utf8"));
  const record = bundle.manifest.records[0];
  delete record.candidate.product.images[0].semanticMatch;
  delete record.candidate.product.images[0].watermark;
  delete record.candidate.product.images[0].reviewer;
  delete record.candidate.product.images[0].reviewedAt;
  delete record.candidate.product.images[0].reviewReason;
  record.revision = hash(record.candidate);
  const payload = structuredClone(bundle.manifest); delete payload.revision;
  bundle.manifest.revision = hash(payload);
  bundle.approval.candidateRevisions = [record.revision];
  bundle.approval.manifestRevision = bundle.manifest.revision;
  await writeFile(paths.approvalPath, JSON.stringify(bundle));
  await assert.rejects(importApprovedCandidates({ ...paths, dryRun: true, runValidation: validate }),
    /three|eligible|semantic|watermark|human review|reviewer/i);
  assert.deepEqual(await snapshot(paths), before);
});

test("rejects tampered, missing, and symlink candidate media before production writes", async (t) => {
  for (const mode of ["tampered", "missing", "symlink"]) {
    await t.test(mode, async (t) => {
      const paths = await setup(t);
      const media = path.join(path.dirname(paths.revisionPath), "media", "blue.jpg");
      if (mode === "tampered") await writeFile(media, "changed");
      else await rm(media);
      if (mode === "symlink") {
        const outside = path.join(paths.root, "outside.jpg"); await writeFile(outside, "outside");
        try { await symlink(outside, media, "file"); }
        catch (error) {
          if (error.code !== "EPERM") throw error;
          const outsideDirectory = path.join(paths.root, "outside-media"); await mkdir(outsideDirectory);
          await symlink(outsideDirectory, media, "junction");
        }
      }
      const before = await readFile(paths.catalogPath);
      await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /media|regular|symbolic/i);
      assert.deepEqual(await readFile(paths.catalogPath), before);
    });
  }
});

test("validation failure leaves prior catalog and assets byte-for-byte intact", async (t) => {
  const paths = await setup(t);
  const before = await readFile(paths.catalogPath);
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: async () => { throw new Error("generator failed"); } }), /generator failed/);
  assert.deepEqual(await readFile(paths.catalogPath), before);
  assert.equal(await readFile(path.join(paths.publicRoot, "products", "existing", "keep.txt"), "utf8"), "keep");
});

test("rejects duplicate product, variant, and image identities", async (t) => {
  const paths = await setup(t);
  const existing = JSON.parse(await readFile(paths.catalogPath));
  const localIdentity = createHash("sha256").update(`${paths.candidate.source}\0${paths.candidate.id}`).digest("hex");
  existing.push({ id: `sp-local-${localIdentity.slice(0, 12)}`, handle: "other", variants: [], images: [] });
  await writeFile(paths.catalogPath, JSON.stringify(existing));
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /duplicate|collision/i);
});

test("rejects production symlink roots", async (t) => {
  const paths = await setup(t);
  const outside = path.join(paths.root, "outside"); await mkdir(outside);
  await rm(paths.publicRoot, { recursive: true }); await symlink(outside, paths.publicRoot, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /symbolic|reparse|junction/i);
  assert.deepEqual(await readdir(outside), []);
});

test("idempotently recovers an interrupted replacement journal before doing new work", async (t) => {
  const paths = await setup(t);
  const original = await readFile(paths.catalogPath);
  const backup = `${paths.catalogPath}.import-backup-recovery-test`;
  await rename(paths.catalogPath, backup);
  await writeFile(paths.catalogPath, "partial");
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "applying", transactionId: "recovery-test",
    actions: [{ type: "replace", destination: paths.catalogPath, backup, hash: hashBytes(Buffer.from("partial")),
      previousHash: hashBytes(original), temp: path.join(path.dirname(paths.catalogPath), ".products.json.replace-recovery-test"), status: "applied" }] });
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  const restored = JSON.parse(original); const after = JSON.parse(await readFile(paths.catalogPath));
  assert.deepEqual(after, restored);
  assert.equal(await existsForTest(backup), false);
});

test("finishes cleanup rather than reverting a journal already marked committed", async (t) => {
  const paths = await setup(t);
  const backup = `${paths.catalogPath}.import-backup-committed-test`;
  await writeFile(backup, "old");
  const committed = await readFile(paths.catalogPath);
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "committed", transactionId: "committed-test",
    actions: [{ type: "replace", destination: paths.catalogPath, backup, hash: hashBytes(committed), previousHash: hashBytes(Buffer.from("old")),
      temp: path.join(path.dirname(paths.catalogPath), ".products.json.replace-committed-test"), status: "applied" }] });
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  assert.deepEqual(await readFile(paths.catalogPath), committed);
  assert.equal(await existsForTest(backup), false);
});

test("startup recovery detects and restores the prior pair after only generated storefront was replaced", async (t) => {
  const paths = await setup(t); const oldGenerated = await readFile(paths.generatedPath); const oldCatalog = await readFile(paths.catalogPath);
  const transactionId = "pair-recovery"; const generatedBackup = `${paths.generatedPath}.import-backup-${transactionId}`;
  const catalogBackup = `${paths.catalogPath}.import-backup-${transactionId}`; await writeFile(generatedBackup, oldGenerated); await writeFile(paths.generatedPath, "new-generated-only");
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "applying", transactionId, actions: [
    { type: "replace", destination: paths.generatedPath, backup: generatedBackup, hash: hashBytes(Buffer.from("new-generated-only")), previousHash: hashBytes(oldGenerated),
      temp: path.join(path.dirname(paths.generatedPath), `.catalog.generated.ts.replace-${transactionId}`), status: "applied" },
    { type: "replace", destination: paths.catalogPath, backup: catalogBackup, hash: hashBytes(Buffer.from("new-catalog")), previousHash: hashBytes(oldCatalog),
      temp: path.join(path.dirname(paths.catalogPath), `.products.json.replace-${transactionId}`), status: "planned" }
  ] });
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  assert.deepEqual(await readFile(paths.generatedPath), oldGenerated); assert.deepEqual(await readFile(paths.catalogPath), oldCatalog);
});

const existsForTest = async (value) => lstat(value).then(() => true, () => false);
const hashBytes = (value) => createHash("sha256").update(value).digest("hex");
async function writeTestJournal(file, payload) {
  await writeFile(file, canonicalJson({ ...payload, checksum: hashBytes(canonicalJson(payload)) }));
}

async function installRecoverableCatalogJournal(paths, transactionId) {
  const original = await readFile(paths.catalogPath);
  const backup = `${paths.catalogPath}.import-backup-${transactionId}`;
  await rename(paths.catalogPath, backup);
  const partial = Buffer.from("partial-catalog");
  await writeFile(paths.catalogPath, partial);
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "applying", transactionId,
    actions: [{ type: "replace", destination: paths.catalogPath, backup, hash: hashBytes(partial), previousHash: hashBytes(original),
      temp: path.join(path.dirname(paths.catalogPath), `.products.json.replace-${transactionId}`), status: "applied" }] });
}

test("candidate fields cannot override deterministic local IDs, SKUs, or null Shopify identities", async (t) => {
  const paths = await setup(t);
  const candidate = structuredClone(paths.candidate);
  candidate.product.id = "SUP-100"; candidate.product.shopifyProductId = "gid://shopify/Product/1";
  candidate.product.images[0].id = "../../image"; candidate.product.variants[0].id = "supplier-variant";
  candidate.product.variants[0].sku = "EVIL"; candidate.product.variants[0].shopifyVariantId = "gid://shopify/ProductVariant/1";
  candidate.evidence.find(({ field }) => field === "variants").value = structuredClone(candidate.product.variants);
  await replaceCandidate(paths, candidate);
  await importApprovedCandidates({ ...paths, runValidation: validate });
  const product = JSON.parse(await readFile(paths.catalogPath)).at(-1);
  assert.match(product.id, /^sp-local-/); assert.equal(product.shopifyProductId, null);
  assert.match(product.images[0].id, /^sp-local-/);
  assert.match(product.variants[0].id, /^sp-local-/); assert.match(product.variants[0].sku, /^SP-LW-/);
  assert.equal(product.variants[0].shopifyVariantId, null);
});

test("rejects traversal, absolute, reserved, and unsafe handle/media segments", async (t) => {
  for (const mutate of [
    (candidate) => { candidate.product.handle = "../outside"; },
    (candidate) => { candidate.product.handle = "CON"; },
    (candidate) => { candidate.product.images[0].candidatePath = "media/../blue.jpg"; },
    (candidate) => { candidate.product.images[0].candidatePath = "C:\\outside.jpg"; }
  ]) await t.test("unsafe candidate path", async (t) => {
    const paths = await setup(t); const candidate = structuredClone(paths.candidate); mutate(candidate); await replaceCandidate(paths, candidate);
    await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /safe|path|segment|reserved|absolute|traversal/i);
  });
});

test("requires validators to verify catalog, media, and exact generated bytes", async (t) => {
  for (const result of [undefined, { catalog: { ok: true }, media: { ok: true } },
    { catalog: { ok: true }, media: { ok: false }, generated: { ok: true, bytes: Buffer.from("x") } }])
    await t.test("invalid contract", async (t) => {
      const paths = await setup(t); const before = await readFile(paths.generatedPath);
      await assert.rejects(importApprovedCandidates({ ...paths, runValidation: async ({ generatedPath }) => {
        await writeFile(generatedPath, "x"); return result;
      } }), /validation|catalog|media|generated/i);
      assert.deepEqual(await readFile(paths.generatedPath), before);
    });
});

test("dry-run rejects a nested production reparse point without touching its outside target", async (t) => {
  const paths = await setup(t); const outside = path.join(paths.root, "outside-product"); await mkdir(outside); await writeFile(path.join(outside, "marker"), "safe");
  const nested = path.join(paths.publicRoot, "products", paths.candidate.product.handle);
  try { await symlink(outside, nested, process.platform === "win32" ? "junction" : "dir"); }
  catch (error) { if (error.code === "EPERM") return t.skip("junction creation unavailable"); throw error; }
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true }), /symbolic|junction|reparse/i);
  assert.equal(await readFile(path.join(outside, "marker"), "utf8"), "safe");
});

test("rolls back byte-for-byte at every media and file replacement fault point", async (t) => {
  for (const point of ["before-media-0", "before-media-mkdir-0", "after-media-mkdir-0", "before-media-temp-write-0", "after-media-temp-write-0",
    "after-media-temp-fsync-0", "before-media-link-0", "after-media-link-0", "after-media-0",
    "before-replace-0", "before-backup-0", "after-backup-0", "before-replace-0-temp-write", "after-replace-0-temp-write",
    "after-replace-0-temp-fsync", "before-replace-0-rename", "after-replace-0-rename", "after-replace-0",
    "before-replace-1", "before-backup-1", "after-backup-1", "before-replace-1-temp-write", "after-replace-1-temp-write",
    "after-replace-1-temp-fsync", "before-replace-1-rename", "after-replace-1-rename", "after-replace-1",
    "before-journal-temp-write", "after-journal-temp-write", "after-journal-temp-fsync", "before-journal-temp-rename", "after-journal-temp-rename",
    "after-media-marker-0-write", "after-media-marker-0-sync", "after-media-marker-0-close",
    "after-media-manifest-0-write", "after-media-manifest-0-sync", "after-media-manifest-0-close",
    "after-media-file-0-0-write", "after-media-file-0-0-sync", "after-media-file-0-0-close"])
    await t.test(point, async (t) => {
      const paths = await setup(t); const before = await snapshot(paths);
      await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate, fault: async (name) => {
        if (name === point) throw Object.assign(new Error(`fault ${point}`), { code: point.includes("replace") ? "EXDEV" : "EINTR" });
      } }), /fault|atomic replacement/i);
      assert.deepEqual(await snapshot(paths), before);
    });
});

test("exact replay is unchanged and performs no production replacement while conflicting replay rejects", async (t) => {
  const paths = await setup(t); await importApprovedCandidates({ ...paths, runValidation: validate });
  const before = await snapshot(paths); const calls = [];
  const replay = await importApprovedCandidates({ ...paths, runValidation: validate, fault: async (point) => calls.push(point) });
  assert.deepEqual(replay, { added: 0, updated: 0, unchanged: 1, products: replay.products }); assert.deepEqual(calls, []); assert.deepEqual(await snapshot(paths), before);
  const catalog = JSON.parse(await readFile(paths.catalogPath)); await writeFile(path.join(paths.publicRoot, catalog.at(-1).images[0].src), "conflict");
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /conflict|collision|validation|media/i);
});

test("malformed and partial journals fail closed without production mutation", async (t) => {
  for (const bytes of ["{", JSON.stringify({ version: 2, phase: "planned" })]) await t.test("bad journal", async (t) => {
    const paths = await setup(t); const before = await snapshot(paths); await writeFile(`${paths.catalogPath}.import-journal.json`, bytes);
    await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /journal.*malformed|journal.*shape|partial/i);
    const after = await snapshot(paths, { ignoreJournal: true }); const beforeWithoutJournal = Object.fromEntries(Object.entries(before).filter(([key]) => !key.endsWith("import-journal.json")));
    assert.deepEqual(after, beforeWithoutJournal);
  });
});

test("startup removes only valid checksummed orphan journal temps and preserves similar user files", async (t) => {
  const paths = await setup(t); const transactionId = "orphan-temp"; const backup = `${paths.catalogPath}.import-backup-${transactionId}`;
  const payload = { version: 2, phase: "planned", transactionId, actions: [{ type: "replace", destination: paths.catalogPath, backup,
    hash: hashBytes(Buffer.from("new")), previousHash: hashBytes(await readFile(paths.catalogPath)),
    temp: path.join(path.dirname(paths.catalogPath), `.products.json.replace-${transactionId}`), status: "planned" }] };
  const orphan = `${paths.catalogPath}.import-journal.json.tmp-owned`; const user = `${paths.catalogPath}.import-journal.json.tmp-user-not-a-journal`;
  await writeTestJournal(orphan, payload); await writeFile(user, "user-owned-similar-name");
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  assert.equal(await existsForTest(orphan), false); assert.equal(await readFile(user, "utf8"), "user-owned-similar-name");
});

test("a checksummed journal cannot redirect recovery outside scoped production paths", async (t) => {
  const paths = await setup(t); const outside = path.join(paths.root, "outside.txt"); const backup = path.join(paths.root, "outside.backup");
  await writeFile(outside, "outside-safe"); await writeFile(backup, "attacker");
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "applying", transactionId: "hostile",
    actions: [{ type: "replace", destination: outside, backup, hash: hashBytes(Buffer.from("changed")), previousHash: hashBytes(Buffer.from("attacker")),
      temp: path.join(path.dirname(outside), ".outside.replace-hostile"), status: "applied" }] });
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /journal.*scope|destination|backup/i);
  assert.equal(await readFile(outside, "utf8"), "outside-safe");
});

test("checksummed journals reject forged sibling temp and media marker names", async (t) => {
  for (const kind of ["replace", "media"]) await t.test(kind, async (t) => {
    const paths = await setup(t); const transactionId = `forged-${kind}`; let action;
    if (kind === "replace") action = { type: "replace", destination: paths.catalogPath, backup: `${paths.catalogPath}.import-backup-${transactionId}`,
      hash: hashBytes(Buffer.from("new")), previousHash: hashBytes(await readFile(paths.catalogPath)), status: "planned",
      temp: path.join(path.dirname(paths.catalogPath), `.user-file-${transactionId}`) };
    else {
      const destination = path.join(paths.publicRoot, "products", "existing", "new.jpg");
      action = { type: "media", mode: "file", destination, existed: false, createdByTransaction: false, files: [{ name: "new.jpg", hash: hashBytes(Buffer.from("new")) }],
        hash: hashBytes(Buffer.from("new")), marker: path.join(paths.publicRoot, "products", `.user-marker-${transactionId}`), staging: null,
        temp: path.join(paths.publicRoot, "products", `.user-marker-${transactionId}.tmp`), status: "planned" };
    }
    await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "planned", transactionId, actions: [action] });
    await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /forged|outside transaction scope/i);
  });
});

test("journal recovery rejects a nested product junction before reading or unlinking its outside victim", async (t) => {
  const paths = await setup(t); const outside = path.join(paths.root, "outside-recovery"); await mkdir(outside);
  const victim = path.join(outside, "victim.jpg"); const bytes = Buffer.from("outside-byte-exact"); await writeFile(victim, bytes);
  const trap = path.join(paths.publicRoot, "products", "trap");
  try { await symlink(outside, trap, process.platform === "win32" ? "junction" : "dir"); }
  catch (error) { if (error.code === "EPERM") return t.skip("junction creation unavailable"); throw error; }
  const destination = path.join(trap, "victim.jpg"); const token = hashBytes(destination).slice(0, 16);
  const marker = path.join(paths.publicRoot, "products", `.import-marker-junction-test-${token}`);
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "applying", transactionId: "junction-test",
    actions: [{ type: "media", mode: "file", destination, existed: false, createdByTransaction: true, files: [{ name: "victim.jpg", hash: hashBytes(bytes) }],
      hash: hashBytes(bytes), marker, staging: null, temp: `${marker}.tmp`, status: "applied" }] });
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /symbolic|junction|reparse|resolve/i);
  assert.deepEqual(await readFile(victim), bytes);
});

test("validation receives the complete prospective public tree including unrelated user files", async (t) => {
  const paths = await setup(t); const unrelated = path.join(paths.publicRoot, "products", "existing", "user-note.txt"); await writeFile(unrelated, "user-owned");
  const result = await importApprovedCandidates({ ...paths, runValidation: async (context) => {
    assert.equal(await readFile(path.join(context.publicRoot, "products", "existing", "user-note.txt"), "utf8"), "user-owned");
    return validate(context);
  } });
  assert.equal(result.added, 1); assert.equal(await readFile(unrelated, "utf8"), "user-owned");
});

test("validation can reject an unrelated orphan from the complete prospective tree without production writes", async (t) => {
  const paths = await setup(t); const orphan = path.join(paths.publicRoot, "products", "existing", "orphan.bin"); await writeFile(orphan, "orphan");
  const before = await snapshot(paths);
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: async (context) => {
    await readFile(path.join(context.publicRoot, "products", "existing", "orphan.bin")); throw new Error("orphan validator rejected");
  } }), /orphan validator rejected/);
  assert.deepEqual(await snapshot(paths), before);
});

test("an EEXIST concurrent media winner is hash-verified and never removed as transaction-owned", async (t) => {
  const paths = await setup(t); const destination = path.join(paths.publicRoot, "products", "blue-ink", "01-c1c2b34cac78.jpg"); await mkdir(path.dirname(destination)); let won = false;
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate, fault: async (point) => {
    if (point === "before-media-link-0") { await writeFile(destination, Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]), { flag: "wx" }); won = true; }
    if (point === "before-replace-0") throw new Error("stop after winner");
  } }), /stop after winner/);
  assert.equal(won, true); assert.deepEqual(await readFile(destination), Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
});

test("a successful full commit preserves an EEXIST winner and cleanup restart is idempotent", async (t) => {
  const paths = await setup(t); const destination = path.join(paths.publicRoot, "products", "blue-ink", "01-c1c2b34cac78.jpg"); await mkdir(path.dirname(destination));
  const bytes = Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]); let won = false;
  const result = await importApprovedCandidates({ ...paths, runValidation: validate, fault: async (point) => {
    if (point === "before-media-link-0") { await writeFile(destination, bytes, { flag: "wx" }); won = true; }
  } });
  assert.equal(result.added, 1); assert.equal(won, true); assert.deepEqual(await readFile(destination), bytes);
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true }); assert.deepEqual(await readFile(destination), bytes);
});

test("committed cleanup resumes after file marker or directory marker was already removed", async (t) => {
  const paths = await setup(t); const transactionId = "cleanup-resume"; const products = path.join(paths.publicRoot, "products");
  const destination = path.join(products, "existing", "owned.jpg"); const bytes = Buffer.from("owned"); await writeFile(destination, bytes);
  const token = hashBytes(destination).slice(0, 16); const marker = path.join(products, `.import-marker-${transactionId}-${token}`);
  await link(destination, marker); await unlink(marker);
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "committed", transactionId, actions: [{ type: "media", mode: "file",
    destination, existed: false, createdByTransaction: true, files: [{ name: "owned.jpg", hash: hashBytes(bytes) }], hash: hashBytes(bytes), marker, staging: null, temp: `${marker}.tmp`, status: "applied" }] });
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true }); assert.deepEqual(await readFile(destination), bytes);

  const directoryId = "directory-cleanup-resume"; const directory = path.join(products, "owned-directory"); await mkdir(directory);
  const dirToken = hashBytes(directory).slice(0, 16); const staging = path.join(products, `.import-directory-${directoryId}-${dirToken}`);
  const directoryMarker = path.join(directory, `.import-owner-${directoryId}`); const manifestPath = path.join(directory, `.manifest-${directoryId}.json`);
  const manifest = Buffer.from(canonicalJson([])); await writeFile(manifestPath, manifest);
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "committed", transactionId: directoryId, actions: [{ type: "media", mode: "directory",
    destination: directory, existed: false, createdByTransaction: true, files: [], hash: hashBytes(manifest), marker: directoryMarker, staging,
    temp: path.join(staging, path.basename(manifestPath)), status: "applied" }] });
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true }); assert.equal(await existsForTest(manifestPath), false);
});

test("committed marker-only restart rejects unrelated contained marker content and preserves it", async (t) => {
  const paths = await setup(t); const transactionId = "forged-marker-only"; const products = path.join(paths.publicRoot, "products");
  const destination = path.join(products, "user-directory"); await mkdir(destination); const token = hashBytes(destination).slice(0, 16);
  const staging = path.join(products, `.import-directory-${transactionId}-${token}`); const marker = path.join(destination, `.import-owner-${transactionId}`);
  const temp = path.join(staging, `.manifest-${transactionId}.json`); const userBytes = Buffer.from("user-owned-marker-content"); await writeFile(marker, userBytes);
  const manifestHash = hashBytes(Buffer.from(canonicalJson([])));
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "committed", transactionId, actions: [{ type: "media", mode: "directory",
    destination, existed: false, createdByTransaction: true, files: [], hash: manifestHash, marker, staging, temp, status: "applied" }] });
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /marker proof mismatch/i);
  assert.deepEqual(await readFile(marker), userBytes);
});

test("a parent junction race after mkdir is rejected before media temp or link creation", async (t) => {
  const paths = await setup(t); const before = await snapshot(paths); const parent = path.join(paths.publicRoot, "products", "blue-ink"); const outside = path.join(paths.root, "race-outside"); await mkdir(outside);
  let raced = false;
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate, fault: async (point) => {
    if (point !== "after-media-mkdir-unverified-0") return;
    try { await symlink(outside, parent, process.platform === "win32" ? "junction" : "dir"); raced = true; }
    catch (error) { if (error.code !== "EPERM") throw error; }
  } }), /symbolic|junction|reparse|resolve|EPERM/i);
  if (!raced) return t.skip("junction creation unavailable");
  await rm(parent, { recursive: true });
  assert.deepEqual(await readdir(outside), []);
  assert.deepEqual(await snapshot(paths), before);
});

test("replacing the owned staging directory with a junction writes nothing outside", async (t) => {
  const paths = await setup(t); const before = await snapshot(paths); const outside = path.join(paths.root, "staging-race-outside"); await mkdir(outside); let racedPath;
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate, fault: async (point) => {
    if (point !== "after-media-mkdir-unverified-0") return;
    const products = path.join(paths.publicRoot, "products"); const name = (await readdir(products)).find((value) => value.startsWith(".import-directory-"));
    racedPath = path.join(products, name); await rm(racedPath, { recursive: true });
    await symlink(outside, racedPath, process.platform === "win32" ? "junction" : "dir");
  } }), /same regular owned|symbolic|junction|reparse/i);
  if (racedPath && await existsForTest(racedPath)) await rm(racedPath, { recursive: true });
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  assert.deepEqual(await readdir(outside), []); assert.deepEqual(await snapshot(paths), before);
});

test("committed cleanup rejects a raced destination junction and preserves outside marker bytes", async (t) => {
  const paths = await setup(t); const transactionId = "committed-junction"; const destination = path.join(paths.publicRoot, "products", "blue-ink");
  const token = hashBytes(destination).slice(0, 16); const staging = path.join(paths.publicRoot, "products", `.import-directory-${transactionId}-${token}`);
  const marker = path.join(destination, `.import-owner-${transactionId}`); const temp = path.join(staging, `.manifest-${transactionId}.json`);
  const manifest = Buffer.from(canonicalJson([{ name: "image.jpg", hash: hashBytes(Buffer.from("image")) }]));
  const outside = path.join(paths.root, "committed-outside"); await mkdir(outside); await writeFile(path.join(outside, path.basename(marker)), "outside-marker");
  await writeFile(path.join(outside, path.basename(temp)), manifest);
  await symlink(outside, destination, process.platform === "win32" ? "junction" : "dir");
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "committed", transactionId, actions: [{ type: "media", mode: "directory",
    destination, existed: false, createdByTransaction: true, files: [{ name: "image.jpg", hash: hashBytes(Buffer.from("image")) }], hash: hashBytes(manifest), marker, staging, temp, status: "applied" }] });
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /symbolic|junction|reparse|resolve/i);
  assert.equal(await readFile(path.join(outside, path.basename(marker)), "utf8"), "outside-marker");
});

test("committed file cleanup rejects a raced products junction and preserves its external exact marker", async (t) => {
  const paths = await setup(t); const transactionId = "committed-file-junction"; const products = path.join(paths.publicRoot, "products");
  const outside = path.join(paths.root, "file-cleanup-outside"); await mkdir(outside); const destination = path.join(products, "trap", "victim.jpg");
  const token = hashBytes(destination).slice(0, 16); const marker = path.join(products, `.import-marker-${transactionId}-${token}`); const externalMarker = path.join(outside, path.basename(marker));
  const bytes = Buffer.from("outside-marker-byte-exact"); await writeFile(externalMarker, bytes); await mkdir(path.join(outside, "trap")); await writeFile(path.join(outside, "trap", "victim.jpg"), bytes);
  await rm(products, { recursive: true }); await symlink(outside, products, process.platform === "win32" ? "junction" : "dir");
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "committed", transactionId, actions: [{ type: "media", mode: "file",
    destination, existed: false, createdByTransaction: true, files: [{ name: "victim.jpg", hash: hashBytes(bytes) }], hash: hashBytes(bytes), marker, staging: null, temp: `${marker}.tmp`, status: "applied" }] });
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /symbolic|junction|reparse|resolve/i);
  assert.deepEqual(await readFile(externalMarker), bytes); assert.deepEqual(await readFile(path.join(outside, "trap", "victim.jpg")), bytes);
});

test("atomic replacement capability failure rolls back published media without touching old files", async (t) => {
  const paths = await setup(t); const before = await snapshot(paths);
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate, replaceFile: async () => {
    throw Object.assign(new Error("atomic replacement unavailable"), { code: "EXDEV" });
  } }), /atomic replacement unavailable/);
  assert.deepEqual(await snapshot(paths), before);
});

test("a cleanup interruption after committed phase keeps the complete new transaction", async (t) => {
  const paths = await setup(t);
  const result = await importApprovedCandidates({ ...paths, runValidation: validate, fault: async (point) => {
    if (point === "after-commit") throw new Error("cleanup interrupted");
  } });
  assert.equal(result.added, 1); assert.equal(JSON.parse(await readFile(paths.catalogPath)).length, 2);
  assert.equal(await existsForTest(`${paths.catalogPath}.import-journal.json`), false);
});

async function snapshot(paths, { ignoreJournal = false } = {}) {
  const result = {};
  for (const root of [path.dirname(paths.catalogPath), paths.publicRoot, path.dirname(paths.generatedPath)]) await walk(root, root, result, ignoreJournal);
  return result;
}
async function walk(root, current, result, ignoreJournal) {
  for (const entry of await readdir(current, { withFileTypes: true })) {
    const absolute = path.join(current, entry.name); const key = `${root}:${path.relative(root, absolute)}`;
    if (ignoreJournal && key.endsWith("import-journal.json")) continue;
    if (entry.isDirectory()) { result[`${key}/`] = "dir"; await walk(root, absolute, result, ignoreJournal); }
    else if (entry.isSymbolicLink()) result[key] = `link:${await readlinkForTest(absolute)}`;
    else result[key] = (await readFile(absolute)).toString("hex");
  }
}
const readlinkForTest = async (value) => import("node:fs/promises").then(({ readlink }) => readlink(value));

async function replaceCandidate(paths, candidate) {
  await rm(path.join(paths.candidateRoot, paths.candidate.source, paths.candidate.id), { recursive: true, force: true });
  const revision = hash(candidate); const revisionPath = path.join(paths.candidateRoot, candidate.source, candidate.id, "revisions", `${revision}.json`);
  await mkdir(path.join(path.dirname(revisionPath), "media"), { recursive: true });
  await writeCandidateMedia(revisionPath, candidate);
  await writeFile(revisionPath, canonicalJson(candidate));
  const manifest = buildReviewManifest([{ source: candidate.source, id: candidate.id, revision, status: candidate.status,
    reasons: candidate.reasons, evidence: candidate.evidence, candidate }], paths.sourcePolicy,
  { trustedHumanReviewers: paths.trustedHumanReviewers });
  await writeFile(paths.approvalPath, JSON.stringify({ manifest, approval: { approvedBy: "reviewer", candidateRevisions: [revision],
    manifestRevision: manifest.revision, signature: "explicit local import approval", source: candidate.source } }));
}
