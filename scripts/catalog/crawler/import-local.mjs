import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, copyFile, link, lstat, mkdir, open, readFile, realpath, rename, rm, rmdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { canonicalJson } from "./candidate-store.mjs";
import { validateApproval } from "./review.mjs";

const HASH = /^[a-f0-9]{64}$/;
const HANDLE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const RESERVED = /^(?:con|prn|aux|nul|clock\$|com[1-9]|lpt[1-9])(?:\..*)?$/i;
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const exists = async (value) => access(value).then(() => true, () => false);
const inside = (root, value) => value === root || value.startsWith(`${root}${path.sep}`);

function safeSegment(value, label) {
  if (typeof value !== "string" || !SEGMENT.test(value) || value === "." || value === ".." || RESERVED.test(value) || /[. ]$/.test(value))
    throw new TypeError(`${label} contains an unsafe or reserved path segment`);
  return value;
}

function safeRelative(value, label) {
  if (typeof value !== "string" || !value || path.isAbsolute(value) || /^[A-Za-z]:/.test(value) || value.includes("\\"))
    throw new TypeError(`${label} must be a safe relative path`);
  const parts = value.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) throw new TypeError(`${label} contains traversal segments`);
  parts.forEach((part) => safeSegment(part, label));
  return parts;
}

async function assertNoReparse(value, label, { missingLeaf = false } = {}) {
  const absolute = path.resolve(value); const parsed = path.parse(absolute); let current = parsed.root;
  for (const part of absolute.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      const info = await lstat(current);
      if (info.isSymbolicLink()) throw new Error(`${label} contains a symbolic link, junction, or reparse point`);
    } catch (error) {
      if (error.code === "ENOENT" && missingLeaf) return;
      throw error;
    }
  }
}

async function resolvedInside(root, value, label, allowMissing = false) {
  const base = path.resolve(root); const target = path.resolve(value);
  if (!inside(base, target)) throw new Error(`${label} escapes its root`);
  await assertNoReparse(base, `${label} root`);
  await assertNoReparse(target, label, { missingLeaf: allowMissing });
  const realBase = await realpath(base);
  if (!allowMissing || await exists(target)) {
    const actual = await realpath(target);
    if (!inside(realBase, actual)) throw new Error(`${label} resolves outside its root`);
  }
  return target;
}

async function readVerified(file, root, label) {
  const absolute = await resolvedInside(root, file, label);
  const before = await lstat(absolute);
  if (!before.isFile() || before.isSymbolicLink()) throw new Error(`${label} must be a regular file`);
  const handle = await open(absolute, "r");
  try {
    const opened = await handle.stat(); const bytes = await handle.readFile(); const after = await lstat(absolute);
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || after.dev !== opened.dev || after.ino !== opened.ino || after.isSymbolicLink())
      throw new Error(`${label} changed while being read`);
    return bytes;
  } finally { await handle.close(); }
}

async function fsyncDirectory(directory) {
  try { const handle = await open(directory, "r"); try { await handle.sync(); } finally { await handle.close(); } }
  catch (error) { if (!new Set(["EINVAL", "EISDIR", "EPERM", "ENOTSUP"]).has(error.code)) throw error; }
}

async function durableFile(file, bytes, flag = "wx") {
  const handle = await open(file, flag);
  try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
}

function sealJournal(payload) { return { ...payload, checksum: sha256(canonicalJson(payload)) }; }
function parseJournal(bytes) {
  let journal; try { journal = JSON.parse(bytes); } catch { throw new Error("transaction journal is malformed or partial"); }
  const keys = Object.keys(journal).sort().join(",");
  if (keys !== "actions,checksum,phase,transactionId,version" || journal.version !== 2 || !["planned", "applying", "committed"].includes(journal.phase) ||
      typeof journal.transactionId !== "string" || !Array.isArray(journal.actions)) throw new Error("transaction journal has an invalid closed shape or version");
  const { checksum, ...payload } = journal;
  if (!HASH.test(checksum ?? "") || sha256(canonicalJson(payload)) !== checksum) throw new Error("transaction journal checksum mismatch");
  for (const action of journal.actions) {
    const expected = action.type === "media" ? "destination,existed,hash,parentExisted,status,type" : "backup,destination,hash,previousHash,status,type";
    if (!action || Object.keys(action).sort().join(",") !== expected || !["planned", "backup-ready", "applied"].includes(action.status) ||
        !["media", "replace"].includes(action.type) || !HASH.test(action.hash ?? "")) throw new Error("transaction journal action is malformed");
  }
  return journal;
}

async function writeJournal(journalPath, journal) {
  const sealed = sealJournal(journal); const temp = `${journalPath}.tmp-${randomUUID()}`;
  await durableFile(temp, `${canonicalJson(sealed)}\n`);
  await rename(temp, journalPath); await fsyncDirectory(path.dirname(journalPath));
}

