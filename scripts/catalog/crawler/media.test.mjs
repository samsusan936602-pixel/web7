import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { downloadCandidateImage } from "./media.mjs";

const fixtures = path.join(import.meta.dirname, "fixtures", "media");
const clearBytes = await readFile(path.join(fixtures, "clear-product.jpg"));
const tinyBytes = await readFile(path.join(fixtures, "tiny-product.jpg"));

function response(bytes, init = {}) {
  return new Response(bytes, { status: 200, headers: { "content-type": "application/octet-stream", ...init.headers }, ...init });
}

async function candidateRoot(t) {
  const root = await mkdtemp(path.join(tmpdir(), "crawler-media-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test("sniffs and decodes original bytes and records quality evidence", async (t) => {
  const destination = await candidateRoot(t);
  const result = await downloadCandidateImage({
    url: "https://cdn.example/product.bin", destination,
    fetchImpl: async () => response(clearBytes), minWidth: 1_600, minHeight: 1
  });
  const expectedHash = createHash("sha256").update(clearBytes).digest("hex");
  assert.deepEqual({ mime: result.mime, bytes: result.bytes, width: result.width, height: result.height,
    sha256: result.sha256, status: result.status, warnings: result.warnings },
  { mime: "image/jpeg", bytes: clearBytes.length, width: 1_600, height: 1_200,
    sha256: expectedHash, status: "eligible", warnings: [] });
  assert.deepEqual(await readFile(result.candidatePath), clearBytes);
  assert.equal(path.dirname(result.candidatePath), destination);
});

test("keeps a low-resolution original as blocked candidate evidence", async (t) => {
  const destination = await candidateRoot(t);
  const result = await downloadCandidateImage({ url: "https://cdn.example/tiny.jpg", destination,
    fetchImpl: async () => response(tinyBytes, { headers: { "content-type": "image/jpeg" } }),
    minWidth: 1_600, minHeight: 1 });
  assert.equal(result.status, "blocked");
  assert.match(result.warnings.join(" "), /longest edge.*1600/i);
  assert.deepEqual(await readFile(result.candidatePath), tinyBytes);
});

test("requires the longest edge to meet the 1600 pixel floor", async (t) => {
  const destination = await candidateRoot(t);
  const result = await downloadCandidateImage({ url: "https://cdn.example/tiny.jpg", destination,
    fetchImpl: async () => response(tinyBytes), minWidth: 1, minHeight: 1 });
  assert.equal(result.status, "blocked");
  assert.match(result.warnings.join(" "), /1600/);
});

test("deduplicates identical bytes from different URLs only in candidate storage", async (t) => {
  const destination = await candidateRoot(t);
  const reviewed = path.join(path.dirname(destination), "reviewed-product.jpg");
  await import("node:fs/promises").then(({ writeFile }) => writeFile(reviewed, "reviewed"));
  t.after(() => rm(reviewed, { force: true }));
  const options = { destination, fetchImpl: async () => response(clearBytes), minWidth: 1_600, minHeight: 1 };
  const first = await downloadCandidateImage({ ...options, url: "https://one.example/a.jpg" });
  const second = await downloadCandidateImage({ ...options, url: "https://two.example/b.png" });
  assert.equal(second.candidatePath, first.candidatePath);
  assert.equal(second.status, "eligible");
  assert.equal((await readdir(destination)).length, 1);
  assert.equal((await readFile(reviewed, "utf8")), "reviewed");
});

test("rejects unsafe URLs, HTTP failures, and non-images without residue", async (t) => {
  const destination = await candidateRoot(t);
  const fetchImpl = async () => response(Buffer.from("not an image"));
  for (const url of ["file:///secret.jpg", "data:image/jpeg;base64,AA==", "http://user:pass@example.com/a.jpg",
    "http://localhost/a.jpg", "http://127.0.0.1/a.jpg", "http://10.0.0.1/a.jpg", "http://[::1]/a.jpg"]) {
    await assert.rejects(downloadCandidateImage({ url, destination, fetchImpl, minWidth: 1, minHeight: 1 }), /public HTTP|credentials/i);
  }
  await assert.rejects(downloadCandidateImage({ url: "https://example.com/a.jpg", destination,
    fetchImpl: async () => new Response("no", { status: 404 }), minWidth: 1, minHeight: 1 }), /HTTP 404/);
  await assert.rejects(downloadCandidateImage({ url: "https://example.com/a.jpg", destination,
    fetchImpl, minWidth: 1, minHeight: 1 }), /image/i);
  assert.deepEqual(await readdir(destination), []);
});

test("bounds declared and streamed bytes, cancels overflow, and removes partial files", async (t) => {
  const destination = await candidateRoot(t);
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(6)); },
    cancel() { cancelled = true; }
  });
  await assert.rejects(downloadCandidateImage({ url: "https://example.com/a.jpg", destination,
    fetchImpl: async () => response(body), minWidth: 1, minHeight: 1, maxBytes: 5 }), /too large/i);
  assert.equal(cancelled, true);
  await assert.rejects(downloadCandidateImage({ url: "https://example.com/a.jpg", destination,
    fetchImpl: async () => response(tinyBytes, { headers: { "content-length": "999" } }),
    minWidth: 1, minHeight: 1, maxBytes: 5 }), /too large/i);
  assert.deepEqual(await readdir(destination), []);
});

test("rejects a candidate root that is a symbolic-link escape", async (t) => {
  const parent = await candidateRoot(t);
  const outside = await candidateRoot(t);
  const linked = path.join(parent, "linked");
  await symlink(outside, linked, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(downloadCandidateImage({ url: "https://example.com/a.jpg", destination: linked,
    fetchImpl: async () => response(clearBytes), minWidth: 1, minHeight: 1 }), /symbolic link/i);
});
