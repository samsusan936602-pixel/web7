import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, copyFile, link, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { canonicalJson } from "./candidate-store.mjs";
import { assertSourceBackedCandidate, validateApproval } from "./review.mjs";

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

function sealJournal(payload) { return { ...payload, checksum: sha256(canonicalJson(payload)) }; }
function directoryMarkerBytes(transactionId, action) {
  return Buffer.from(canonicalJson({ schemaVersion: 1, transactionId, action: "media-directory",
    destinationHash: sha256(path.resolve(action.destination)), manifestHash: action.hash }));
}
function parseJournal(bytes) {
  let journal; try { journal = JSON.parse(bytes); } catch { throw new Error("transaction journal is malformed or partial"); }
  const keys = Object.keys(journal).sort().join(",");
  if (keys !== "actions,checksum,phase,transactionId,version" || journal.version !== 2 || !["planned", "applying", "committed"].includes(journal.phase) ||
      typeof journal.transactionId !== "string" || !Array.isArray(journal.actions)) throw new Error("transaction journal has an invalid closed shape or version");
  const { checksum, ...payload } = journal;
  if (!HASH.test(checksum ?? "") || sha256(canonicalJson(payload)) !== checksum) throw new Error("transaction journal checksum mismatch");
  for (const action of journal.actions) {
    const expected = action.type === "media" ? "createdByTransaction,destination,existed,files,hash,marker,mode,staging,status,temp,type" : "backup,destination,hash,previousHash,status,temp,type";
    if (!action || Object.keys(action).sort().join(",") !== expected || !["planned", "backup-ready", "applied"].includes(action.status) ||
        !["media", "replace"].includes(action.type) || !HASH.test(action.hash ?? "")) throw new Error("transaction journal action is malformed");
    if (action.type === "media" && (typeof action.createdByTransaction !== "boolean" || typeof action.existed !== "boolean" ||
        typeof action.destination !== "string" || typeof action.marker !== "string" || typeof action.temp !== "string" || !Array.isArray(action.files)))
      throw new Error("transaction journal media action types are malformed");
  }
  return journal;
}

async function writeJournal(journalPath, journal, fault = async () => {}) {
  const sealed = sealJournal(journal); const temp = `${journalPath}.tmp-${randomUUID()}`;
  try {
    await fault("before-journal-temp-write"); const handle = await open(temp, "wx");
    try { await handle.writeFile(`${canonicalJson(sealed)}\n`); await fault("after-journal-temp-write"); await handle.sync(); await fault("after-journal-temp-fsync"); }
    finally { await handle.close(); }
    await fault("before-journal-temp-rename"); await rename(temp, journalPath); await fault("after-journal-temp-rename");
    await fsyncDirectory(path.dirname(journalPath));
  } catch (error) { await rm(temp, { force: true }); throw error; }
}

