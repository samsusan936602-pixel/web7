import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, open, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import sharp from "sharp";

import { downloadCandidateImage } from "./media.mjs";
const mediaModule = await import("./media.mjs");

const fixtures = path.join(import.meta.dirname, "fixtures", "media");
const clearBytes = await readFile(path.join(fixtures, "clear-product.jpg"));
const tinyBytes = await readFile(path.join(fixtures, "tiny-product.jpg"));
const publicResolution = async () => [{ address: "93.184.216.34", family: 4 }];

function response(bytes, init = {}) {
  return new Response(bytes, { status: 200, headers: { "content-type": "application/octet-stream", ...init.headers }, ...init });
}

async function sandbox(t) {
  const parent = await mkdtemp(path.join(tmpdir(), "crawler-media-"));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const candidateRoot = path.join(parent, "candidates");
  await import("node:fs/promises").then(({ mkdir }) => mkdir(candidateRoot));
  return { parent, candidateRoot, destination: "incoming" };
}

function options(paths, bytes = clearBytes) {
  return { ...paths, url: "https://cdn.example/product.bin", productUrl: "https://shop.example/products/product",
    imageEvidence: { productUrl: "https://shop.example/products/product", sourceUrl: "https://cdn.example/product.bin" }, resolver: publicResolution,
    transport: async () => response(bytes), mediaPolicy: [{ host: "cdn.example", pathPrefix: "/" }],
    minWidth: 1_600, minHeight: 1, timeoutMs: 5_000 };
}

test("rejects product-page and exact-image evidence mismatches before network contact", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  for (const update of [
    { imageEvidence: { productUrl: "https://shop.example/products/other", sourceUrl: "https://cdn.example/product.bin" } },
    { imageEvidence: { productUrl: "https://shop.example/products/product", sourceUrl: "https://cdn.example/other.bin" } }
  ]) {
    await assert.rejects(downloadCandidateImage({ ...options(paths), ...update,
      transport: async () => { contacts++; return response(clearBytes); }
    }), /evidence|product.*page|image.*url|match/i);
  }
  assert.equal(contacts, 0);
});

test("rejects inherited image evidence before network contact", async (t) => {
  const paths = await sandbox(t); let contacts = 0;
  const imageEvidence = Object.create({ productUrl: "https://shop.example/products/product", sourceUrl: "https://cdn.example/product.bin" });
  await assert.rejects(downloadCandidateImage({ ...options(paths), imageEvidence,
    transport: async () => { contacts++; return response(clearBytes); }
  }), /plain|own|evidence|record/i);
  assert.equal(contacts, 0);
});

test("preserves decoded original bytes and records sniffed quality evidence", async (t) => {
  const paths = await sandbox(t);
  const result = await downloadCandidateImage(options(paths));
  const expectedHash = createHash("sha256").update(clearBytes).digest("hex");
  assert.deepEqual({ mime: result.mime, bytes: result.bytes, width: result.width, height: result.height,
    sha256: result.sha256, status: result.status, warnings: result.warnings },
  { mime: "image/jpeg", bytes: clearBytes.length, width: 1_600, height: 1_200,
    sha256: expectedHash, status: "eligible", warnings: [] });
  assert.deepEqual(await readFile(result.candidatePath), clearBytes);
  assert.equal(path.dirname(result.candidatePath), path.join(paths.candidateRoot, paths.destination));
});

test("keeps low-resolution originals as blocked candidate evidence", async (t) => {
  const paths = await sandbox(t);
  const result = await downloadCandidateImage({ ...options(paths, tinyBytes), minWidth: 1, minHeight: 1 });
  assert.equal(result.status, "blocked");
  assert.match(result.warnings.join(" "), /longest edge.*1600/i);
  assert.deepEqual(await readFile(result.candidatePath), tinyBytes);
});

test("validates DNS before contact and pins the validated address", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  await assert.rejects(downloadCandidateImage({ ...options(paths),
    resolver: async () => [{ address: "10.0.0.7", family: 4 }],
    transport: async () => { contacts++; return response(clearBytes); }
  }), /public.*address/i);
  assert.equal(contacts, 0);
  const seen = [];
  await downloadCandidateImage({ ...options(paths), transport: async (request) => {
    seen.push(request); return response(clearBytes);
  } });
  assert.equal(seen[0].address, "93.184.216.34");
  assert.equal(seen[0].family, 4);
});

