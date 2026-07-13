import { createHash, randomUUID } from "node:crypto";
import { lookup as dnsLookup } from "node:dns/promises";
import { lstat, link, mkdir, open, realpath, rm } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import path from "node:path";
import { Readable } from "node:stream";

import sharp from "sharp";
import { resolveAllowedMediaUrl } from "./source-registry.mjs";

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const LONGEST_EDGE_MINIMUM = 1_600;
const FORMATS = new Map([
  ["jpeg", { mime: "image/jpeg", extension: "jpg" }], ["png", { mime: "image/png", extension: "png" }],
  ["webp", { mime: "image/webp", extension: "webp" }], ["gif", { mime: "image/gif", extension: "gif" }],
  ["avif", { mime: "image/avif", extension: "avif" }], ["tiff", { mime: "image/tiff", extension: "tif" }]
]);

function positiveInteger(value, name, maximum = Infinity) {
  if (!Number.isInteger(value) || value < 1 || value > maximum) {
    throw new RangeError(`${name} must be a positive integer${maximum < Infinity ? ` no greater than ${maximum}` : ""}`);
  }
}

function parsePublicUrl(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { throw new TypeError("Image URL must be a valid public HTTP(S) URL"); }
  if (!["http:", "https:"].includes(url.protocol)) throw new TypeError("Image URL must be a public HTTP(S) URL");
  if (url.username || url.password) throw new TypeError("Image URL must not contain credentials");
  return url;
}

function isPublicAddress(address) {
  const family = isIP(address);
  if (family === 4) {
    const [a, b, c] = address.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
      || (a === 192 && b === 0 && c === 0) || (a === 192 && b === 0 && c === 2)
      || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100)
      || (a === 203 && b === 0 && c === 113));
  }
  if (family === 6) {
    const normalized = address.toLowerCase();
    if (normalized.startsWith("::ffff:")) return isPublicAddress(normalized.slice(7));
    const first = Number.parseInt(normalized.split(":", 1)[0], 16);
    return first >= 0x2000 && first <= 0x3fff && !normalized.startsWith("2001:db8:")
      && !normalized.startsWith("2001:2:") && !normalized.startsWith("2001:10:");
  }
  return false;
}

function abortable(promise, signal) {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const aborted = () => reject(signal.reason);
    signal.addEventListener("abort", aborted, { once: true });
    Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener("abort", aborted));
  });
}

function isBenchmarkFakeAddress(address) {
  if (isIP(address) !== 4) return false;
  const [first, second] = address.split(".").map(Number);
  return first === 198 && (second === 18 || second === 19);
}

async function cancelResponseBody(response, reason) {
  try { await response?.body?.cancel(reason); } catch {}
}

async function readBoundedResponseText(response, maximumBytes, signal) {
  if (!response.body) throw new Error("Trusted DNS-over-HTTPS response has no body");
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  let cancelled = false;
  try {
    for (;;) {
      const read = reader.read();
      const { done, value } = signal ? await abortable(read, signal) : await read;
      if (done) break;
      if (!(value instanceof Uint8Array)) throw new Error("Trusted DNS-over-HTTPS response body is invalid");
      total += value.byteLength;
      if (total > maximumBytes) {
        cancelled = true;
        await reader.cancel("Trusted DNS-over-HTTPS response is too large");
        throw new Error("Trusted DNS-over-HTTPS response is too large");
      }
      chunks.push(Buffer.from(value));
    }
  } catch (error) {
    if (!cancelled) {
      try { await reader.cancel(error); } catch {}
    }
    throw error;
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, total).toString("utf8");
}

async function queryCloudflareDoh(hostname, type, fetchImpl, signal) {
  const url = new URL("https://cloudflare-dns.com/dns-query");
  url.searchParams.set("name", hostname);
  url.searchParams.set("type", type);
  const response = await fetchImpl(url, { headers: { accept: "application/dns-json" }, signal });
  if (!response?.ok || !String(response.headers?.get("content-type") ?? "").toLowerCase().startsWith("application/dns-json")) {
    await cancelResponseBody(response, "Trusted DNS-over-HTTPS request failed");
    throw new Error("Trusted DNS-over-HTTPS request failed");
  }
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > 64 * 1024) {
    await cancelResponseBody(response, "Trusted DNS-over-HTTPS response is too large");
    throw new Error("Trusted DNS-over-HTTPS response is too large");
  }
  const text = await readBoundedResponseText(response, 64 * 1024, signal);
  const payload = JSON.parse(text);
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || payload.Status !== 0 || payload.TC === true) {
    throw new Error("Trusted DNS-over-HTTPS response is invalid");
  }
  const answers = Array.isArray(payload.Answer) ? payload.Answer : [];
  const expectedType = type === "A" ? 1 : 28;
  const expectedFamily = type === "A" ? 4 : 6;
  return answers.flatMap((answer) => answer && typeof answer === "object" && !Array.isArray(answer) &&
    answer.type === expectedType && isIP(answer.data) === expectedFamily
    ? [{ address: answer.data, family: expectedFamily }] : []);
}

