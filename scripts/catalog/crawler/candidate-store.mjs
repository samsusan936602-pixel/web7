import { createHash, randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readdir, realpath, rm } from "node:fs/promises";
import path from "node:path";

const SAFE_ID = /^(?!\.\.?$)[^<>:"/\\|?*\u0000-\u001f]{1,128}$/u;
const RESERVED_ID = /^(?:con|prn|aux|nul|clock\$|com[1-9]|lpt[1-9])(?:\.|$)/iu;

export function assertSafeCandidateIdentity(source, id) {
  for (const [name, value] of [["source", source], ["id", id]]) {
    if (typeof value !== "string" || !SAFE_ID.test(value) || /[. ]$/u.test(value) || RESERVED_ID.test(value)) {
      throw new TypeError(`candidate ${name} must be a safe path identifier`);
    }
  }
  return { source, id };
}

export function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function assertJson(value, seen = new Set()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("candidate contains an unsupported JSON number");
    return;
  }
  if (typeof value !== "object" || ArrayBuffer.isView(value) || value instanceof Date)
    throw new TypeError("candidate contains an unsupported JSON value");
  if (seen.has(value)) throw new TypeError("candidate contains an unsupported JSON cycle");
  seen.add(value);
  if (Array.isArray(value)) {
    for (const key of Reflect.ownKeys(value)) {
      if (key === "length") continue;
      if (typeof key !== "string") throw new TypeError("candidate array contains an unsupported symbol property");
      if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length)
        throw new TypeError("candidate array contains an unsupported non-index property");
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor.enumerable) throw new TypeError("candidate array contains a non-enumerable property");
      if (!("value" in descriptor)) throw new TypeError("candidate array contains an accessor instead of a data property");
    }
  } else {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new TypeError("candidate must use plain JSON objects");
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") throw new TypeError("candidate contains an unsupported symbol property");
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor.enumerable) throw new TypeError("candidate contains a non-enumerable property");
      if (!("value" in descriptor)) throw new TypeError("candidate contains an accessor instead of a data property");
      if (key === "__proto__" || key === "prototype" || key === "constructor")
        throw new TypeError("candidate contains an unsafe prototype key");
    }
  }
  for (const item of Array.isArray(value) ? value : Object.values(value)) assertJson(item, seen);
  seen.delete(value);
}

export function canonicalJson(value) {
  assertJson(value);
  const encode = (item) => {
    if (item === null || typeof item !== "object") return JSON.stringify(item);
    if (Array.isArray(item)) return `[${item.map(encode).join(",")}]`;
    return `{${Object.keys(item).sort(compareCodeUnits).map((key) => `${JSON.stringify(key)}:${encode(item[key])}`).join(",")}}`;
  };
  return `${encode(value)}\n`;
}

async function rejectLinks(target) {
  let current = path.resolve(target);
  const missing = [];
  while (true) {
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink()) throw new Error(`candidate path ancestor is a symbolic link, junction, or reparse point: ${current}`);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      missing.push(current);
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return missing;
}

async function atomicPublish(file, bytes) {
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    const handle = await open(temporary, "wx", 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    let published = true;
    try { await link(temporary, file); }
    catch (error) { if (error.code !== "EEXIST") throw error; published = false; }
    await rm(temporary, { force: true });
    return published;
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

function assertContained(root, target) {
  const relative = path.relative(root, target);
  if (relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative))) return;
  throw new Error(`candidate revision escapes candidate root: ${target}`);
}

