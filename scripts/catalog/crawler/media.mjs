import { createHash, randomUUID } from "node:crypto";
import { access, lstat, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const LONGEST_EDGE_MINIMUM = 1_600;
const FORMATS = new Map([
  ["jpeg", { mime: "image/jpeg", extension: "jpg" }],
  ["png", { mime: "image/png", extension: "png" }],
  ["webp", { mime: "image/webp", extension: "webp" }],
  ["gif", { mime: "image/gif", extension: "gif" }],
  ["avif", { mime: "image/avif", extension: "avif" }],
  ["tiff", { mime: "image/tiff", extension: "tif" }]
]);

function validateUrl(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { throw new TypeError("Image URL must be a valid public HTTP(S) URL"); }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new TypeError("Image URL must be a public HTTP(S) URL");
  }
  if (url.username || url.password) throw new TypeError("Image URL must not contain credentials");
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const octets = hostname.split(".").map(Number);
  const privateIpv4 = octets.length === 4 && octets.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)
    && (octets[0] === 0 || octets[0] === 10 || octets[0] === 127 || octets[0] >= 224
      || (octets[0] === 169 && octets[1] === 254)
      || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
      || (octets[0] === 192 && octets[1] === 168));
  const privateIpv6 = hostname === "::" || hostname === "::1" || hostname.startsWith("fc")
    || hostname.startsWith("fd") || /^fe[89ab]/.test(hostname);
  if (hostname === "localhost" || hostname.endsWith(".localhost") || privateIpv4 || privateIpv6) {
    throw new TypeError("Image URL must use a public HTTP(S) host");
  }
  return url;
}

function positiveInteger(value, name) {
  if (!Number.isInteger(value) || value < 1) throw new RangeError(`${name} must be a positive integer`);
}

async function prepareRoot(destination) {
  if (typeof destination !== "string" || destination.length === 0 || destination.includes("\0")) {
    throw new TypeError("destination must be a candidate directory path");
  }
  const root = path.resolve(destination);
  await mkdir(root, { recursive: true });
  const stats = await lstat(root);
  if (stats.isSymbolicLink()) throw new Error("Candidate destination must not be a symbolic link");
  if (!stats.isDirectory()) throw new Error("Candidate destination must be a directory");
  return root;
}

async function exists(file) {
  try { await access(file); return true; } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

export async function downloadCandidateImage({
  url: rawUrl, destination, fetchImpl = fetch, minWidth = 1, minHeight = 1, maxBytes = DEFAULT_MAX_BYTES
}) {
  const url = validateUrl(rawUrl);
  positiveInteger(minWidth, "minWidth");
  positiveInteger(minHeight, "minHeight");
  positiveInteger(maxBytes, "maxBytes");
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl must be a function");

  const root = await prepareRoot(destination);
  const temporaryPath = path.join(root, `.download-${randomUUID()}.tmp`);
  if (path.dirname(temporaryPath) !== root) throw new Error("Unsafe candidate destination");
  let handle;
  let reader;
  let response;
  try {
    response = await fetchImpl(url.href, { redirect: "follow" });
    if (!response?.ok) throw new Error(`Image request failed with HTTP ${response?.status ?? "unknown"}`);
    if (response.url) validateUrl(response.url);
    const declaredLength = Number(response.headers?.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      await response.body?.cancel("Image response is too large");
      throw new Error("Image response is too large");
    }
    if (!response.body) throw new Error("Image response has no body");

    handle = await open(temporaryPath, "wx");
    reader = response.body.getReader();
    const hash = createHash("sha256");
    let byteSize = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      byteSize += value.byteLength;
      if (byteSize > maxBytes) {
        await reader.cancel("Image response is too large");
        reader = undefined;
        throw new Error("Image response is too large");
      }
      hash.update(value);
      await handle.write(value);
    }
    reader.releaseLock();
    reader = undefined;
    await handle.sync();
    await handle.close();
    handle = undefined;

    let metadata;
    try {
      metadata = await sharp(temporaryPath, { limitInputPixels: 100_000_000, sequentialRead: true }).metadata();
    } catch (error) {
      throw new Error(`Response is not a supported image: ${error.message}`);
    }
    const detected = FORMATS.get(metadata.format);
    if (!detected || !metadata.width || !metadata.height) throw new Error("Response is not a supported raster image");

    const sha256 = hash.digest("hex");
    const finalPath = path.join(root, `${sha256}.${detected.extension}`);
    if (path.dirname(finalPath) !== root) throw new Error("Unsafe candidate path");
    if (await exists(finalPath)) {
      const storedHash = createHash("sha256").update(await readFile(finalPath)).digest("hex");
      if (storedHash !== sha256) throw new Error("Existing candidate does not match its content hash");
      await rm(temporaryPath, { force: true });
    } else {
      await rename(temporaryPath, finalPath);
    }

    const warnings = [];
    if (Math.max(metadata.width, metadata.height) < LONGEST_EDGE_MINIMUM) {
      warnings.push(`Longest edge is below ${LONGEST_EDGE_MINIMUM}px`);
    }
    if (metadata.width < minWidth) warnings.push(`Width is below ${minWidth}px`);
    if (metadata.height < minHeight) warnings.push(`Height is below ${minHeight}px`);
    return {
      mime: detected.mime,
      bytes: byteSize,
      width: metadata.width,
      height: metadata.height,
      sha256,
      candidatePath: finalPath,
      status: warnings.length === 0 ? "eligible" : "blocked",
      warnings
    };
  } finally {
    if (reader) {
      try { await reader.cancel("Candidate download failed"); } catch {}
      try { reader.releaseLock(); } catch {}
    }
    if (handle) await handle.close().catch(() => {});
    await rm(temporaryPath, { force: true }).catch(() => {});
  }
}