async function atomicReplace(destination, bytes, suffix = randomUUID()) {
  const temp = path.join(path.dirname(destination), `.${path.basename(destination)}.replace-${suffix}`);
  await durableFile(temp, bytes);
  try { await rename(temp, destination); await fsyncDirectory(path.dirname(destination)); }
  catch (error) { await rm(temp, { force: true }); throw new Error(`atomic replacement failed before changing ${destination}: ${error.code ?? error.message}`, { cause: error }); }
}

async function verifiedBackup(destination, backup, expectedHash) {
  try { await link(destination, backup); }
  catch (error) {
    if (!new Set(["EPERM", "ENOSYS", "EOPNOTSUPP"]).has(error.code)) throw error;
    await copyFile(destination, backup, constants.COPYFILE_EXCL);
  }
  if (sha256(await readFile(backup)) !== expectedHash) throw new Error("transaction backup verification failed");
}

async function recover(journalPath, { catalogPath, generatedPath, publicRoot }) {
  if (!await exists(journalPath)) return;
  await assertNoReparse(journalPath, "transaction journal");
  const journal = parseJournal(await readFile(journalPath, "utf8"));
  const allowedReplace = new Set([path.resolve(catalogPath), path.resolve(generatedPath)]); const mediaRoot = path.join(path.resolve(publicRoot), "products");
  for (const action of journal.actions) {
    if (action.type === "replace") {
      if (!allowedReplace.has(path.resolve(action.destination)) || action.backup !== `${path.resolve(action.destination)}.import-backup-${journal.transactionId}`)
        throw new Error("transaction journal destination or backup is outside transaction scope");
    } else {
      if (!inside(mediaRoot, path.resolve(action.destination)) || path.resolve(action.destination) === mediaRoot)
        throw new Error("transaction journal media destination is outside transaction scope");
    }
  }
  if (journal.phase === "committed") {
    for (const action of journal.actions) if (action.type === "replace") await rm(action.backup, { force: true });
  } else {
    for (const action of [...journal.actions].reverse()) {
      if (action.type === "replace" && await exists(action.backup)) {
        const backup = await readFile(action.backup);
        if (sha256(backup) !== action.previousHash) throw new Error("transaction recovery backup is corrupt");
        await atomicReplace(action.destination, backup, `rollback-${journal.transactionId}`);
        await rm(action.backup, { force: true });
      } else if (action.type === "media" && !action.existed && await exists(action.destination)) {
        const bytes = await readFile(action.destination);
        if (sha256(bytes) !== action.hash) throw new Error("transaction recovery found conflicting media");
        await unlink(action.destination);
        if (!action.parentExisted) {
          try { await rmdir(path.dirname(action.destination)); } catch (error) { if (error.code !== "ENOTEMPTY") throw error; }
        }
      }
    }
  }
  await rm(journalPath, { force: true }); await fsyncDirectory(path.dirname(journalPath));
}

function makeProduct(record, media) {
  const source = structuredClone(record.candidate.product); const identity = sha256(`${record.source}\0${record.id}`);
  if (!HANDLE.test(source.handle ?? "") || RESERVED.test(source.handle)) throw new TypeError("product handle is unsafe or reserved");
  const product = { ...source };
  product.images = (source.images ?? []).map((image, index) => {
    const parts = safeRelative(image.candidatePath, "candidate media path"); const extension = path.extname(parts.at(-1)).toLowerCase();
    const filename = `${String(index + 1).padStart(2, "0")}-${sha256(media[index]).slice(0, 12)}${extension}`;
    safeSegment(filename, "generated image filename");
    const clean = { ...structuredClone(image) }; delete clean.candidatePath;
    return { ...clean, id: `sp-local-${identity.slice(0, 12)}-img-${String(index + 1).padStart(2, "0")}`,
      src: `/products/${source.handle}/${filename}`, localPath: `public/products/${source.handle}/${filename}`, sha256: sha256(media[index]), shopifyImageId: null };
  });
  product.variants = (source.variants ?? []).map((variant, index) => ({ ...structuredClone(variant),
    id: `sp-local-${identity.slice(0, 12)}-v-${String(index + 1).padStart(2, "0")}`,
    sku: `SP-LW-${identity.slice(0, 10).toUpperCase()}-${String(index + 1).padStart(2, "0")}`,
    imageId: product.images[0]?.id, shopifyVariantId: null }));
  product.id = `sp-local-${identity.slice(0, 12)}`; product.shopifyProductId = null;
  return product;
}

