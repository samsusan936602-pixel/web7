import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, lstat, mkdir, open, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";
import { canonicalJson } from "./candidate-store.mjs";
import { assertPlainData } from "./plain-data.mjs";

const SAFE_ID = /^(?!\.\.?$)[^<>:"/\\|?*\u0000-\u001f]{1,128}$/u;
const RESERVED_ID = /^(?:con|prn|aux|nul|clock\$|com[1-9]|lpt[1-9])(?:\.|$)/iu;
const CHECKPOINT_FIELDS = new Set(["discovery", "crawl", "requests"]);
const MAX_CHECKPOINT_BYTES = 4 * 1024 * 1024;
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

async function verifiedCheckpoint(file) {
  await rejectLinks(path.dirname(file), "checkpoint path");
  let before;
  try { before = await lstat(file); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
  if (!before.isFile() || before.isSymbolicLink()) {
    throw new Error(`checkpoint must be a regular non-symbolic file: ${file}`);
  }
  if (before.size > MAX_CHECKPOINT_BYTES) throw new Error("crawler checkpoint is too large");
  const resolvedParent = await realpath(path.dirname(file));
  const resolvedFile = await realpath(file);
  assertContained(resolvedParent, resolvedFile, "checkpoint");
  const handle = await open(file, "r");
  try {
    const opened = await handle.stat();
    const after = await lstat(file);
    if (opened.size > MAX_CHECKPOINT_BYTES || after.size > MAX_CHECKPOINT_BYTES) {
      throw new Error("crawler checkpoint is too large");
    }
    if (!opened.isFile() || !after.isFile() || after.isSymbolicLink() ||
        before.dev !== opened.dev || before.ino !== opened.ino || before.dev !== after.dev || before.ino !== after.ino) {
      throw new Error(`checkpoint changed or became a symbolic link/reparse entry: ${file}`);
    }
    assertContained(resolvedParent, await realpath(file), "checkpoint");
    const bytes = await readCheckpointBytes(handle);
    const openedAfterRead = await handle.stat();
    const pathAfterRead = await lstat(file);
    if (openedAfterRead.size > MAX_CHECKPOINT_BYTES || pathAfterRead.size > MAX_CHECKPOINT_BYTES) {
      throw new Error("crawler checkpoint is too large");
    }
    if (!openedAfterRead.isFile() || !pathAfterRead.isFile() || pathAfterRead.isSymbolicLink() ||
        before.dev !== openedAfterRead.dev || before.ino !== openedAfterRead.ino ||
        before.dev !== pathAfterRead.dev || before.ino !== pathAfterRead.ino ||
        opened.size !== openedAfterRead.size || after.size !== pathAfterRead.size ||
        openedAfterRead.size !== bytes.length || pathAfterRead.size !== bytes.length) {
      throw new Error(`checkpoint changed or became a symbolic link/reparse entry: ${file}`);
    }
    assertContained(resolvedParent, await realpath(file), "checkpoint");
    return { bytes, stat: pathAfterRead };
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

  let value;
  try { value = JSON.parse(verified.bytes.toString("utf8")); }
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
  const backupStat = await lstat(backupPath);
  if (!backupStat.isFile() || backupStat.isSymbolicLink()) throw new Error("checkpoint backup is not a regular non-symbolic file");
  assertContained(realBackupRoot, await realpath(backupPath));
  const backup = await open(backupPath, "r");
  try {
    if (!verified.bytes.equals(await backup.readFile())) throw new Error("checkpoint changed while its backup was created");
  } finally { await backup.close(); }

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