async function atomicReplace(destination, bytes, tempOrSuffix = randomUUID(), fault = async () => {}, label = "replace") {
  const temp = path.isAbsolute(tempOrSuffix) ? tempOrSuffix : path.join(path.dirname(destination), `.${path.basename(destination)}.replace-${tempOrSuffix}`);
  try {
    await fault(`before-${label}-temp-write`); const handle = await open(temp, "wx");
    try { await handle.writeFile(bytes); await fault(`after-${label}-temp-write`); await handle.sync(); await fault(`after-${label}-temp-fsync`); }
    finally { await handle.close(); }
    await fault(`before-${label}-rename`); await rename(temp, destination); await fault(`after-${label}-rename`); await fsyncDirectory(path.dirname(destination));
  }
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

function validateJournalScope(journal, { catalogPath, generatedPath, publicRoot }) {
  const allowedReplace = new Set([path.resolve(catalogPath), path.resolve(generatedPath)]); const mediaRoot = path.join(path.resolve(publicRoot), "products");
  for (const action of journal.actions) {
    if (action.type === "replace") {
      if (!allowedReplace.has(path.resolve(action.destination)) || action.backup !== `${path.resolve(action.destination)}.import-backup-${journal.transactionId}`)
        throw new Error("transaction journal destination or backup is outside transaction scope");
    } else {
      const destination = path.resolve(action.destination);
      if (!inside(mediaRoot, destination) || destination === mediaRoot || !["file", "directory"].includes(action.mode) || !Array.isArray(action.files))
        throw new Error("transaction journal media destination is outside transaction scope");
      const token = sha256(destination).slice(0, 16);
      const expectedMarker = action.mode === "file" ? path.join(mediaRoot, `.import-marker-${journal.transactionId}-${token}`) : path.join(destination, `.import-owner-${journal.transactionId}`);
      const expectedStaging = action.mode === "directory" ? path.join(mediaRoot, `.import-directory-${journal.transactionId}-${token}`) : null;
      const expectedTemp = action.mode === "file" ? `${expectedMarker}.tmp` : path.join(expectedStaging, `.manifest-${journal.transactionId}.json`);
      if (action.marker !== expectedMarker || action.staging !== expectedStaging || action.temp !== expectedTemp)
        throw new Error("transaction journal media marker, staging, or temp name is forged");
    }
    if (action.type === "replace" && action.temp !== path.join(path.dirname(action.destination), `.${path.basename(action.destination)}.replace-${journal.transactionId}`))
      throw new Error("transaction journal temp is outside transaction scope");
  }
}

async function cleanupJournalTemps(journalPath, scope) {
  const directory = path.dirname(journalPath); const prefix = `${path.basename(journalPath)}.tmp-`;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.name.startsWith(prefix) || !/^[-.A-Za-z0-9]+$/.test(entry.name)) continue;
    const candidate = path.join(directory, entry.name); const info = await lstat(candidate);
    if (!entry.isFile() || info.isSymbolicLink()) continue;
    try { const journal = parseJournal(await readFile(candidate, "utf8")); validateJournalScope(journal, scope); }
    catch { continue; }
    await unlink(candidate);
  }
}

