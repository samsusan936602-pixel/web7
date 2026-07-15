import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, open, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";
import { TextDecoder } from "node:util";
import { canonicalJson } from "./candidate-store.mjs";
import { assertPlainData } from "./plain-data.mjs";

const SAFE_ID = /^(?!\.\.?$)[^<>:"/\\|?*\u0000-\u001f]{1,128}$/u;
const RESERVED_ID = /^(?:con|prn|aux|nul|clock\$|com[1-9]|lpt[1-9])(?:\.|$)/iu;
const CHECKPOINT_FIELDS = new Set(["discovery", "crawl", "requests"]);
const MAX_CHECKPOINT_BYTES = 4 * 1024 * 1024;
const MAX_CHECKPOINT_BYTES_BIGINT = BigInt(MAX_CHECKPOINT_BYTES);
const MAX_CHECKPOINT_NODES = 100_000;
const CHECKPOINT_READ_CHUNK_BYTES = 64 * 1024;

function assertCheckpointBytes(bytes) {
  if (Buffer.byteLength(bytes) > MAX_CHECKPOINT_BYTES) throw new Error("crawler checkpoint is too large");
}

async function readCheckpointBytes(handle) {
  const chunks = [];
  let total = 0;
  let position = 0;
  while (true) {
    const length = Math.min(CHECKPOINT_READ_CHUNK_BYTES, MAX_CHECKPOINT_BYTES + 1 - total);
    const chunk = Buffer.allocUnsafe(length);
    let offset = 0;
    while (offset < length) {
      const { bytesRead } = await handle.read(chunk, offset, length - offset, position);
      if (bytesRead === 0) {
        if (offset > 0) chunks.push(chunk.subarray(0, offset));
        return Buffer.concat(chunks, total);
      }
      offset += bytesRead;
      position += bytesRead;
      total += bytesRead;
      if (total > MAX_CHECKPOINT_BYTES) throw new Error("crawler checkpoint is too large");
    }
    chunks.push(chunk);
  }
}

function sameCheckpointStat(left, right) {
  return left.isFile() && right.isFile() &&
    left.dev === right.dev && left.ino === right.ino && left.size === right.size &&
    left.mode === right.mode && left.nlink === right.nlink &&
    left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs;
}

function assertCheckpointStat(stat) {
  if (stat.size > MAX_CHECKPOINT_BYTES_BIGINT) throw new Error("crawler checkpoint is too large");
}

function changedCheckpoint(label, file) {
  return new Error(`${label} changed or became a symbolic link/reparse entry: ${file}`);
}

async function assertCheckpointBytesMatch(handle, expected, label, file) {
  const chunk = Buffer.allocUnsafe(Math.min(CHECKPOINT_READ_CHUNK_BYTES, Math.max(1, expected.length)));
  let position = 0;
  while (position < expected.length) {
    const start = position;
    const length = Math.min(chunk.length, expected.length - start);
    let offset = 0;
    while (offset < length) {
      const { bytesRead } = await handle.read(chunk, offset, length - offset, position);
      if (bytesRead === 0) throw changedCheckpoint(label, file);
      offset += bytesRead;
      position += bytesRead;
    }
    if (!chunk.subarray(0, length).equals(expected.subarray(start, start + length))) {
      throw changedCheckpoint(label, file);
    }
  }
  const { bytesRead } = await handle.read(chunk, 0, 1, position);
  if (bytesRead !== 0) throw changedCheckpoint(label, file);
}

function assertSafeSource(sourceId) {
  if (typeof sourceId !== "string" || !SAFE_ID.test(sourceId) || /[. ]$/u.test(sourceId) || RESERVED_ID.test(sourceId)) {
    throw new TypeError("checkpoint source must be a safe path identifier");
  }
}

function validateSource(source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) throw new TypeError("checkpoint source is required");
  assertSafeSource(source.id);
  if (!Number.isSafeInteger(source.discoveryVersion) || source.discoveryVersion < 1) {
    throw new TypeError("checkpoint discovery version must be a positive safe integer");
  }
}