test("falls back to trusted DoH only for system benchmark fake-IP answers", async () => {
  assert.equal(typeof mediaModule.createDefaultResolver, "function");
  const queries = [];
  const resolver = mediaModule.createDefaultResolver({
    lookup: async () => [{ address: "198.18.0.81", family: 4 }],
    fetchImpl: async (url, options) => {
      queries.push({ url: url.href, accept: options.headers.accept });
      const type = url.searchParams.get("type");
      const payload = type === "A"
        ? { Status: 0, TC: false, Answer: [{ name: "shop.example.", type: 1, TTL: 60, data: "93.184.216.34" }] }
        : { Status: 0, TC: false, Authority: [] };
      return new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/dns-json" } });
    }
  });
  assert.deepEqual(await resolver("shop.example", {}), [{ address: "93.184.216.34", family: 4 }]);
  assert.deepEqual(queries, [
    { url: "https://cloudflare-dns.com/dns-query?name=shop.example&type=A", accept: "application/dns-json" },
    { url: "https://cloudflare-dns.com/dns-query?name=shop.example&type=AAAA", accept: "application/dns-json" }
  ]);

  let fallbackCalls = 0;
  const privateResolver = mediaModule.createDefaultResolver({
    lookup: async () => [{ address: "10.0.0.7", family: 4 }],
    fetchImpl: async () => { fallbackCalls++; throw new Error("must not call DoH"); }
  });
  assert.deepEqual(await privateResolver("internal.example", {}), [{ address: "10.0.0.7", family: 4 }]);
  assert.equal(fallbackCalls, 0);
});

test("bounds and cancels a chunked trusted DoH response before buffering it", async () => {
  let cancelled = false;
  const queryTypes = [];
  const resolver = mediaModule.createDefaultResolver({
    lookup: async () => [{ address: "198.18.0.81", family: 4 }],
    fetchImpl: async (url) => {
      queryTypes.push(url.searchParams.get("type"));
      if (url.searchParams.get("type") === "AAAA") {
        return new Response(JSON.stringify({ Status: 0, TC: false, Authority: [] }), {
          status: 200, headers: { "content-type": "application/dns-json" }
        });
      }
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(40 * 1024));
          controller.enqueue(new Uint8Array(40 * 1024));
          controller.enqueue(new Uint8Array(40 * 1024));
        },
        cancel() { cancelled = true; }
      }), { status: 200, headers: { "content-type": "application/dns-json" } });
    }
  });

  await assert.rejects(resolver("shop.example", {}), /too large/i);
  assert.equal(cancelled, true);
  assert.deepEqual(queryTypes, ["A"]);
});

test("rejects private trusted DoH answers before media transport", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  const resolver = mediaModule.createDefaultResolver({
    lookup: async () => [{ address: "198.18.0.81", family: 4 }],
    fetchImpl: async (url) => new Response(JSON.stringify(url.searchParams.get("type") === "A"
      ? { Status: 0, TC: false, Answer: [{ name: "cdn.example.", type: 1, TTL: 60, data: "10.0.0.7" }] }
      : { Status: 0, TC: false, Authority: [] }), {
      status: 200, headers: { "content-type": "application/dns-json" }
    })
  });
  await assert.rejects(downloadCandidateImage({ ...options(paths), resolver,
    transport: async () => { contacts++; return response(clearBytes); }
  }), /public.*address/i);
  assert.equal(contacts, 0);
});

test("rejects reserved IPv4 and IPv6 DNS answers before contact", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  for (const address of ["192.0.2.1", "198.51.100.2", "203.0.113.3", "2001:db8::1", "2001:2::1", "fe80::1"]) {
    await assert.rejects(downloadCandidateImage({ ...options(paths),
      resolver: async () => [{ address, family: address.includes(":") ? 6 : 4 }],
      transport: async () => { contacts++; return response(clearBytes); }
    }), /public.*address/i);
  }
  assert.equal(contacts, 0);
});

test("validates every manual redirect before contacting its target", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  await assert.rejects(downloadCandidateImage({ ...options(paths),
    mediaPolicy: [...options(paths).mediaPolicy, { host: "private.example", pathPrefix: "/" }],
    resolver: async (hostname) => hostname === "private.example"
      ? [{ address: "127.0.0.1", family: 4 }] : publicResolution(),
    transport: async () => {
      contacts++;
      return new Response(null, { status: 302, headers: { location: "https://private.example/image.jpg" } });
    }
  }), /public.*address/i);
  assert.equal(contacts, 1);
});