async function recover(journalPath, scope) {
  if (!await exists(journalPath)) return;
  await assertNoReparse(journalPath, "transaction journal");
  const journal = parseJournal(await readFile(journalPath, "utf8"));
  validateJournalScope(journal, scope); const { publicRoot } = scope;
  for (const action of journal.actions) if (!(action.type === "media" && action.mode === "directory") && await exists(action.temp)) {
    await assertNoReparse(action.temp, "transaction temp"); const info = await lstat(action.temp);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error("transaction temp is not a regular owned file");
    await unlink(action.temp);
  }
  if (journal.phase === "committed") {
    for (const action of journal.actions) {
      if (action.type === "replace") await rm(action.backup, { force: true });
      else if (action.mode === "file") {
        if (await exists(action.marker)) {
          await resolvedInside(publicRoot, action.marker, "committed media marker"); const markerInfo = await lstat(action.marker);
          if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || sha256(await readVerified(action.marker, publicRoot, "committed media marker")) !== action.hash)
            throw new Error("committed media marker is invalid");
          if (action.createdByTransaction) {
            await resolvedInside(publicRoot, action.destination, "committed media destination"); const destinationInfo = await lstat(action.destination);
            if (!destinationInfo.isFile() || destinationInfo.isSymbolicLink() || markerInfo.dev !== destinationInfo.dev || markerInfo.ino !== destinationInfo.ino)
              throw new Error("committed media marker ownership does not match destination");
          }
          await assertNoReparse(action.marker, "committed media marker"); await unlink(action.marker);
        }
      }
      else {
        const manifest = path.join(action.destination, path.basename(action.temp));
        if (await exists(action.marker)) {
          await resolvedInside(publicRoot, action.destination, "committed media directory"); await resolvedInside(publicRoot, action.marker, "committed ownership marker");
          const markerInfo = await lstat(action.marker); if (!markerInfo.isFile() || markerInfo.isSymbolicLink()) throw new Error("committed ownership marker is invalid");
          const markerBytes = await readVerified(action.marker, publicRoot, "committed ownership marker");
          if (!markerBytes.equals(directoryMarkerBytes(journal.transactionId, action))) throw new Error("committed ownership marker proof mismatch");
          await unlink(action.marker);
        }
        if (await exists(manifest)) {
          await resolvedInside(publicRoot, manifest, "committed ownership manifest");
          if (sha256(await readVerified(manifest, publicRoot, "committed ownership manifest")) !== action.hash) throw new Error("committed ownership manifest mismatch");
          await unlink(manifest);
        }
      }
    }
  } else {
    for (const action of [...journal.actions].reverse()) {
      if (action.type === "replace" && await exists(action.backup)) {
        const backup = await readFile(action.backup);
        if (sha256(backup) !== action.previousHash) throw new Error("transaction recovery backup is corrupt");
        await atomicReplace(action.destination, backup, path.join(path.dirname(action.destination), `.${path.basename(action.destination)}.rollback-${journal.transactionId}`));
        await rm(action.backup, { force: true });
      } else if (action.type === "media" && action.mode === "file") {
        if (await exists(action.marker)) {
          await resolvedInside(publicRoot, action.marker, "transaction media marker"); const markerInfo = await lstat(action.marker);
          if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || sha256(await readVerified(action.marker, publicRoot, "transaction media marker")) !== action.hash)
            throw new Error("transaction media marker is invalid");
          if (await exists(action.destination)) {
            await resolvedInside(publicRoot, action.destination, "transaction recovery media"); const destinationInfo = await lstat(action.destination);
            if (destinationInfo.dev === markerInfo.dev && destinationInfo.ino === markerInfo.ino) await unlink(action.destination);
          }
          await unlink(action.marker);
        }
      } else if (action.type === "media" && action.mode === "directory") {
        const owned = async (directory) => {
          const marker = path.join(directory, path.basename(action.marker)); const manifest = path.join(directory, path.basename(action.temp));
          if (!await exists(marker) || !await exists(manifest)) return false;
          await resolvedInside(publicRoot, marker, "transaction directory marker");
          const markerBytes = await readVerified(marker, publicRoot, "transaction directory marker");
          return markerBytes.equals(directoryMarkerBytes(journal.transactionId, action)) && sha256(await readVerified(manifest, publicRoot, "transaction directory manifest")) === action.hash;
        };
        if (await exists(action.destination) && await owned(action.destination)) await rm(action.destination, { recursive: true });
        if (await exists(action.staging)) {
          await resolvedInside(publicRoot, action.staging, "transaction staging directory");
          const allowed = new Map(action.files.map((file) => [file.name, file.hash]));
          allowed.set(path.basename(action.marker), null); allowed.set(path.basename(action.temp), action.hash);
          for (const entry of await readdir(action.staging, { withFileTypes: true })) {
            if (!allowed.has(entry.name) || !entry.isFile() || entry.isSymbolicLink()) throw new Error("transaction staging directory contains unowned entries");
            const expected = allowed.get(entry.name);
            if (expected && sha256(await readVerified(path.join(action.staging, entry.name), publicRoot, "transaction staging file")) !== expected)
              throw new Error("transaction staging file hash mismatch");
          }
          await rm(action.staging, { recursive: true });
        }
      }
    }
  }
  await rm(journalPath, { force: true }); await fsyncDirectory(path.dirname(journalPath));
}

async function copyTreeSafe(source, destination, sourceRoot = source) {
  await resolvedInside(sourceRoot, source, "prospective public source");
  await mkdir(destination, { recursive: true });
  for (const entry of await readdir(source, { withFileTypes: true })) {
    safeSegment(entry.name, "prospective public path"); const from = path.join(source, entry.name); const to = path.join(destination, entry.name);
    const info = await lstat(from);
    if (info.isSymbolicLink()) throw new Error("prospective public source contains a symbolic link, junction, or reparse point");
    if (info.isDirectory()) await copyTreeSafe(from, to, sourceRoot);
    else if (info.isFile()) await writeFile(to, await readVerified(from, sourceRoot, "prospective public file"), { flag: "wx" });
    else throw new Error("prospective public source contains a non-regular entry");
  }
}