function assertContained(root, target, label = "checkpoint backup") {
  const relative = path.relative(root, target);
  if (relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))) return;
  throw new Error(`${label} escapes its root: ${target}`);
}

async function rejectLinks(target, label) {
  let current = path.resolve(target);
  while (true) {
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink()) throw new Error(`${label} contains a symbolic link, junction, or reparse point: ${current}`);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const parent = path.dirname(current);
    if (parent === current) return;
    current = parent;
  }
}

async function verifiedCheckpoint(file, { root = path.dirname(file), label = "checkpoint" } = {}) {
  await rejectLinks(path.dirname(file), `${label} path`);
  let before;
  try { before = await lstat(file, { bigint: true }); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
  if (!before.isFile() || before.isSymbolicLink()) {
    throw new Error(`${label} must be a regular non-symbolic file: ${file}`);
  }
  assertCheckpointStat(before);
  const resolvedRoot = await realpath(root);
  const resolvedFile = await realpath(file);
  assertContained(resolvedRoot, resolvedFile, label);
  const handle = await open(file, "r");
  try {
    const opened = await handle.stat({ bigint: true });
    const after = await lstat(file, { bigint: true });
    assertCheckpointStat(opened);
    assertCheckpointStat(after);
    if (after.isSymbolicLink() || !sameCheckpointStat(before, opened) || !sameCheckpointStat(before, after)) {
      throw changedCheckpoint(label, file);
    }
    assertContained(resolvedRoot, await realpath(file), label);
    const bytes = await readCheckpointBytes(handle);
    const openedAfterRead = await handle.stat({ bigint: true });
    const pathAfterRead = await lstat(file, { bigint: true });
    assertCheckpointStat(openedAfterRead);
    assertCheckpointStat(pathAfterRead);
    if (pathAfterRead.isSymbolicLink() || !sameCheckpointStat(before, openedAfterRead) ||
        !sameCheckpointStat(before, pathAfterRead) || openedAfterRead.size !== BigInt(bytes.length)) {
      throw changedCheckpoint(label, file);
    }
    assertContained(resolvedRoot, await realpath(file), label);
    await assertCheckpointBytesMatch(handle, bytes, label, file);
    const openedAfterComparison = await handle.stat({ bigint: true });
    const pathAfterComparison = await lstat(file, { bigint: true });
    assertCheckpointStat(openedAfterComparison);
    assertCheckpointStat(pathAfterComparison);
    if (pathAfterComparison.isSymbolicLink() || !sameCheckpointStat(before, openedAfterComparison) ||
        !sameCheckpointStat(before, pathAfterComparison) || openedAfterComparison.size !== BigInt(bytes.length)) {
      throw changedCheckpoint(label, file);
    }
    assertContained(resolvedRoot, await realpath(file), label);
    return { bytes, stat: pathAfterComparison };
  } finally { await handle.close(); }
}

async function assertUnchanged(file, expected, phase) {
  const current = await verifiedCheckpoint(file);
  if (!expected) {
    if (current) throw new Error(`checkpoint appeared before atomic ${phase}: ${file}`);
    return;
  }
  if (!current || current.stat.dev !== expected.stat.dev || current.stat.ino !== expected.stat.ino ||
      !current.bytes.equals(expected.bytes)) {
    throw new Error(`checkpoint changed before atomic ${phase}: ${file}`);
  }
}

async function atomicWrite(file, bytes, expected = null) {
  assertCheckpointBytes(bytes);
  const parent = path.dirname(file);
  await rejectLinks(parent, "checkpoint path");
  await mkdir(parent, { recursive: true });
  await rejectLinks(parent, "checkpoint path");
  await assertUnchanged(file, expected, "write");
  const temporary = path.join(parent, `.${path.basename(file)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    const handle = await open(temporary, "wx", 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); }
    finally { await handle.close(); }
    await assertUnchanged(file, expected, "publish");
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

export function checkpointPathFor(root, sourceId) {
  assertSafeSource(sourceId);
  return path.join(path.resolve(root), "data", "catalog", "crawler-checkpoints", `${sourceId}.json`);
}

export async function saveCrawlerCheckpoint({ path: file, value }) {
  assertPlainData(value, "crawler checkpoint", { maxNodes: MAX_CHECKPOINT_NODES });
  const checkpointPath = path.resolve(file);
  const verified = await verifiedCheckpoint(checkpointPath);
  await atomicWrite(checkpointPath, canonicalJson(value), verified);
}

export async function loadCrawlerCheckpoint({ path: file, source, backupRoot, now = () => new Date() }) {
  validateSource(source);
  const checkpointPath = path.resolve(file);
  if (path.basename(checkpointPath) !== `${source.id}.json`) {
    throw new Error("checkpoint path must be scoped to its source");
  }
  const verified = await verifiedCheckpoint(checkpointPath);
  if (!verified) {
    return {
      discovery: { version: source.discoveryVersion, visitedPages: [], productUrls: [] },
      crawl: { completed: [], failures: [], mediaRequests: [] },
      requests: [], passthrough: {}, migrated: false, backupPath: null,
    };
  }

  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(verified.bytes); }
  catch (error) { throw new SyntaxError(`crawler checkpoint UTF-8 is malformed: ${error.message}`, { cause: error }); }
  let value;
  try { value = JSON.parse(text); }
  catch (error) { throw new SyntaxError(`crawler checkpoint JSON is malformed: ${error.message}`, { cause: error }); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("crawler checkpoint must contain a JSON object");
  assertPlainData(value, "crawler checkpoint", { maxNodes: MAX_CHECKPOINT_NODES });
  canonicalJson(value);
  const passthrough = Object.fromEntries(Object.entries(value)
    .filter(([key]) => !CHECKPOINT_FIELDS.has(key))
    .map(([key, item]) => [key, structuredClone(item)]));
  const oldVersion = Number.isSafeInteger(value.discovery?.version) ? value.discovery.version : 0;
  if (oldVersion === source.discoveryVersion) {
    return {
      discovery: value.discovery,
      crawl: value.crawl ?? { completed: [], failures: [], mediaRequests: [] },
      requests: value.requests ?? [],
      passthrough,
      migrated: false,
      backupPath: null,
    };
  }

  const instant = now();
  if (!(instant instanceof Date) || !Number.isFinite(instant.getTime())) throw new TypeError("checkpoint backup time must be a valid Date");
  if (typeof backupRoot !== "string" || !backupRoot) throw new TypeError("checkpoint backup root is required for migration");
  const resolvedBackupRoot = path.resolve(backupRoot);
  await rejectLinks(resolvedBackupRoot, "checkpoint backup path");
  await mkdir(resolvedBackupRoot, { recursive: true });
  await rejectLinks(resolvedBackupRoot, "checkpoint backup path");
  const realBackupRoot = await realpath(resolvedBackupRoot);
  const backupName = `${source.id}-discovery-v${oldVersion}-to-v${source.discoveryVersion}-${instant.toISOString().replaceAll(":", "")}.json`;
  const backupPath = path.join(resolvedBackupRoot, backupName);
  assertContained(realBackupRoot, path.resolve(backupPath));
  await copyFile(checkpointPath, backupPath, constants.COPYFILE_EXCL);
  const backup = await verifiedCheckpoint(backupPath, { root: realBackupRoot, label: "checkpoint backup" });
  if (!backup || !verified.bytes.equals(backup.bytes)) throw new Error("checkpoint changed while its backup was created");

  const priorDiscovery = value.discovery && typeof value.discovery === "object" && !Array.isArray(value.discovery)
    ? value.discovery : {};
  const discovery = {
    ...priorDiscovery,
    version: source.discoveryVersion,
    visitedPages: [],
    productUrls: priorDiscovery.productUrls ?? priorDiscovery.products ?? [],
  };
  delete discovery.nextPage;
  const migrated = {
    ...value,
    discovery,
    crawl: value.crawl ?? { completed: [], failures: [], mediaRequests: [] },
    requests: value.requests ?? [],
  };
  await atomicWrite(checkpointPath, canonicalJson(migrated), verified);
  return { discovery, crawl: migrated.crawl, requests: migrated.requests, passthrough, migrated: true, backupPath };
}
