import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { canonicalJson } from "./candidate-store.mjs";
import { buildReviewManifest } from "./review.mjs";
import { importApprovedCandidates } from "./import-local.mjs";

const fixture = JSON.parse(await readFile(new URL("./fixtures/approved-candidate.json", import.meta.url), "utf8"));
const hash = (value) => createHash("sha256").update(canonicalJson(value)).digest("hex");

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
  await writeFile(path.join(path.dirname(revisionPath), "media", "blue.jpg"), Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
  await writeFile(revisionPath, canonicalJson(candidate));
  const manifest = buildReviewManifest([{ source: candidate.source, id: candidate.id, revision, status: candidate.status,
    reasons: candidate.reasons, evidence: candidate.evidence, candidate }]);
  const approval = { approvedBy: "reviewer", candidateRevisions: [revision], manifestRevision: manifest.revision,
    signature: "explicit local import approval", source: candidate.source };
  await writeFile(approvalPath, JSON.stringify({ manifest, approval }));
  return { root, candidateRoot, catalogPath, publicRoot, generatedPath, approvalPath, candidate, revision, revisionPath };
}

const validate = async ({ catalog, catalogPath, publicRoot, generatedPath }) => {
  assert.deepEqual(JSON.parse(await readFile(catalogPath, "utf8")), catalog);
  for (const product of catalog.filter(({ handle }) => handle !== "existing"))
    for (const image of product.images) assert.deepEqual(await readFile(path.join(publicRoot, image.localPath.replace(/^public[\\/]/, ""))), Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
  const generatedBytes = Buffer.from(`export const count = ${catalog.length};\n`);
  await writeFile(generatedPath, generatedBytes);
  return { catalog: { ok: true }, media: { ok: true }, generated: { ok: true, bytes: generatedBytes } };
};

test("requires Task 6 approval and imports only its exact immutable candidate revision", async (t) => {
  const paths = await setup(t);
  await rm(paths.approvalPath);
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /approval/i);
  assert.equal(JSON.parse(await readFile(paths.catalogPath)).length, 1);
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
  assert.deepEqual(await readFile(path.join(paths.publicRoot, product.images[0].src)), Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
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
      previousHash: hashBytes(original), status: "applied" }] });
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
    actions: [{ type: "replace", destination: paths.catalogPath, backup, hash: hashBytes(committed), previousHash: hashBytes(Buffer.from("old")), status: "applied" }] });
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  assert.deepEqual(await readFile(paths.catalogPath), committed);
  assert.equal(await existsForTest(backup), false);
});

const existsForTest = async (value) => lstat(value).then(() => true, () => false);
const hashBytes = (value) => createHash("sha256").update(value).digest("hex");
async function writeTestJournal(file, payload) {
  await writeFile(file, canonicalJson({ ...payload, checksum: hashBytes(canonicalJson(payload)) }));
}

test("candidate fields cannot override deterministic local IDs, SKUs, or null Shopify identities", async (t) => {
  const paths = await setup(t);
  const candidate = structuredClone(paths.candidate);
  candidate.product.id = "SUP-100"; candidate.product.shopifyProductId = "gid://shopify/Product/1";
  candidate.product.images[0].id = "../../image"; candidate.product.variants[0].id = "supplier-variant";
  candidate.product.variants[0].sku = "EVIL"; candidate.product.variants[0].shopifyVariantId = "gid://shopify/ProductVariant/1";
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
  for (const point of ["before-media-0", "after-media-0", "before-replace-0", "after-replace-0", "before-replace-1", "after-replace-1"])
    await t.test(point, async (t) => {
      const paths = await setup(t); const before = await snapshot(paths);
      await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate, fault: async (name) => {
        if (name === point) throw Object.assign(new Error(`fault ${point}`), { code: point.includes("replace") ? "EXDEV" : "EINTR" });
      } }), /fault/);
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

test("a checksummed journal cannot redirect recovery outside scoped production paths", async (t) => {
  const paths = await setup(t); const outside = path.join(paths.root, "outside.txt"); const backup = path.join(paths.root, "outside.backup");
  await writeFile(outside, "outside-safe"); await writeFile(backup, "attacker");
  await writeTestJournal(`${paths.catalogPath}.import-journal.json`, { version: 2, phase: "applying", transactionId: "hostile",
    actions: [{ type: "replace", destination: outside, backup, hash: hashBytes(Buffer.from("changed")), previousHash: hashBytes(Buffer.from("attacker")), status: "applied" }] });
  await assert.rejects(importApprovedCandidates({ ...paths, runValidation: validate }), /journal.*scope|destination|backup/i);
  assert.equal(await readFile(outside, "utf8"), "outside-safe");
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
  await writeFile(path.join(path.dirname(revisionPath), "media", "blue.jpg"), Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
  await writeFile(revisionPath, canonicalJson(candidate));
  const manifest = buildReviewManifest([{ source: candidate.source, id: candidate.id, revision, status: candidate.status,
    reasons: candidate.reasons, evidence: candidate.evidence, candidate }]);
  await writeFile(paths.approvalPath, JSON.stringify({ manifest, approval: { approvedBy: "reviewer", candidateRevisions: [revision],
    manifestRevision: manifest.revision, signature: "explicit local import approval", source: candidate.source } }));
}