test("rejects unknown, lookalike, and out-of-policy media URLs before contact", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  for (const url of [
    "https://cdn.example.evil.test/product.bin",
    "https://unknown.example/product.bin",
    "https://cdn.example-outside.test/product.bin"
  ]) {
    await assert.rejects(downloadCandidateImage({ ...options(paths), url,
      imageEvidence: { productUrl: "https://shop.example/products/product", sourceUrl: url },
      transport: async () => { contacts++; return response(clearBytes); }
    }), /media|policy|allowlist|host|path/i);
  }
  await assert.rejects(downloadCandidateImage({ ...options(paths), url: "https://cdn.example/outside/product.bin",
    mediaPolicy: [{ host: "cdn.example", pathPrefix: "/s/files/" }],
    imageEvidence: { productUrl: "https://shop.example/products/product", sourceUrl: "https://cdn.example/outside/product.bin" },
    transport: async () => { contacts++; return response(clearBytes); }
  }), /media|policy|allowlist|path/i);
  assert.equal(contacts, 0);
});

test("audits a redirect policy rejection without contacting or recording secrets for the forbidden target", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  const audit = [];
  await assert.rejects(downloadCandidateImage({ ...options(paths),
    url: "https://cdn.example/s/files/product.bin?token=initial-secret",
    imageEvidence: { productUrl: "https://shop.example/products/product", sourceUrl: "https://cdn.example/s/files/product.bin?token=initial-secret" },
    mediaPolicy: [{ host: "cdn.example", pathPrefix: "/s/files/" }],
    onAudit: (event) => audit.push(event),
    transport: async () => {
      contacts++;
      return new Response(null, { status: 302, headers: { location: "https://forbidden.example/image.jpg?key=redirect-secret" } });
    }
  }), /media|policy|allowlist|host/i);
  assert.equal(contacts, 1);
  assert.deepEqual(audit, [
    { phase: "attempt", host: "cdn.example", path: "/s/files/product.bin" },
    { phase: "response", host: "cdn.example", path: "/s/files/product.bin", status: 302 },
    { phase: "rejected", host: "forbidden.example", path: "/image.jpg", reason: "media-policy" }
  ]);
  assert.equal(JSON.stringify(audit).includes("secret"), false);
});

test("bounds redirect hops", async (t) => {
  const paths = await sandbox(t);
  let contacts = 0;
  await assert.rejects(downloadCandidateImage({ ...options(paths), maxRedirects: 2,
    transport: async ({ url }) => {
      contacts++;
      return new Response(null, { status: 302, headers: { location: new URL(`/hop-${contacts}`, url) } });
    }
  }), /too many redirects/i);
  assert.equal(contacts, 3);
});

test("timeout aborts stalled headers and stalled bodies and cleans partial files", async (t) => {
  const paths = await sandbox(t);
  let headerAborted = false;
  await assert.rejects(downloadCandidateImage({ ...options(paths), timeoutMs: 10,
    transport: async ({ signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => {
      headerAborted = true; reject(signal.reason);
    }))
  }), /timed out/i);
  assert.equal(headerAborted, true);
  let bodyCancelled = false;
  await assert.rejects(downloadCandidateImage({ ...options(paths), timeoutMs: 10,
    transport: async () => response(new ReadableStream({ start(controller) {
      controller.enqueue(clearBytes.subarray(0, 20));
    }, cancel() { bodyCancelled = true; } }))
  }), /timed out/i);
  assert.equal(bodyCancelled, true);
  assert.deepEqual(await readdir(path.join(paths.candidateRoot, paths.destination)), []);
});