async function ownedDirectory(directory, root, identity, label) {
  await resolvedInside(root, directory, label); const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || (identity && (info.dev !== identity.dev || info.ino !== identity.ino)))
    throw new Error(`${label} is not the same regular owned directory`);
  return { dev: info.dev, ino: info.ino };
}

async function syncedOwnedWrite(directory, root, identity, file, bytes, fault, label) {
  await ownedDirectory(directory, root, identity, `${label} before write`); const handle = await open(file, "wx");
  try { await handle.writeFile(bytes); await fault(`after-${label}-write`); await handle.sync(); await fault(`after-${label}-sync`); }
  finally { await handle.close(); }
  await fault(`after-${label}-close`); await ownedDirectory(directory, root, identity, `${label} after close`);
}

function makeProduct(record, media) {
  const source = structuredClone(record.candidate.product); const identity = sha256(`${record.source}\0${record.id}`);
  if (!HANDLE.test(source.handle ?? "") || RESERVED.test(source.handle)) throw new TypeError("product handle is unsafe or reserved");
  const product = { ...source };
  product.images = (source.images ?? []).map((image, index) => {
    const parts = safeRelative(image.candidatePath, "candidate media path"); const extension = path.extname(parts.at(-1)).toLowerCase();
    const filename = `${String(index + 1).padStart(2, "0")}-${sha256(media[index]).slice(0, 12)}${extension}`;
    safeSegment(filename, "generated image filename");
    const clean = { ...structuredClone(image) };
    for (const field of ["bytes", "candidatePath", "warnings"]) delete clean[field];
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
  sourcePolicy, trustedHumanReviewers, fault = async () => {}, replaceFile = atomicReplace }) {
  if (typeof runValidation !== "function" || typeof generatedPath !== "string") throw new TypeError("generatedPath and runValidation are required");
  for (const [value, label] of [[catalogPath, "catalog"], [generatedPath, "generated storefront"], [publicRoot, "public root"], [candidateRoot, "candidate root"]])
    await assertNoReparse(value, label);
  await assertNoReparse(approvalPath, "approval artifact");
  const recoveryScope = { catalogPath, generatedPath, publicRoot };
  const journalPath = `${path.resolve(catalogPath)}.import-journal.json`;
  let bundle; try { bundle = JSON.parse(await readFile(approvalPath, "utf8")); } catch (error) { throw new Error(`approval is required: ${error.message}`); }
  if (!bundle || Object.keys(bundle).sort().join(",") !== "approval,manifest") throw new TypeError("approval artifact shape is invalid");
  const reviewOptions = { trustedHumanReviewers };
  const approved = validateApproval(bundle.manifest, bundle.approval, sourcePolicy, reviewOptions); const mediaByRevision = new Map();
  for (const record of approved) {
    assertSourceBackedCandidate(record.candidate, sourcePolicy.sources.find(({ id }) => id === record.source), reviewOptions);
    safeSegment(record.source, "candidate source"); safeSegment(record.id, "candidate ID");
    const revisionPath = path.join(path.resolve(candidateRoot), record.source, record.id, "revisions", `${record.revision}.json`);
    const revisionBytes = await readVerified(revisionPath, candidateRoot, "candidate revision");
    if (sha256(revisionBytes) !== record.revision || canonicalJson(JSON.parse(revisionBytes)) !== canonicalJson(record.candidate)) throw new Error("candidate revision is tampered");
    const media = [];
    for (const image of record.candidate.product?.images ?? []) {
      const parts = safeRelative(image.candidatePath, "candidate media path");
      const bytes = await readVerified(path.join(path.dirname(revisionPath), ...parts), path.dirname(revisionPath), "candidate media");
      if (!HASH.test(image.sha256 ?? "") || sha256(bytes) !== image.sha256) throw new Error("candidate media is tampered");
      if (Object.hasOwn(image, "bytes") && image.bytes !== bytes.length) throw new Error("candidate media byte count does not match transport audit");
      media.push(bytes);
    }
    mediaByRevision.set(record.revision, media);
  }
  await recover(journalPath, recoveryScope); await cleanupJournalTemps(journalPath, recoveryScope);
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
  await copyTreeSafe(publicRoot, stagedPublic); await mkdir(path.join(stagedPublic, "products"), { recursive: true });
  await writeFile(stagedCatalog, `${JSON.stringify(prospective, null, 2)}\n`);
  try {
    for (const product of prospective) for (const image of product.images ?? []) {
      const parts = safeRelative(image.localPath, "catalog image path"); if (parts[0] !== "public" || parts[1] !== "products") throw new Error("catalog image path is outside public products");
      const destination = path.join(stagedPublic, ...parts.slice(1)); await mkdir(path.dirname(destination), { recursive: true });
      const importedIndex = imported.findIndex(({ id }) => id === product.id); const imageIndex = product.images.indexOf(image);
      if (importedIndex >= 0) await writeFile(destination, mediaByRevision.get(approved[importedIndex].revision)[imageIndex]);
      else await writeFile(destination, await readVerified(path.join(publicRoot, ...parts.slice(1)), publicRoot, "existing catalog media"));
    }
    const result = await runValidation({ catalog: prospective, catalogPath: stagedCatalog, publicRoot: stagedPublic,
      generatedPath: stagedGenerated, trustedHumanReviewers });
    const generatedBytes = validationBytes(result); const actualGenerated = await readFile(stagedGenerated);
    if (!actualGenerated.equals(generatedBytes)) throw new Error("generated storefront bytes do not match validated output");
    if (dryRun) return summary;
    const transactionId = randomUUID();
    const mediaActions = []; const productsRoot = path.join(path.resolve(publicRoot), "products");
    for (let p = 0; p < imported.length; p++) {
      const directory = path.join(productsRoot, imported[p].handle); const directoryExists = await exists(directory);
      const files = imported[p].images.map((image, i) => ({ name: path.basename(image.localPath), hash: image.sha256, bytes: mediaByRevision.get(approved[p].revision)[i] }));
      if (!directoryExists) {
        const token = sha256(directory).slice(0, 16); const staging = path.join(productsRoot, `.import-directory-${transactionId}-${token}`);
        const manifestBytes = Buffer.from(canonicalJson(files.map(({ name, hash }) => ({ name, hash }))));
        mediaActions.push({ type: "media", mode: "directory", destination: directory, existed: false, files: files.map(({ name, hash }) => ({ name, hash })),
          hash: sha256(manifestBytes), marker: path.join(directory, `.import-owner-${transactionId}`), staging, createdByTransaction: false,
          temp: path.join(staging, `.manifest-${transactionId}.json`), status: "planned", bytes: files, manifestBytes });
      } else for (const file of files) {
        const destination = path.join(directory, file.name); const existed = await exists(destination);
        if (existed && sha256(await readVerified(destination, publicRoot, "production media")) !== file.hash) throw new Error("conflicting approval replay media");
        const token = sha256(destination).slice(0, 16); const marker = path.join(productsRoot, `.import-marker-${transactionId}-${token}`);
        mediaActions.push({ type: "media", mode: "file", destination, existed, files: [{ name: file.name, hash: file.hash }], hash: file.hash,
          marker, staging: null, temp: `${marker}.tmp`, status: "planned", createdByTransaction: false, bytes: file.bytes });
      }
    }
    if (canonicalJson(current) === canonicalJson(prospective) && oldGeneratedBytes.equals(generatedBytes) && mediaActions.every(({ existed }) => existed)) return summary;
    const replaceInputs = [[generatedPath, oldGeneratedBytes, generatedBytes], [catalogPath, oldCatalogBytes, await readFile(stagedCatalog)]];
    const replaceActions = replaceInputs.map(([destination, previous, bytes]) => ({ type: "replace", destination: path.resolve(destination), hash: sha256(bytes),
      previousHash: sha256(previous), backup: `${path.resolve(destination)}.import-backup-${transactionId}`,
      temp: path.join(path.dirname(path.resolve(destination)), `.${path.basename(destination)}.replace-${transactionId}`), status: "planned", bytes }));
    const journalActions = [...mediaActions, ...replaceActions].map((input) => {
      const action = { ...input }; delete action.bytes; delete action.manifestBytes; return action;
    });
    const journal = { version: 2, transactionId, phase: "planned", actions: journalActions };
    try { await writeJournal(journalPath, journal, fault); }
    catch (error) { if (await exists(journalPath)) await recover(journalPath, recoveryScope); throw error; }
    journal.phase = "applying"; await writeJournal(journalPath, journal);
    try {
      for (let index = 0; index < mediaActions.length; index++) {
        const action = mediaActions[index]; await fault(`before-media-${index}`);
        if (!action.existed && action.mode === "directory") {
          await fault(`before-media-mkdir-${index}`); await mkdir(action.staging); const identity = await ownedDirectory(action.staging, publicRoot, null, "new media staging");
          await fault(`after-media-mkdir-unverified-${index}`); await ownedDirectory(action.staging, publicRoot, identity, "new media staging after mkdir hook");
          await fault(`before-media-temp-write-${index}`);
          await syncedOwnedWrite(action.staging, publicRoot, identity, path.join(action.staging, path.basename(action.marker)), directoryMarkerBytes(transactionId, action), fault, `media-marker-${index}`);
          await syncedOwnedWrite(action.staging, publicRoot, identity, action.temp, action.manifestBytes, fault, `media-manifest-${index}`);
          for (let fileIndex = 0; fileIndex < action.bytes.length; fileIndex++) {
            const file = action.bytes[fileIndex]; await syncedOwnedWrite(action.staging, publicRoot, identity, path.join(action.staging, file.name), file.bytes, fault, `media-file-${index}-${fileIndex}`);
          }
          await fault(`after-media-temp-write-${index}`); await ownedDirectory(action.staging, publicRoot, identity, "new media staging before fsync");
          await fsyncDirectory(action.staging); await fault(`after-media-temp-fsync-${index}`);
          await fault(`after-media-mkdir-${index}`); await fault(`before-media-link-${index}`);
          await ownedDirectory(action.staging, publicRoot, identity, "new media staging before rename");
          await rename(action.staging, action.destination); action.createdByTransaction = true; journal.actions[index].createdByTransaction = true;
          await writeJournal(journalPath, journal); await fault(`after-media-link-${index}`);
        } else if (!action.existed) {
          await fault(`before-media-temp-write-${index}`); const handle = await open(action.temp, "wx");
          try { await handle.writeFile(action.bytes); await fault(`after-media-temp-write-${index}`); await handle.sync(); await fault(`after-media-temp-fsync-${index}`); }
          finally { await handle.close(); }
          await rename(action.temp, action.marker); await fault(`before-media-link-${index}`);
          try { await link(action.marker, action.destination); action.createdByTransaction = true; } catch (error) {
            if (error.code !== "EEXIST" || sha256(await readVerified(action.destination, publicRoot, "production media")) !== action.hash) throw error;
          }
          journal.actions[index].createdByTransaction = action.createdByTransaction; await writeJournal(journalPath, journal);
          await fault(`after-media-link-${index}`);
        }
        journal.actions[index].status = "applied"; await writeJournal(journalPath, journal); await fault(`after-media-${index}`);
      }
      for (let offset = 0; offset < replaceActions.length; offset++) {
        const index = mediaActions.length + offset; const action = replaceActions[offset]; await fault(`before-replace-${offset}`);
        await fault(`before-backup-${offset}`); await verifiedBackup(action.destination, action.backup, action.previousHash); await fault(`after-backup-${offset}`);
        journal.actions[index].status = "backup-ready"; await writeJournal(journalPath, journal);
        await replaceFile(action.destination, action.bytes, action.temp, fault, `replace-${offset}`);
        journal.actions[index].status = "applied"; await writeJournal(journalPath, journal); await fault(`after-replace-${offset}`);
      }
      journal.phase = "committed"; await writeJournal(journalPath, journal);
      try { await fault("after-commit"); } catch { /* committed cleanup is completed synchronously below */ }
      await recover(journalPath, recoveryScope);
      return summary;
    } catch (error) { await recover(journalPath, recoveryScope); throw error; }
  } finally { await rm(stageRoot, { recursive: true, force: true }); }
}