async function readVerifiedFile(file, root) {
  const before = await lstat(file);
  if (!before.isFile() || before.isSymbolicLink()) throw new Error(`candidate revision must be a regular non-symbolic file: ${file}`);
  const resolvedRoot = await realpath(root);
  const resolvedFile = await realpath(file);
  assertContained(resolvedRoot, resolvedFile);
  const handle = await open(file, "r");
  try {
    const opened = await handle.stat();
    if (!opened.isFile()) throw new Error(`candidate revision must open as a regular file: ${file}`);
    const after = await lstat(file);
    if (!after.isFile() || after.isSymbolicLink() || before.dev !== after.dev || before.ino !== after.ino ||
        opened.dev !== after.dev || opened.ino !== after.ino)
      throw new Error(`candidate revision changed or became a symbolic link/reparse entry: ${file}`);
    const containedAgain = await realpath(file);
    assertContained(resolvedRoot, containedAgain);
    return await handle.readFile("utf8");
  } finally { await handle.close(); }
}

export async function writeCandidateRevision(candidate, root) {
  if (!candidate || typeof candidate !== "object") throw new TypeError("candidate must be an object");
  const { source, id } = candidate;
  assertSafeCandidateIdentity(source, id);
  const resolvedRoot = path.resolve(root);
  await rejectLinks(resolvedRoot);
  const bytes = canonicalJson(candidate);
  const revision = createHash("sha256").update(bytes).digest("hex");
  const candidateDir = path.join(resolvedRoot, source, id);
  const revisionsDir = path.join(candidateDir, "revisions");
  await mkdir(revisionsDir, { recursive: true });
  await rejectLinks(revisionsDir);
  const revisionPath = path.join(revisionsDir, `${revision}.json`);
  const created = await atomicPublish(revisionPath, bytes);
  if (!created) {
    const existing = await readVerifiedFile(revisionPath, resolvedRoot);
    if (existing !== bytes) throw new Error("candidate revision hash collision: existing artifact does not match canonical content");
  }
  return { source, id, revision, path: revisionPath, created };
}

function validTimestamp(candidate) {
  const value = candidate.sourceRevisionTimestamp;
  if (typeof value !== "string") return null;
  const milliseconds = Date.parse(value);
  return Number.isFinite(milliseconds) && new Date(milliseconds).toISOString() === value ? milliseconds : null;
}

export async function readCurrentCandidate(source, id, root) {
  assertSafeCandidateIdentity(source, id);
  const revisionsDir = path.join(path.resolve(root), source, id, "revisions");
  await rejectLinks(revisionsDir);
  let entries;
  try { entries = await readdir(revisionsDir, { withFileTypes: true }); }
  catch (error) { if (error.code === "ENOENT") throw new Error(`no candidate revisions for ${source}/${id}`); throw error; }
  const names = entries.map(({ name }) => name);
  const verified = [];
  for (const name of names.sort(compareCodeUnits)) {
    if (!/^[a-f0-9]{64}\.json$/.test(name)) continue;
    const file = path.join(revisionsDir, name);
    const bytes = await readVerifiedFile(file, path.resolve(root));
    const expected = name.slice(0, -5);
    if (createHash("sha256").update(bytes).digest("hex") !== expected) throw new Error(`candidate revision artifact hash mismatch: ${name}`);
    const candidate = JSON.parse(bytes);
    if (canonicalJson(candidate) !== bytes || candidate.source !== source || candidate.id !== id)
      throw new Error(`candidate revision artifact content mismatch: ${name}`);
    verified.push({ source, id, revision: expected, path: file, candidate, timestamp: validTimestamp(candidate) });
  }
  if (verified.length === 0) {
    const mediaOnly = entries.length === 0 || (entries.length === 1 && entries[0].name === "media" && entries[0].isDirectory());
    if (!mediaOnly) throw new Error(`unrecognized candidate revision entries for ${source}/${id}`);
    throw new Error(`no verified candidate revisions for ${source}/${id}`);
  }
  verified.sort((left, right) => {
    if (left.timestamp !== null || right.timestamp !== null) {
      if (left.timestamp === null) return -1;
      if (right.timestamp === null) return 1;
      if (left.timestamp !== right.timestamp) return left.timestamp - right.timestamp;
    }
    return compareCodeUnits(left.revision, right.revision);
  });
  const selected = verified.at(-1);
  return { source: selected.source, id: selected.id, revision: selected.revision, path: selected.path, candidate: selected.candidate };
}