test("rejects traversal, absolute production destinations, and junction ancestors", async (t) => {
  const paths = await sandbox(t);
  const production = path.join(paths.parent, "production");
  await import("node:fs/promises").then(({ mkdir }) => mkdir(production));
  for (const destination of ["../production", production]) {
    await assert.rejects(downloadCandidateImage({ ...options(paths), destination }), /relative|candidate root|contain/i);
  }
  const outside = path.join(paths.parent, "outside");
  await import("node:fs/promises").then(({ mkdir }) => mkdir(outside));
  const junction = path.join(paths.candidateRoot, "junction");
  await symlink(outside, junction, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(downloadCandidateImage({ ...options(paths), destination: "junction/nested" }), /symbolic link|junction|reparse/i);
  assert.equal((await lstat(junction)).isSymbolicLink(), true);
});

test("rejects a candidate root beneath a junction ancestor", async (t) => {
  const paths = await sandbox(t);
  const outside = path.join(paths.parent, "outside-root");
  await import("node:fs/promises").then(({ mkdir }) => mkdir(path.join(outside, "candidates"), { recursive: true }));
  const junction = path.join(paths.parent, "root-junction");
  await symlink(outside, junction, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(downloadCandidateImage({ ...options(paths), candidateRoot: path.join(junction, "candidates") }),
    /ancestor.*symbolic link|junction|reparse/i);
});

test("loops on partial writes and verifies the stored temporary bytes", async (t) => {
  const paths = await sandbox(t);
  let writes = 0;
  const writerFactory = async (file) => {
    const handle = await open(file, "wx");
    return { sync: () => handle.sync(), close: () => handle.close(),
      write: async (bytes, offset, length) => { writes++; return handle.write(bytes, offset, Math.min(length, 7)); } };
  };
  const result = await downloadCandidateImage({ ...options(paths), timeoutMs: 10_000, writerFactory });
  assert.ok(writes > 1);
  assert.deepEqual(await readFile(result.candidatePath), clearBytes);
});

test("fully decodes corrupt image bytes and cleans them up", async (t) => {
  const paths = await sandbox(t);
  const corrupt = clearBytes.subarray(0, Math.floor(clearBytes.length / 2));
  await assert.rejects(downloadCandidateImage(options(paths, corrupt)), /decode|corrupt|image/i);
  assert.deepEqual(await readdir(path.join(paths.candidateRoot, paths.destination)), []);
});

test("publishes concurrent identical downloads without replacement", async (t) => {
  const paths = await sandbox(t);
  const run = (url) => downloadCandidateImage({ ...options(paths), url,
    imageEvidence: { productUrl: "https://shop.example/products/product", sourceUrl: url } });
  const [first, second] = await Promise.all([run("https://cdn.example/a"), run("https://cdn.example/b")]);
  assert.equal(first.candidatePath, second.candidatePath);
  assert.deepEqual(await readFile(first.candidatePath), clearBytes);
  assert.deepEqual((await readdir(path.dirname(first.candidatePath))).filter((name) => !name.startsWith(".")), [path.basename(first.candidatePath)]);
});

test("rejects a pre-planted hash-name symlink or junction without touching its target", async (t) => {
  const paths = await sandbox(t);
  const directory = path.join(paths.candidateRoot, paths.destination);
  await mkdir(directory);
  const outside = path.join(paths.parent, "reviewed");
  await mkdir(outside);
  const marker = path.join(outside, "marker.jpg");
  await writeFile(marker, clearBytes);
  const hash = createHash("sha256").update(clearBytes).digest("hex");
  const planted = path.join(directory, `${hash}.jpg`);
  await symlink(outside, planted, process.platform === "win32" ? "junction" : "dir");
  await assert.rejects(downloadCandidateImage(options(paths)), /regular.*file|symbolic link|reparse/i);
  assert.deepEqual(await readFile(marker), clearBytes);
  assert.equal((await lstat(planted)).isSymbolicLink(), true);
});

test("cancels non-success response bodies before rejecting", async (t) => {
  const paths = await sandbox(t);
  let cancelled = false;
  const body = new ReadableStream({ cancel() { cancelled = true; } });
  await assert.rejects(downloadCandidateImage({ ...options(paths), transport: async () => response(body, { status: 503 }) }), /HTTP 503/);
  assert.equal(cancelled, true);
});

test("rejects multi-page images and removes candidate residue", async (t) => {
  const paths = await sandbox(t);
  const pixels = Buffer.alloc(2 * 4 * 4);
  for (let offset = 0; offset < 16; offset += 4) pixels.set([255, 0, 0, 255], offset);
  for (let offset = 16; offset < 32; offset += 4) pixels.set([0, 0, 255, 255], offset);
  const animated = await sharp(pixels, { raw: { width: 2, height: 4, channels: 4, pageHeight: 2 } })
    .gif({ loop: 0, delay: [100, 100] }).toBuffer();
  assert.ok((await sharp(animated, { animated: true }).metadata()).pages > 1);
  await assert.rejects(downloadCandidateImage(options(paths, animated)), /multi-page|animated/i);
  assert.deepEqual(await readdir(path.join(paths.candidateRoot, paths.destination)), []);
});

test("bounds declared and streamed bytes and cancels overflow", async (t) => {
  const paths = await sandbox(t);
  let cancelled = false;
  const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(6)); }, cancel() { cancelled = true; } });
  await assert.rejects(downloadCandidateImage({ ...options(paths), maxBytes: 5, transport: async () => response(body) }), /too large/i);
  assert.equal(cancelled, true);
  await assert.rejects(downloadCandidateImage({ ...options(paths), maxBytes: 5,
    transport: async () => response(tinyBytes, { headers: { "content-length": "999" } }) }), /too large/i);
  assert.deepEqual(await readdir(path.join(paths.candidateRoot, paths.destination)), []);
});
