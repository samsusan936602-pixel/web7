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
  const approvalPath = path.join(root, "approval.json");
  await mkdir(path.dirname(catalogPath), { recursive: true });
  await mkdir(path.join(publicRoot, "products", "existing"), { recursive: true });
  await writeFile(catalogPath, JSON.stringify([{ id: "sp-existing", handle: "existing", variants: [], images: [] }], null, 2));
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
  return { root, candidateRoot, catalogPath, publicRoot, approvalPath, candidate, revision, revisionPath };
}

const validate = async ({ catalog, catalogPath, publicRoot }) => {
  assert.deepEqual(JSON.parse(await readFile(catalogPath, "utf8")), catalog);
  for (const product of catalog.filter(({ handle }) => handle !== "existing"))
    for (const image of product.images) assert.deepEqual(await readFile(path.join(publicRoot, image.localPath.replace(/^public[\\/]/, ""))), Buffer.from([0xff, 0xd8, 1, 2, 0xff, 0xd9]));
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
  const backup = `${paths.catalogPath}.backup`;
  await rename(paths.catalogPath, backup);
  await writeFile(paths.catalogPath, "partial");
  const stageRoot = path.join(paths.root, "abandoned-stage"); await mkdir(stageRoot);
  await writeFile(`${paths.catalogPath}.import-journal.json`, JSON.stringify({ version: 1, phase: "replacing-0", stageRoot,
    replacements: [{ destination: paths.catalogPath, backup, existed: true }] }));
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  const restored = JSON.parse(original); const after = JSON.parse(await readFile(paths.catalogPath));
  assert.deepEqual(after, restored);
  assert.equal(await existsForTest(stageRoot), false);
});

test("finishes cleanup rather than reverting a journal already marked committed", async (t) => {
  const paths = await setup(t);
  const backup = `${paths.catalogPath}.backup`;
  await writeFile(backup, "old");
  const committed = await readFile(paths.catalogPath);
  const stageRoot = path.join(paths.root, "committed-stage"); await mkdir(stageRoot);
  await writeFile(`${paths.catalogPath}.import-journal.json`, JSON.stringify({ version: 1, phase: "committed", stageRoot,
    replacements: [{ destination: paths.catalogPath, backup, existed: true }] }));
  await importApprovedCandidates({ ...paths, runValidation: validate, dryRun: true });
  assert.deepEqual(await readFile(paths.catalogPath), committed);
  assert.equal(await existsForTest(backup), false);
});

const existsForTest = async (value) => lstat(value).then(() => true, () => false);