export function createDefaultResolver({ lookup = dnsLookup, fetchImpl = fetch } = {}) {
  if (typeof lookup !== "function" || typeof fetchImpl !== "function") throw new TypeError("DNS resolver dependencies must be functions");
  return async (hostname, { signal } = {}) => {
    const systemAnswers = await lookup(hostname, { all: true, verbatim: true });
    if (!Array.isArray(systemAnswers) || systemAnswers.length === 0 ||
        !systemAnswers.every(({ address }) => isBenchmarkFakeAddress(address))) return systemAnswers;
    const answers = [];
    for (const type of ["A", "AAAA"]) answers.push(...await queryCloudflareDoh(hostname, type, fetchImpl, signal));
    if (answers.length === 0) throw new Error("Trusted DNS-over-HTTPS returned no addresses");
    return answers;
  };
}

const defaultResolver = createDefaultResolver();

async function defaultTransport({ url, address, family, signal }) {
  const client = url.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.get(url, {
      signal,
      family,
      autoSelectFamily: false,
      lookup: (_hostname, options, callback) => options.all
        ? callback(null, [{ address, family }]) : callback(null, address, family),
      ...(url.protocol === "https:" ? { servername: url.hostname } : {})
    }, (incoming) => {
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (Array.isArray(value)) value.forEach((item) => headers.append(name, item));
        else if (value !== undefined) headers.set(name, value);
      }
      const body = [204, 205, 304].includes(incoming.statusCode) ? null : Readable.toWeb(incoming);
      resolve(new Response(body, { status: incoming.statusCode, headers }));
    });
    request.on("error", reject);
  });
}

async function resolvePublic(url, resolver, signal) {
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const literalFamily = isIP(hostname);
  const answers = literalFamily ? [{ address: hostname, family: literalFamily }]
    : await abortable(Promise.resolve(resolver(hostname, { signal })), signal);
  if (!Array.isArray(answers) || answers.length === 0) throw new Error("DNS returned no addresses");
  if (answers.some(({ address }) => !isPublicAddress(address))) throw new Error("DNS must resolve only to public addresses");
  const selected = answers[0];
  return { address: selected.address, family: Number(selected.family) || isIP(selected.address) };
}

function auditEvent(onAudit, phase, url, details = {}) {
  if (!onAudit) return;
  onAudit({ phase, host: url.hostname, path: url.pathname, ...details });
}

async function requestWithRedirects({ url, resolver, transport, signal, maxRedirects, mediaPolicy, onAudit }) {
  let current = url;
  for (let redirects = 0; ; redirects++) {
    try { current = resolveAllowedMediaUrl(current, mediaPolicy); }
    catch (error) {
      auditEvent(onAudit, "rejected", current, { reason: "media-policy" });
      throw error;
    }
    auditEvent(onAudit, "attempt", current);
    let response;
    try {
      const pinned = await resolvePublic(current, resolver, signal);
      response = await abortable(Promise.resolve(transport({ url: current, ...pinned, signal })), signal);
    } catch (error) {
      auditEvent(onAudit, "rejected", current, { reason: "network-safety" });
      throw error;
    }
    auditEvent(onAudit, "response", current, { status: response.status });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers?.get("location");
    await response.body?.cancel("Following validated redirect");
    if (!location) throw new Error(`Redirect ${response.status} has no location`);
    if (redirects >= maxRedirects) throw new Error("Too many redirects");
    current = parsePublicUrl(new URL(location, current).href);
  }
}

