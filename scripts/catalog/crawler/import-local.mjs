import { createHash, randomUUID } from "node:crypto";
import { access, cp, lstat, mkdir, open, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { canonicalJson } from "./candidate-store.mjs";
import { validateApproval } from "./review.mjs";

const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const exists = async (value) => access(value).then(() => true, () => false);

async function assertPlainPath(value, label, allowMissing = false) {
  const absolute = path.resolve(value);
  const parsed = path.parse(absolute);
  let current = parsed.root;
  for (const part of absolute.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      const info = await lstat(current);
      if (info.isSymbolicLink()) throw new Error(`${label} contains a symbolic link, junction, or reparse point`);
    } catch (error) {
      if (error.code === "ENOENT" && allowMissing) return;
      throw error;
    }
  }
}

async function readRegularFile(file, root, label) {
  const absolute = path.resolve(file);
  const base = path.resolve(root);
  if (absolute !== base && !absolute.startsWith(`${base}${path.sep}`)) throw new Error(`${label} escapes candidate root`);
  await assertPlainPath(absolute, label);
  const before = await lstat(absolute);
  if (!before.isFile() || before.isSymbolicLink()) throw new Error(`${label} must be regular media`);
  const handle = await open(absolute, "r");
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino) throw new Error(`${label} changed while being read`);
    const bytes = await handle.readFile();
    const after = await lstat(absolute);
    if (after.dev !== opened.dev || after.ino !== opened.ino || after.isSymbolicLink()) throw new Error(`${label} changed while being read`);
    return bytes;
  } finally { await handle.close(); }
}

async function recover(journalPath) {
  if (!await exists(journalPath)) return;
  const journal = JSON.parse(await readFile(journalPath, "utf8"));
  if (journal.phase === "committed") {
    for (const item of journal.replacements ?? []) await rm(item.backup, { recursive: true, force: true });
  } else {
    for (const item of [...(journal.replacements ?? [])].reverse()) {
      if (await exists(item.backup)) {
        if (await exists(item.destination)) await rm(item.destination, { recursive: true, force: true });
        await rename(item.backup, item.destination);
      } else if (!item.existed && await exists(item.destination)) await rm(item.destination, { recursive: true, force: true });
    }
  }
  await rm(journal.stageRoot, { recursive: true, force: true });
  await rm(journalPath, { force: true });
}

function makeProduct(record, media) {
  const product = structuredClone(record.candidate.product);
  const identity = sha256(`${record.source}\0${record.id}`);
  product.id = `sp-local-${identity.slice(0, 12)}`;
  product.images = product.images.map((image, index) => {
    const extension = path.extname(image.candidatePath).toLowerCase();
    const filename = `${String(index + 1).padStart(2, "0")}-${sha256(media[index]).slice(0, 12)}${extension}`;
    const rest = structuredClone(image); delete rest.candidatePath;
    return { id: `${product.id}-img-${String(index + 1).padStart(2, "0")}`, ...rest,
      src: `/products/${product.handle}/${filename}`, localPath: `public/products/${product.handle}/${filename}`,
      sha256: sha256(media[index]) };
  });
  product.variants = product.variants.map((variant, index) => ({ id: `${product.id}-v-${String(index + 1).padStart(2, "0")}`,
    sku: `SP-LW-${identity.slice(0, 10).toUpperCase()}-${String(index + 1).padStart(2, "0")}`, ...variant,
    imageId: variant.imageId ?? product.images[0]?.id }));
  return product;
}

function assertUnique(catalog) {
  for (const [label, values] of [
    ["product ID", catalog.map((p) => p.id)], ["product handle", catalog.map((p) => p.handle)],
    ["variant ID", catalog.flatMap((p) => p.variants?.map((v) => v.id) ?? [])],
    ["variant SKU", catalog.flatMap((p) => p.variants?.map((v) => v.sku) ?? [])],
    ["image ID", catalog.flatMap((p) => p.images?.map((i) => i.id) ?? [])]
  ]) {
    const seen = new Set();
    for (const value of values) { if (seen.has(value)) throw new Error(`duplicate ${label} collision: ${value}`); seen.add(value); }
  }
}

