import { createHash, randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";

const SAFE_ID = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,127})$/;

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
  if (!Array.isArray(value)) {
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new TypeError("candidate must use plain JSON objects");
    for (const key of Object.keys(value)) {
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
    return `{${Object.keys(item).sort().map((key) => `${JSON.stringify(key)}:${encode(item[key])}`).join(",")}}`;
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

async function atomicPublish(file, bytes, exclusive) {
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${randomUUID()}.tmp`);
  try {
    const handle = await open(temporary, "wx", 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
    if (exclusive) {
      let published = true;
      try { await link(temporary, file); }
      catch (error) { if (error.code !== "EEXIST") throw error; published = false; }
      await rm(temporary, { force: true });
      return published;
    }
    await rename(temporary, file);
    return true;
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
}

async function withDirectoryLock(directory, operation) {
  for (let attempt = 0; attempt < 500; attempt++) {
    try {
      await mkdir(directory);
      try { return await operation(); }
      finally { await rm(directory, { recursive: true, force: true }); }
    } catch (error) {
      if (error.code !== "EEXIST" && error.code !== "EPERM") throw error;
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
  }
  throw new Error(`timed out acquiring candidate publication lock: ${directory}`);
}

export async function writeCandidateRevision(candidate, root) {
  if (!candidate || typeof candidate !== "object") throw new TypeError("candidate must be an object");
  const { source, id } = candidate;
  if (!SAFE_ID.test(source ?? "") || !SAFE_ID.test(id ?? "")) throw new TypeError("candidate source and id must be safe path identifiers");
  const resolvedRoot = path.resolve(root);
  await rejectLinks(resolvedRoot);
  const bytes = canonicalJson(candidate);
  const revision = createHash("sha256").update(bytes).digest("hex");
  const candidateDir = path.join(resolvedRoot, source, id);
  const revisionsDir = path.join(candidateDir, "revisions");
  await mkdir(revisionsDir, { recursive: true });
  await rejectLinks(revisionsDir);
  const revisionPath = path.join(revisionsDir, `${revision}.json`);
  const created = await atomicPublish(revisionPath, bytes, true);
  if (!created) {
    const existing = await readFile(revisionPath, "utf8");
    if (existing !== bytes) throw new Error("candidate revision hash collision: existing artifact does not match canonical content");
  }
  const currentPath = path.join(candidateDir, "current");
  await withDirectoryLock(path.join(candidateDir, ".current.lock"), async () => {
    let current;
    try { current = await readFile(currentPath, "utf8"); } catch (error) { if (error.code !== "ENOENT") throw error; }
    if (current !== `${revision}\n`) {
      if (process.platform === "win32") await rm(currentPath, { force: true });
      await atomicPublish(currentPath, `${revision}\n`, false);
    }
  });
  return { source, id, revision, path: revisionPath, currentPath, created };
}
