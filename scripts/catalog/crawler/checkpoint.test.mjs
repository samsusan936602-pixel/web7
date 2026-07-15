import test from "node:test";
import assert from "node:assert/strict";
import { appendFile, lstat, mkdtemp, mkdir, open, readFile, readdir, rename, rm, symlink, truncate, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { checkpointPathFor, loadCrawlerCheckpoint, saveCrawlerCheckpoint } from "./checkpoint.mjs";

const source = { id: "ferris-wheel-press", discoveryVersion: 2 };
const timestamp = "2026-07-14T04:00:00.000Z";

async function temporaryRoot(t, prefix = "checkpoint-") {
  const root = await mkdtemp(path.join(os.tmpdir(), prefix));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function installBackupReadRace(t, mutateBackup) {
  const probeRoot = await temporaryRoot(t, "checkpoint-race-probe-");
  const probe = await open(path.join(probeRoot, "probe"), "w+");
  const fileHandlePrototype = Object.getPrototypeOf(probe);
  const originalRead = fileHandlePrototype.read;
  const originalReadFile = fileHandlePrototype.readFile;
  await probe.close();
  const primaryHandles = new WeakSet();
  let primarySeen = false;
  let mutated = false;
  async function mutateOnce(handle, phase, result) {
    if (primaryHandles.has(handle) || mutated) return;
    mutated = await mutateBackup({ phase, result }) === true;
  }
  t.mock.method(fileHandlePrototype, "read", async function (...args) {
    if (!primarySeen) {
      primaryHandles.add(this);
      primarySeen = true;
    }
    await mutateOnce(this, "before", null);
    const result = await originalRead.apply(this, args);
    await mutateOnce(this, "after", result);
    return result;
  });
  t.mock.method(fileHandlePrototype, "readFile", async function (...args) {
    await mutateOnce(this, "before", null);
    const result = await originalReadFile.apply(this, args);
    await mutateOnce(this, "after", result);
    return result;
  });
}

async function installBackupSecondPassFault(t, file, injectFault) {
  const probe = await open(file, "r");
  const fileHandlePrototype = Object.getPrototypeOf(probe);
  const originalRead = fileHandlePrototype.read;
  await probe.close();
  const primaryHandles = new WeakSet();
  let primarySeen = false;
  let firstBackupEofSeen = false;
  let closeMocked = false;
  const state = { backupClosed: false, faultTriggered: false };
  function trackBackup(handle) {
    if (closeMocked) return;
    const originalClose = handle.close;
    t.mock.method(handle, "close", async function (...args) {
      state.backupClosed = true;
      return originalClose.apply(this, args);
    });
    closeMocked = true;
  }
  t.mock.method(fileHandlePrototype, "read", async function (buffer, offset, length, position) {
    if (!primarySeen) {
      primaryHandles.add(this);
      primarySeen = true;
    }
    if (primaryHandles.has(this)) return originalRead.call(this, buffer, offset, length, position);
    trackBackup(this);
    const result = await originalRead.call(this, buffer, offset, length, position);
    if (!firstBackupEofSeen) {
      if (result.bytesRead === 0) firstBackupEofSeen = true;
      return result;
    }
    return injectFault({ buffer, offset, length, position, result, state });
  });
  return state;
}

test("checkpoint paths are source-scoped and reject unsafe source IDs", () => {
  const root = path.resolve("temporary-root");
  assert.equal(checkpointPathFor(root, source.id),
    path.join(root, "data", "catalog", "crawler-checkpoints", `${source.id}.json`));
  for (const id of ["../outside", "nested/child", "nested\\child", "C:\\outside", "CON", "unsafe.", ""]) {
    assert.throws(() => checkpointPathFor(root, id), /safe.*source|source.*identifier/i, id);
  }
});

test("upgrading discovery resets traversal and preserves crawl state", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-upgrade-");
  const file = path.join(root, `${source.id}.json`);
  const old = {
    discovery: {
      visitedPages: ["https://ferriswheelpress.com/collections/all"],
      productUrls: ["https://ferriswheelpress.com/products/existing"],
      nextPage: "https://ferriswheelpress.com/collections/all?page=2",
    },
    crawl: {
      completed: ["https://ferriswheelpress.com/products/existing"],
      failures: [],
      mediaRequests: [{ phase: "response", status: 200 }],
      candidates: ["immutable-revision"],
    },
    requests: [{ phase: "response", status: 200 }],
    media: { hashes: ["abc"] },
  };
  await writeFile(file, JSON.stringify(old));

  const loaded = await loadCrawlerCheckpoint({
    path: file,
    source,
    backupRoot: path.join(root, "backups"),
    now: () => new Date(timestamp),
  });

  assert.equal(loaded.migrated, true);
  assert.deepEqual(loaded.discovery, {
    version: 2,
    visitedPages: [],
    productUrls: old.discovery.productUrls,
  });
  assert.deepEqual(loaded.crawl, old.crawl);
  assert.deepEqual(loaded.requests, old.requests);
  assert.deepEqual(JSON.parse(await readFile(loaded.backupPath, "utf8")), old);
  const persisted = JSON.parse(await readFile(file, "utf8"));
  assert.deepEqual(persisted.discovery, loaded.discovery);
  assert.deepEqual(persisted.crawl, old.crawl);
  assert.deepEqual(persisted.requests, old.requests);
  assert.deepEqual(persisted.media, old.media);
});

test("an already-versioned checkpoint is loaded idempotently without backup or rewrite", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-current-");
  const file = path.join(root, `${source.id}.json`);
  const value = {
    discovery: { version: 2, visitedPages: ["page"], productUrls: ["product"], nextPage: "next" },
    crawl: { completed: ["product"], failures: [], mediaRequests: [] },
    requests: [{ phase: "attempt" }],
  };
  const original = `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(file, original);

  const loaded = await loadCrawlerCheckpoint({ path: file, source, backupRoot: path.join(root, "backups") });

  assert.deepEqual(loaded, { ...value, passthrough: {}, migrated: false, backupPath: null });
  assert.equal(await readFile(file, "utf8"), original);
  await assert.rejects(readFile(path.join(root, "backups")), /ENOENT|EISDIR/);
});

test("a current checkpoint retains a complete-catalog media audit larger than the generic node budget", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-complete-catalog-audit-");
  const file = path.join(root, `${source.id}.json`);
  const value = {
    discovery: { version: 2, visitedPages: ["page"], productUrls: ["product"] },
    crawl: {
      completed: ["product"],
      failures: [],
      mediaRequests: Array.from({ length: 5_100 }, (_, index) => ({
        phase: "response", status: 200, path: `/cdn/image-${index}.jpg`, timestamp: index,
      })),
    },
    requests: [{ phase: "response", status: 200 }],
  };
  const original = JSON.stringify(value);
  await writeFile(file, original);

  const loaded = await loadCrawlerCheckpoint({ path: file, source, backupRoot: path.join(root, "backups") });

  assert.equal(loaded.crawl.mediaRequests.length, 5_100);
  assert.deepEqual(loaded.crawl.mediaRequests[5_099], value.crawl.mediaRequests[5_099]);
  assert.equal(await readFile(file, "utf8"), original);
  await assert.rejects(readFile(path.join(root, "backups")), /ENOENT|EISDIR/);
});

test("a checkpoint above its explicit node budget is rejected without changing bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-node-bound-");
  const file = path.join(root, `${source.id}.json`);
  const value = {
    discovery: { version: 2, visitedPages: [], productUrls: [] },
    crawl: {
      completed: [], failures: [],
      mediaRequests: Array.from({ length: 20_001 }, (_, index) => ({
        phase: "response", status: 200, path: `/cdn/image-${index}.jpg`, timestamp: index,
      })),
    },
    requests: [],
  };
  const original = JSON.stringify(value);
  await writeFile(file, original);

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot: path.join(root, "backups"),
  }), /checkpoint.*node limit/i);
  assert.equal(await readFile(file, "utf8"), original);
  await assert.rejects(readFile(path.join(root, "backups")), /ENOENT|EISDIR/);
});

test("an oversized checkpoint file is rejected before load without changing bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-byte-bound-load-");
  const file = path.join(root, `${source.id}.json`);
  const original = JSON.stringify({
    discovery: { version: 2, visitedPages: [], productUrls: [] },
    crawl: { completed: [], failures: [], mediaRequests: [] },
    requests: [],
    note: "x".repeat(4 * 1024 * 1024),
  });
  await writeFile(file, original);

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot: path.join(root, "backups"),
  }), /checkpoint.*too large/i);
  assert.equal(await readFile(file, "utf8"), original);
});

test("an oversized checkpoint value is rejected before atomic save creates a file", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-byte-bound-save-");
  const file = path.join(root, `${source.id}.json`);
  const value = {
    discovery: { version: 2, visitedPages: [], productUrls: [] },
    crawl: { completed: [], failures: [], mediaRequests: [] },
    requests: [],
    note: "x".repeat(4 * 1024 * 1024),
  };

  await assert.rejects(saveCrawlerCheckpoint({ path: file, value }), /checkpoint.*too large/i);
  await assert.rejects(readFile(file), /ENOENT/);
});

test("save rejects an excessive checkpoint node count before creating path or temporary bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-save-node-bound-");
  const parent = path.join(root, "missing-parent");
  const file = path.join(parent, `${source.id}.json`);
  const value = {
    discovery: { version: 2, visitedPages: [], productUrls: [] },
    crawl: { completed: [], failures: [], mediaRequests: Array.from({ length: 100_001 }, () => null) },
    requests: [],
  };

  await assert.rejects(saveCrawlerCheckpoint({ path: file, value }), /checkpoint.*node limit/i);
  await assert.rejects(readFile(file), /ENOENT/);
  await assert.rejects(readdir(parent), /ENOENT/);
  assert.deepEqual(await readdir(root), []);
});

test("save rejects unsafe in-memory values without invoking accessors or creating path bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-save-plain-data-");
  let getterCalls = 0;
  const accessor = {};
  Object.defineProperty(accessor, "secret", {
    enumerable: true,
    get() { getterCalls++; return "must not run"; },
  });
  const inherited = Object.create({ inherited: true });
  inherited.value = "unsafe";
  const cyclic = {};
  cyclic.self = cyclic;

  for (const [name, value] of [["accessor", accessor], ["prototype", inherited], ["cycle", cyclic]]) {
    const parent = path.join(root, name);
    await assert.rejects(saveCrawlerCheckpoint({ path: path.join(parent, `${source.id}.json`), value }),
      /plain|accessor|data property|record|cycle|prototype/i);
    await assert.rejects(readdir(parent), /ENOENT/);
  }
  assert.equal(getterCalls, 0);
  assert.deepEqual(await readdir(root), []);
});

test("load uses bounded positioned reads when an opened checkpoint grows past the byte cap", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-read-growth-bound-");
  const file = path.join(root, `${source.id}.json`);
  const original = JSON.stringify({
    discovery: { version: 2, visitedPages: [], productUrls: [] },
    crawl: { completed: [], failures: [], mediaRequests: [] },
    requests: [],
  });
  await writeFile(file, original);

  const probe = await open(file, "r");
  const fileHandlePrototype = Object.getPrototypeOf(probe);
  await probe.close();
  const sentinelBytes = 4 * 1024 * 1024 + 1;
  let supplied = 0;
  let unboundedReads = 0;
  let largestRead = 0;
  t.mock.method(fileHandlePrototype, "readFile", async () => {
    unboundedReads++;
    throw new Error("unbounded checkpoint readFile invoked");
  });
  t.mock.method(fileHandlePrototype, "read", async (buffer, offset, length, position) => {
    assert.equal(position, supplied);
    largestRead = Math.max(largestRead, length);
    const bytesRead = Math.min(length, sentinelBytes - supplied);
    buffer.fill(0x78, offset, offset + bytesRead);
    supplied += bytesRead;
    return { bytesRead, buffer };
  });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot: path.join(root, "backups"),
  }), /checkpoint.*too large/i);
  assert.equal(unboundedReads, 0);
  assert.equal(supplied, sentinelBytes);
  assert.ok(largestRead <= 64 * 1024, `largest read was ${largestRead} bytes`);
  assert.equal(await readFile(file, "utf8"), original);
});

test("a missing checkpoint returns empty versioned state without creating a backup", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-missing-");
  const loaded = await loadCrawlerCheckpoint({
    path: path.join(root, `${source.id}.json`), source, backupRoot: path.join(root, "backups"),
  });
  assert.deepEqual(loaded, {
    discovery: { version: 2, visitedPages: [], productUrls: [] },
    crawl: { completed: [], failures: [], mediaRequests: [] },
    requests: [], passthrough: {}, migrated: false, backupPath: null,
  });
  await assert.rejects(readFile(path.join(root, "backups")), /ENOENT|EISDIR/);
});

test("malformed JSON is rejected without changing its bytes or creating a backup", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-malformed-");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from("{malformed checkpoint");
  await writeFile(file, original);
  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot: path.join(root, "backups"), now: () => new Date(timestamp),
  }), /JSON|checkpoint/i);
  assert.deepEqual(await readFile(file), original);
  await assert.rejects(readFile(path.join(root, "backups")), /ENOENT|EISDIR/);
});

test("malformed UTF-8 is rejected before JSON parsing without changing checkpoint bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-malformed-utf8-");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.concat([
    Buffer.from('{"discovery":{"version":2},"crawl":{},"requests":[],"note":"'),
    Buffer.from([0x80]),
    Buffer.from('"}'),
  ]);
  await writeFile(file, original);

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot: path.join(root, "backups"),
  }), /UTF-?8|encoding/i);
  assert.deepEqual(await readFile(file), original);
  await assert.rejects(readFile(path.join(root, "backups")), /ENOENT|EISDIR/);
});

test("unsafe prototype keys are rejected without changing current-version checkpoint bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-prototype-");
  const file = path.join(root, `${source.id}.json`);
  const original = "{\"discovery\":{\"version\":2},\"crawl\":{},\"requests\":[],\"__proto__\":{\"polluted\":true}}";
  await writeFile(file, original);
  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot: path.join(root, "backups"),
  }), /unsafe prototype|plain|prototype/i);
  assert.equal(await readFile(file, "utf8"), original);
});

test("a checkpoint path symlink or junction is rejected without changing target bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-link-");
  const outside = await temporaryRoot(t, "checkpoint-link-outside-");
  const target = path.join(outside, `${source.id}.json`);
  const linkedDirectory = path.join(root, "linked");
  const linked = path.join(linkedDirectory, `${source.id}.json`);
  const original = JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] });
  await writeFile(target, original);
  try { await symlink(outside, linkedDirectory, process.platform === "win32" ? "junction" : "dir"); }
  catch (error) { if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip(error.message); throw error; }
  await assert.rejects(loadCrawlerCheckpoint({
    path: linked, source, backupRoot: path.join(root, "backups"), now: () => new Date(timestamp),
  }), /symbolic|link|reparse/i);
  assert.equal(await readFile(target, "utf8"), original);
});

test("a backup directory symlink or junction is rejected without changing checkpoint bytes", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-link-");
  const outside = await temporaryRoot(t, "checkpoint-backup-outside-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] });
  await writeFile(file, original);
  try { await symlink(outside, backupRoot, process.platform === "win32" ? "junction" : "dir"); }
  catch (error) { if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip(error.message); throw error; }
  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /symbolic|link|reparse/i);
  assert.equal(await readFile(file, "utf8"), original);
});

test("an existing backup collision fails closed without changing either file", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-collision-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] });
  const collision = Buffer.from("existing backup must survive");
  const backupName = `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`;
  await mkdir(backupRoot);
  await writeFile(file, original);
  await writeFile(path.join(backupRoot, backupName), collision, { flag: "wx" });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /EEXIST|backup|collision/i);
  assert.equal(await readFile(file, "utf8"), original);
  assert.deepEqual(await readFile(path.join(backupRoot, backupName)), collision);
});

test("migration rejects a same-byte backup path replacement before rewriting the checkpoint", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-replacement-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  const backupPath = path.join(backupRoot,
    `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`);
  const displaced = `${backupPath}.displaced`;
  await writeFile(file, original);
  await installBackupReadRace(t, async ({ phase }) => {
    if (phase !== "before") return false;
    await rename(backupPath, displaced);
    await writeFile(backupPath, original);
    return true;
  });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /backup.*changed|changed.*backup|symbolic|reparse/i);
  assert.deepEqual(await readFile(file), original);
  assert.deepEqual(await readFile(backupPath), original);
  assert.deepEqual(await readFile(displaced), original);
});

test("migration rejects a backup symlink swap without reading or changing its outside target", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-symlink-swap-");
  const outside = await temporaryRoot(t, "checkpoint-backup-symlink-outside-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  const outsideTarget = path.join(outside, "outside.json");
  const backupPath = path.join(backupRoot,
    `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`);
  const displaced = `${backupPath}.displaced`;
  await writeFile(file, original);
  await writeFile(outsideTarget, original);
  const preflight = path.join(root, "symlink-preflight");
  try { await symlink(outsideTarget, preflight, "file"); await rm(preflight); }
  catch (error) { if (["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) return t.skip(error.message); throw error; }
  await installBackupReadRace(t, async ({ phase }) => {
    if (phase !== "before") return false;
    await rename(backupPath, displaced);
    await symlink(outsideTarget, backupPath, "file");
    return true;
  });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /backup.*changed|changed.*backup|symbolic|link|reparse/i);
  assert.deepEqual(await readFile(file), original);
  assert.deepEqual(await readFile(outsideTarget), original);
  assert.deepEqual(await readFile(displaced), original);
});

test("migration rejects same-inode backup growth after its bytes are read", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-growth-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  const backupPath = path.join(backupRoot,
    `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`);
  await writeFile(file, original);
  await installBackupReadRace(t, async ({ phase, result }) => {
    const completedPositionedRead = phase === "after" && result?.bytesRead === 0;
    const completedReadFile = phase === "after" && Buffer.isBuffer(result);
    if (!completedPositionedRead && !completedReadFile) return false;
    await appendFile(backupPath, "growth");
    return true;
  });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /backup.*changed|changed.*backup|too large/i);
  assert.deepEqual(await readFile(file), original);
  assert.deepEqual(await readFile(backupPath), Buffer.concat([original, Buffer.from("growth")]));
});

test("migration rejects a same-inode same-length backup overwrite after its bytes are read", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-overwrite-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  const replacement = Buffer.from(original);
  replacement[replacement.length - 2] ^= 1;
  const backupPath = path.join(backupRoot,
    `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`);
  let identity;
  await writeFile(file, original);
  await installBackupReadRace(t, async ({ phase, result }) => {
    if (phase !== "after" || result?.bytesRead !== 0) return false;
    const before = await lstat(backupPath);
    await writeFile(backupPath, replacement);
    const after = await lstat(backupPath);
    identity = { before, after };
    return true;
  });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /backup.*changed|changed.*backup/i);
  assert.equal(identity.before.dev, identity.after.dev);
  assert.equal(identity.before.ino, identity.after.ino);
  assert.equal(identity.before.size, identity.after.size);
  assert.deepEqual(await readFile(file), original);
  assert.deepEqual(await readFile(backupPath), replacement);
});

test("migration rejects same-inode backup truncation after its bytes are read", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-truncation-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  const backupPath = path.join(backupRoot,
    `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`);
  let identity;
  await writeFile(file, original);
  await installBackupReadRace(t, async ({ phase, result }) => {
    if (phase !== "after" || result?.bytesRead !== 0) return false;
    const before = await lstat(backupPath);
    await truncate(backupPath, original.length - 1);
    const after = await lstat(backupPath);
    identity = { before, after };
    return true;
  });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /backup.*changed|changed.*backup/i);
  assert.equal(identity.before.dev, identity.after.dev);
  assert.equal(identity.before.ino, identity.after.ino);
  assert.deepEqual(await readFile(file), original);
  assert.deepEqual(await readFile(backupPath), original.subarray(0, -1));
});

test("migration backup verification uses a bounded positioned read and closes the descriptor", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-read-bound-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  await writeFile(file, original);

  const probe = await open(file, "r");
  const fileHandlePrototype = Object.getPrototypeOf(probe);
  const originalRead = fileHandlePrototype.read;
  await probe.close();
  const sentinelBytes = 4 * 1024 * 1024 + 1;
  const primaryHandles = new WeakSet();
  let primarySeen = false;
  let supplied = 0;
  let unboundedReads = 0;
  let largestRead = 0;
  let backupClosed = false;
  let closeMocked = false;
  function trackBackup(handle) {
    if (closeMocked) return;
    const originalClose = handle.close;
    t.mock.method(handle, "close", async function (...args) {
      backupClosed = true;
      return originalClose.apply(this, args);
    });
    closeMocked = true;
  }
  t.mock.method(fileHandlePrototype, "readFile", async function () {
    trackBackup(this);
    unboundedReads++;
    throw new Error("unbounded backup readFile invoked");
  });
  t.mock.method(fileHandlePrototype, "read", async function (buffer, offset, length, position) {
    if (!primarySeen) {
      primaryHandles.add(this);
      primarySeen = true;
    }
    if (primaryHandles.has(this)) return originalRead.call(this, buffer, offset, length, position);
    trackBackup(this);
    assert.equal(position, supplied);
    largestRead = Math.max(largestRead, length);
    const bytesRead = Math.min(length, sentinelBytes - supplied);
    buffer.fill(0x78, offset, offset + bytesRead);
    supplied += bytesRead;
    return { bytesRead, buffer };
  });
  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /checkpoint.*too large/i);
  assert.equal(unboundedReads, 0);
  assert.equal(supplied, sentinelBytes);
  assert.ok(largestRead <= 64 * 1024, `largest read was ${largestRead} bytes`);
  assert.equal(backupClosed, true);
  assert.deepEqual(await readFile(file), original);
});

test("migration rejects different bytes returned by the second positioned backup comparison", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-second-pass-mismatch-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  const backupPath = path.join(backupRoot,
    `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`);
  await writeFile(file, original);
  const state = await installBackupSecondPassFault(t, file,
    ({ buffer, offset, position, result, state: readState }) => {
      if (!readState.faultTriggered && position === 0 && result.bytesRead > 0) {
        buffer[offset] ^= 1;
        readState.faultTriggered = true;
      }
      return result;
    });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /backup.*changed|changed.*backup/i);
  assert.equal(state.faultTriggered, true);
  assert.equal(state.backupClosed, true);
  assert.deepEqual(await readFile(file), original);
  assert.deepEqual(await readFile(backupPath), original);
});

test("migration rejects an extra byte returned by the second positioned backup EOF sentinel", async (t) => {
  const root = await temporaryRoot(t, "checkpoint-backup-second-pass-sentinel-");
  const backupRoot = path.join(root, "backups");
  const file = path.join(root, `${source.id}.json`);
  const original = Buffer.from(JSON.stringify({ discovery: {}, crawl: { completed: ["keep"] }, requests: [] }));
  const backupPath = path.join(backupRoot,
    `${source.id}-discovery-v0-to-v2-${timestamp.replaceAll(":", "")}.json`);
  await writeFile(file, original);
  let secondPassStarted = false;
  const state = await installBackupSecondPassFault(t, file,
    ({ buffer, offset, length, position, result, state: readState }) => {
      if (position === 0 && result.bytesRead > 0) secondPassStarted = true;
      if (secondPassStarted && position === original.length && length === 1 && result.bytesRead === 0) {
        buffer[offset] = 0x78;
        result.bytesRead = 1;
        readState.faultTriggered = true;
      }
      return result;
    });

  await assert.rejects(loadCrawlerCheckpoint({
    path: file, source, backupRoot, now: () => new Date(timestamp),
  }), /backup.*changed|changed.*backup/i);
  assert.equal(state.faultTriggered, true);
  assert.equal(state.backupClosed, true);
  assert.deepEqual(await readFile(file), original);
  assert.deepEqual(await readFile(backupPath), original);
});