export async function importApprovedCandidates({ approvalPath, candidateRoot, catalogPath, publicRoot, runValidation, dryRun = false }) {
  if (typeof runValidation !== "function") throw new TypeError("runValidation is required");
  const journalPath = `${path.resolve(catalogPath)}.import-journal.json`;
  await recover(journalPath);
  await assertPlainPath(catalogPath, "catalog path");
  await assertPlainPath(publicRoot, "public root");
  await assertPlainPath(candidateRoot, "candidate root");
  let bundle;
  try { bundle = JSON.parse(await readFile(approvalPath, "utf8")); }
  catch (error) { throw new Error(`approval is required and unreadable: ${error.message}`); }
  if (!bundle || Object.keys(bundle).sort().join(",") !== "approval,manifest") throw new TypeError("approval artifact must contain only manifest and approval");
  const approved = validateApproval(bundle.manifest, bundle.approval);
  const mediaByRevision = new Map();
  for (const record of approved) {
    const revisionPath = path.join(path.resolve(candidateRoot), record.source, record.id, "revisions", `${record.revision}.json`);
    const bytes = await readRegularFile(revisionPath, candidateRoot, "candidate revision");
    if (sha256(bytes) !== record.revision || canonicalJson(JSON.parse(bytes)) !== canonicalJson(record.candidate))
      throw new Error(`candidate revision ${record.revision} is missing, tampered, or does not match approval`);
    const media = [];
    for (const image of record.candidate.product?.images ?? []) {
      if (typeof image.candidatePath !== "string" || path.isAbsolute(image.candidatePath)) throw new Error("candidate media path must be relative");
      const bytes = await readRegularFile(path.join(path.dirname(revisionPath), image.candidatePath), path.dirname(revisionPath), "candidate media");
      if (!/^[a-f0-9]{64}$/.test(image.sha256 ?? "") || sha256(bytes) !== image.sha256)
        throw new Error(`candidate media is tampered or lacks an approved SHA-256: ${image.candidatePath}`);
      media.push(bytes);
    }
    mediaByRevision.set(record.revision, media);
  }
  const oldCatalogBytes = await readFile(catalogPath);
  const current = JSON.parse(oldCatalogBytes);
  const imported = approved.map((record) => makeProduct(record, mediaByRevision.get(record.revision)));
  const prospective = structuredClone(current);
  let added = 0; let updated = 0;
  for (const product of imported) {
    const identityMatches = prospective.map((value, index) => ({ value, index })).filter(({ value }) =>
      value.supplierProductId === product.supplierProductId && value.sourceProductUrl === product.sourceProductUrl);
    const localCollisions = prospective.filter((value) => (value.id === product.id || value.handle === product.handle) &&
      !(value.supplierProductId === product.supplierProductId && value.sourceProductUrl === product.sourceProductUrl));
    if (identityMatches.length > 1 || localCollisions.length || (identityMatches.length === 1 && identityMatches[0].value.id !== product.id))
      throw new Error(`product identity collision: ${product.handle}`);
    const matches = identityMatches;
    if (matches.length) { prospective[matches[0].index] = product; updated++; } else { prospective.push(product); added++; }
  }
  assertUnique(prospective);
  const summary = { added, updated, unchanged: current.length - updated, products: imported.map(({ id, handle }) => ({ id, handle })) };
  summary.products.sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const stageRoot = path.join(path.dirname(path.resolve(catalogPath)), `.import-stage-${sha256(canonicalJson(summary)).slice(0, 12)}-${randomUUID()}`);
  const stagedCatalog = path.join(stageRoot, "products.json");
  const stagedPublic = path.join(stageRoot, "public");
  await mkdir(stageRoot, { recursive: true });
  try {
    await cp(publicRoot, stagedPublic, { recursive: true, force: false, errorOnExist: true });
    await writeFile(stagedCatalog, `${JSON.stringify(prospective, null, 2)}\n`, { flag: "wx" });
    for (let recordIndex = 0; recordIndex < approved.length; recordIndex++) {
      const product = imported[recordIndex];
      const destination = path.join(stagedPublic, "products", product.handle);
      await mkdir(destination, { recursive: true });
      const previous = current.find((value) => value.id === product.id);
      for (const image of previous?.images ?? []) {
        const oldPath = path.resolve(stagedPublic, image.localPath?.replace(/^public[\\/]/, "") ?? "outside");
        if (oldPath.startsWith(`${path.resolve(destination)}${path.sep}`)) await rm(oldPath, { force: true });
      }
      const media = mediaByRevision.get(approved[recordIndex].revision);
      for (let index = 0; index < product.images.length; index++)
        await writeFile(path.join(destination, path.basename(product.images[index].localPath)), media[index], { flag: "wx" });
    }
    await runValidation({ catalog: prospective, catalogPath: stagedCatalog, publicRoot: stagedPublic });
    if (dryRun) { await rm(stageRoot, { recursive: true, force: true }); return summary; }
    const replacements = [];
    const journal = { version: 1, phase: "prepared", stageRoot, replacements };
    await writeFile(journalPath, JSON.stringify(journal), { flag: "wx" });
    const targets = [{ staged: stagedCatalog, destination: path.resolve(catalogPath) }, ...imported.map((product) => ({
      staged: path.join(stagedPublic, "products", product.handle), destination: path.join(path.resolve(publicRoot), "products", product.handle) }))];
    for (const [index, target] of targets.entries()) {
      const existed = await exists(target.destination); const backup = `${target.destination}.import-backup-${randomUUID()}`;
      replacements.push({ ...target, backup, existed });
      journal.phase = `replacing-${index}`; await writeFile(journalPath, JSON.stringify(journal));
      if (existed) await rename(target.destination, backup);
      try { await rename(target.staged, target.destination); }
      catch (error) { if (existed && await exists(backup)) await rename(backup, target.destination); throw error; }
    }
    journal.phase = "committed"; await writeFile(journalPath, JSON.stringify(journal));
    for (const item of replacements) await rm(item.backup, { recursive: true, force: true });
    await rm(stageRoot, { recursive: true, force: true }); await rm(journalPath, { force: true });
    return summary;
  } catch (error) {
    if (await exists(journalPath)) await recover(journalPath); else await rm(stageRoot, { recursive: true, force: true });
    throw error;
  }
}