function contained(root, target) {
  const relative = path.relative(root, target);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

async function safeDestination(candidateRoot, destination) {
  if (typeof candidateRoot !== "string" || !candidateRoot || typeof destination !== "string" || !destination
      || path.isAbsolute(destination) || destination.includes("\0")) {
    throw new TypeError("candidateRoot must be trusted and destination must be a non-empty relative path");
  }
  const lexicalRoot = path.resolve(candidateRoot);
  await rejectSymlinkAncestors(lexicalRoot);
  const rootStats = await lstat(lexicalRoot);
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) throw new Error("Candidate root must be a real directory, not a symbolic link or junction");
  const root = await realpath(lexicalRoot);
  const components = destination.split(/[\\/]+/);
  if (components.some((component) => !component || component === "." || component === "..")) {
    throw new Error("Destination must remain contained in candidate root");
  }
  let cursor = root;
  for (const component of components) {
    cursor = path.join(cursor, component);
    if (!contained(root, cursor)) throw new Error("Destination must remain contained in candidate root");
    try { await mkdir(cursor); } catch (error) { if (error.code !== "EEXIST") throw error; }
    const stats = await lstat(cursor);
    if (!stats.isDirectory() || stats.isSymbolicLink()) throw new Error("Destination ancestor must not be a symbolic link or junction");
  }
  const resolved = await realpath(cursor);
  if (!contained(root, resolved)) throw new Error("Destination escapes candidate root");
  return { root, lexicalRoot, directory: resolved, components };
}

async function rejectSymlinkAncestors(target) {
  const parsed = path.parse(target);
  let cursor = parsed.root;
  for (const component of target.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, component);
    const stats = await lstat(cursor);
    if (stats.isSymbolicLink()) throw new Error("Candidate root ancestor must not be a symbolic link, junction, or reparse point");
  }
}

async function recheckDestination(root, lexicalRoot, components, expected) {
  await rejectSymlinkAncestors(lexicalRoot);
  let cursor = root;
  for (const component of components) {
    cursor = path.join(cursor, component);
    const stats = await lstat(cursor);
    if (!stats.isDirectory() || stats.isSymbolicLink()) throw new Error("Destination changed to a symbolic link or junction");
  }
  if (await realpath(cursor) !== expected || !contained(root, cursor)) throw new Error("Destination containment changed before publication");
}

async function writeAll(handle, bytes) {
  let offset = 0;
  while (offset < bytes.byteLength) {
    const { bytesWritten } = await handle.write(bytes, offset, bytes.byteLength - offset);
    if (!Number.isInteger(bytesWritten) || bytesWritten < 1) throw new Error("Candidate writer made no progress");
    offset += bytesWritten;
  }
}

async function hashFile(file) {
  const hash = createHash("sha256");
  let bytes = 0;
  const handle = await open(file, "r");
  try {
    const stats = await handle.stat();
    if (!stats.isFile()) throw new Error("Candidate hash entry must be a regular file");
    const buffer = Buffer.allocUnsafe(64 * 1024);
    while (true) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, bytes);
      if (bytesRead === 0) break;
      bytes += bytesRead;
      hash.update(buffer.subarray(0, bytesRead));
    }
    return { sha256: hash.digest("hex"), bytes };
  } finally { await handle.close(); }
}

async function validateWinner(file, root) {
  if (!contained(root, file)) throw new Error("Candidate hash entry escapes candidate root");
  const stats = await lstat(file);
  if (stats.isSymbolicLink() || !stats.isFile()) {
    throw new Error("Candidate hash entry must be a regular non-symbolic, non-reparse file");
  }
}