function assertUnique(catalog) {
  for (const [label, values] of [["product ID", catalog.map((p) => p.id)], ["product handle", catalog.map((p) => p.handle)],
    ["variant ID", catalog.flatMap((p) => p.variants?.map((v) => v.id) ?? [])], ["variant SKU", catalog.flatMap((p) => p.variants?.map((v) => v.sku) ?? [])],
    ["image ID", catalog.flatMap((p) => p.images?.map((i) => i.id) ?? [])]]) {
    const seen = new Set(); for (const value of values) { if (seen.has(value)) throw new Error(`duplicate ${label} collision: ${value}`); seen.add(value); }
  }
}

function validationBytes(result) {
  if (!result || result.catalog?.ok !== true || result.media?.ok !== true || result.generated?.ok !== true ||
      !(typeof result.generated.bytes === "string" || Buffer.isBuffer(result.generated.bytes)))
    throw new Error("validation must verify catalog, media, and generated artifacts");
  return Buffer.from(result.generated.bytes);
}

export async function importApprovedCandidates({ approvalPath, candidateRoot, catalogPath, publicRoot, generatedPath, runValidation, dryRun = false,
  fault = async () => {}, replaceFile = atomicReplace }) {
  if (typeof runValidation !== "function" || typeof generatedPath !== "string") throw new TypeError("generatedPath and runValidation are required");
  for (const [value, label] of [[catalogPath, "catalog"], [generatedPath, "generated storefront"], [publicRoot, "public root"], [candidateRoot, "candidate root"]])
    await assertNoReparse(value, label);
  await assertNoReparse(approvalPath, "approval artifact");
  const recoveryScope = { catalogPath, generatedPath, publicRoot };
  const journalPath = `${path.resolve(catalogPath)}.import-journal.json`; await recover(journalPath, recoveryScope);
  let bundle; try { bundle = JSON.parse(await readFile(approvalPath, "utf8")); } catch (error) { throw new Error(`approval is required: ${error.message}`); }
  if (!bundle || Object.keys(bundle).sort().join(",") !== "approval,manifest") throw new TypeError("approval artifact shape is invalid");
  const approved = validateApproval(bundle.manifest, bundle.approval); const mediaByRevision = new Map();
  for (const record of approved) {
    safeSegment(record.source, "candidate source"); safeSegment(record.id, "candidate ID");
    const revisionPath = path.join(path.resolve(candidateRoot), record.source, record.id, "revisions", `${record.revision}.json`);
    const revisionBytes = await readVerified(revisionPath, candidateRoot, "candidate revision");
    if (sha256(revisionBytes) !== record.revision || canonicalJson(JSON.parse(revisionBytes)) !== canonicalJson(record.candidate)) throw new Error("candidate revision is tampered");
    const media = [];
    for (const image of record.candidate.product?.images ?? []) {
      const parts = safeRelative(image.candidatePath, "candidate media path");
      const bytes = await readVerified(path.join(path.dirname(revisionPath), ...parts), path.dirname(revisionPath), "candidate media");
      if (!HASH.test(image.sha256 ?? "") || sha256(bytes) !== image.sha256) throw new Error("candidate media is tampered"); media.push(bytes);
    }
    mediaByRevision.set(record.revision, media);
  }
  const oldCatalogBytes = await readFile(catalogPath); const oldGeneratedBytes = await readFile(generatedPath); const current = JSON.parse(oldCatalogBytes);
  const imported = approved.map((record) => makeProduct(record, mediaByRevision.get(record.revision))); const prospective = structuredClone(current);
  let added = 0; let updated = 0; let unchanged = 0;
  for (const product of imported) {
    const matches = prospective.map((value, index) => ({ value, index })).filter(({ value }) => value.supplierProductId === product.supplierProductId && value.sourceProductUrl === product.sourceProductUrl);
    const collision = prospective.some((value) => (value.id === product.id || value.handle === product.handle) && !matches.some(({ value: match }) => match === value));
    if (matches.length > 1 || collision || (matches[0] && matches[0].value.id !== product.id)) throw new Error(`product identity collision: ${product.handle}`);
    if (!matches.length) { prospective.push(product); added++; }
    else if (canonicalJson(matches[0].value) === canonicalJson(product)) unchanged++;
    else { prospective[matches[0].index] = product; updated++; }
  }
  assertUnique(prospective);
  const summary = { added, updated, unchanged, products: imported.map(({ id, handle }) => ({ id, handle })).sort((a, b) => a.id.localeCompare(b.id)) };
  for (const product of imported) for (const image of product.images) {
    const parts = safeRelative(image.localPath, "generated media path");
    await resolvedInside(publicRoot, path.join(path.resolve(publicRoot), ...parts.slice(1)), "production media", true);
  }
  const stageRoot = path.join(path.dirname(path.resolve(catalogPath)), `.import-stage-${randomUUID()}`);
  const stagedCatalog = path.join(stageRoot, "products.json"); const stagedPublic = path.join(stageRoot, "public"); const stagedGenerated = path.join(stageRoot, "catalog.generated.ts");
  await mkdir(path.join(stagedPublic, "products"), { recursive: true }); await writeFile(stagedCatalog, `${JSON.stringify(prospective, null, 2)}\n`);
  try {
    for (const product of prospective) for (const image of product.images ?? []) {
      const parts = safeRelative(image.localPath, "catalog image path"); if (parts[0] !== "public" || parts[1] !== "products") throw new Error("catalog image path is outside public products");
      const destination = path.join(stagedPublic, ...parts.slice(1)); await mkdir(path.dirname(destination), { recursive: true });
      const importedIndex = imported.findIndex(({ id }) => id === product.id); const imageIndex = product.images.indexOf(image);
      if (importedIndex >= 0) await writeFile(destination, mediaByRevision.get(approved[importedIndex].revision)[imageIndex]);
      else await writeFile(destination, await readVerified(path.join(publicRoot, ...parts.slice(1)), publicRoot, "existing catalog media"));
    }
    const result = await runValidation({ catalog: prospective, catalogPath: stagedCatalog, publicRoot: stagedPublic, generatedPath: stagedGenerated });
    const generatedBytes = validationBytes(result); const actualGenerated = await readFile(stagedGenerated);
    if (!actualGenerated.equals(generatedBytes)) throw new Error("generated storefront bytes do not match validated output");
    if (dryRun) return summary;
    const mediaActions = [];
    for (let p = 0; p < imported.length; p++) for (let i = 0; i < imported[p].images.length; i++) {
      const parts = safeRelative(imported[p].images[i].localPath, "generated media path"); const destination = path.join(path.resolve(publicRoot), ...parts.slice(1));
      await resolvedInside(publicRoot, destination, "production media", true);
      const existed = await exists(destination); if (existed && sha256(await readVerified(destination, publicRoot, "production media")) !== imported[p].images[i].sha256) throw new Error("conflicting approval replay media");
      mediaActions.push({ type: "media", destination, hash: imported[p].images[i].sha256, existed, parentExisted: await exists(path.dirname(destination)), status: "planned", bytes: mediaByRevision.get(approved[p].revision)[i] });
    }
    if (canonicalJson(current) === canonicalJson(prospective) && oldGeneratedBytes.equals(generatedBytes) && mediaActions.every(({ existed }) => existed)) return summary;
    const transactionId = randomUUID(); const replaceInputs = [[generatedPath, oldGeneratedBytes, generatedBytes], [catalogPath, oldCatalogBytes, await readFile(stagedCatalog)]];
    const replaceActions = replaceInputs.map(([destination, previous, bytes]) => ({ type: "replace", destination: path.resolve(destination), hash: sha256(bytes),
      previousHash: sha256(previous), backup: `${path.resolve(destination)}.import-backup-${transactionId}`, status: "planned", bytes }));
    const journalActions = [...mediaActions, ...replaceActions].map((input) => {
      const action = { ...input }; delete action.bytes; return action;
    });
    const journal = { version: 2, transactionId, phase: "planned", actions: journalActions }; await writeJournal(journalPath, journal); journal.phase = "applying"; await writeJournal(journalPath, journal);
    try {
      for (let index = 0; index < mediaActions.length; index++) {
        const action = mediaActions[index]; await fault(`before-media-${index}`);
        if (!action.existed) {
          await mkdir(path.dirname(action.destination), { recursive: true }); await assertNoReparse(path.dirname(action.destination), "production media directory");
          const temp = `${action.destination}.tmp-${transactionId}`; await durableFile(temp, action.bytes);
          try { await link(temp, action.destination); } catch (error) {
            if (error.code !== "EEXIST" || sha256(await readVerified(action.destination, publicRoot, "production media")) !== action.hash) throw error;
          } finally { await rm(temp, { force: true }); }
        }
        journal.actions[index].status = "applied"; await writeJournal(journalPath, journal); await fault(`after-media-${index}`);
      }
      for (let offset = 0; offset < replaceActions.length; offset++) {
        const index = mediaActions.length + offset; const action = replaceActions[offset]; await fault(`before-replace-${offset}`);
        await verifiedBackup(action.destination, action.backup, action.previousHash); journal.actions[index].status = "backup-ready"; await writeJournal(journalPath, journal);
        await replaceFile(action.destination, action.bytes, transactionId); journal.actions[index].status = "applied"; await writeJournal(journalPath, journal); await fault(`after-replace-${offset}`);
      }
      journal.phase = "committed"; await writeJournal(journalPath, journal);
      try { await fault("after-commit"); } catch { /* committed cleanup is completed synchronously below */ }
      await recover(journalPath, recoveryScope);
      return summary;
    } catch (error) { await recover(journalPath, recoveryScope); throw error; }
  } finally { await rm(stageRoot, { recursive: true, force: true }); }
}