export async function downloadCandidateImage({
  url: rawUrl, productUrl: rawProductUrl, imageEvidence, candidateRoot, destination, resolver = defaultResolver, transport = defaultTransport,
  minWidth = 1, minHeight = 1, maxBytes = DEFAULT_MAX_BYTES, timeoutMs = 10_000, maxRedirects = 3,
  writerFactory = (file) => open(file, "wx"), mediaPolicy, onAudit
}) {
  const url = parsePublicUrl(rawUrl);
  const productUrl = parsePublicUrl(rawProductUrl);
  const plainEvidence = imageEvidence && typeof imageEvidence === "object" && !Array.isArray(imageEvidence) &&
    Object.getPrototypeOf(imageEvidence) === Object.prototype && Object.keys(imageEvidence).sort().join(",") === "productUrl,sourceUrl" &&
    ["productUrl", "sourceUrl"].every((key) => {
      const descriptor = Object.getOwnPropertyDescriptor(imageEvidence, key);
      return descriptor?.enumerable && "value" in descriptor;
    });
  if (!plainEvidence || imageEvidence.productUrl !== productUrl.href || imageEvidence.sourceUrl !== url.href) {
    throw new Error("Image evidence must match the canonical product page and exact source image URL");
  }
  positiveInteger(minWidth, "minWidth"); positiveInteger(minHeight, "minHeight"); positiveInteger(maxBytes, "maxBytes");
  positiveInteger(timeoutMs, "timeoutMs", 60_000);
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > 10) throw new RangeError("maxRedirects must be from 0 to 10");
  if (typeof resolver !== "function" || typeof transport !== "function" || typeof writerFactory !== "function" ||
      (onAudit !== undefined && typeof onAudit !== "function")) {
    throw new TypeError("resolver, transport, writerFactory, and optional onAudit must be functions");
  }
  const safe = await safeDestination(candidateRoot, destination);
  const temporaryPath = path.join(safe.directory, `.download-${randomUUID()}.tmp`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Image request timed out")), timeoutMs);
  let handle;
  let reader;
  try {
    const response = await requestWithRedirects({ url, resolver, transport, signal: controller.signal, maxRedirects, mediaPolicy, onAudit });
    if (!response?.ok) {
      await response?.body?.cancel("Image request was not successful");
      throw new Error(`Image request failed with HTTP ${response?.status ?? "unknown"}`);
    }
    const declaredLength = Number(response.headers?.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await response.body?.cancel("Image response is too large"); throw new Error("Image response is too large");
    }
    if (!response.body) throw new Error("Image response has no body");
    handle = await writerFactory(temporaryPath);
    reader = response.body.getReader();
    const responseHash = createHash("sha256");
    let byteSize = 0;
    while (true) {
      const { done, value } = await abortable(reader.read(), controller.signal);
      if (done) break;
      byteSize += value.byteLength;
      if (byteSize > maxBytes) { await reader.cancel("Image response is too large"); reader = undefined; throw new Error("Image response is too large"); }
      responseHash.update(value);
      await writeAll(handle, value);
    }
    reader.releaseLock(); reader = undefined;
    await handle.sync(); await handle.close(); handle = undefined;
    const sha256 = responseHash.digest("hex");
    const stored = await hashFile(temporaryPath);
    if (stored.bytes !== byteSize || stored.sha256 !== sha256) throw new Error("Stored candidate bytes do not match the response");

    let metadata;
    try {
      const image = sharp(temporaryPath, { limitInputPixels: 40_000_000, sequentialRead: true, failOn: "warning" });
      metadata = await image.metadata();
      if ((metadata.pages ?? 1) > 1) throw new Error("Animated or multi-page images are not eligible candidate evidence");
      await sharp(temporaryPath, { limitInputPixels: 40_000_000, sequentialRead: true, failOn: "warning" }).raw().toBuffer();
    } catch (error) { throw new Error(`Image failed full decode verification: ${error.message}`); }
    const detected = FORMATS.get(metadata.format);
    if (!detected || !metadata.width || !metadata.height) throw new Error("Response is not a supported raster image");
    await recheckDestination(safe.root, safe.lexicalRoot, safe.components, safe.directory);
    const finalPath = path.join(safe.directory, `${sha256}.${detected.extension}`);
    try { await link(temporaryPath, finalPath); } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await validateWinner(finalPath, safe.root);
      const winner = await hashFile(finalPath);
      if (winner.sha256 !== sha256 || winner.bytes !== byteSize) throw new Error("Existing candidate does not match its content hash");
    }
    await rm(temporaryPath, { force: true });
    const warnings = [];
    if (Math.max(metadata.width, metadata.height) < LONGEST_EDGE_MINIMUM) warnings.push(`Longest edge is below ${LONGEST_EDGE_MINIMUM}px`);
    if (metadata.width < minWidth) warnings.push(`Width is below ${minWidth}px`);
    if (metadata.height < minHeight) warnings.push(`Height is below ${minHeight}px`);
    return { mime: detected.mime, bytes: byteSize, width: metadata.width, height: metadata.height, sha256,
      candidatePath: finalPath, status: warnings.length ? "blocked" : "eligible", warnings };
  } finally {
    clearTimeout(timer);
    if (reader) { try { await reader.cancel("Candidate download failed"); } catch {} try { reader.releaseLock(); } catch {} }
    if (handle) await handle.close().catch(() => {});
    await rm(temporaryPath, { force: true }).catch(() => {});
  }
}
