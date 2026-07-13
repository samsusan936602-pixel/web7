import { createHash, randomUUID } from "node:crypto";
import { access, lstat, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import path from "node:path";

import sharp from "sharp";

const LICENSE_URLS = new Map([
  ["cc0-1.0", "https://creativecommons.org/publicdomain/zero/1.0/"],
  ["cc-by-4.0", "https://creativecommons.org/licenses/by/4.0/"],
  ["cc-by-sa-4.0", "https://creativecommons.org/licenses/by-sa/4.0/"],
]);
const FORMATS = new Map([
  ["jpeg", { mimeType: "image/jpeg", extension: "jpg" }],
  ["png", { mimeType: "image/png", extension: "png" }],
  ["webp", { mimeType: "image/webp", extension: "webp" }],
]);
const MIME_BY_EXTENSION = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
]);
const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_BYTES = 25 * 1024 * 1024;
const MIN_LONGEST_EDGE = 1600;

function text(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function httpsUrl(value) {
  if (!text(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative === "" || (
    relative !== ".."
    && !relative.startsWith(".." + path.sep)
    && !path.isAbsolute(relative)
  );
}

function conceptRoot(rootDir) {
  return path.resolve(rootDir, "public", "products", "local-concepts");
}

function resolveLocalPath(rootDir, localPath) {
  const root = conceptRoot(rootDir);
  if (!text(localPath) || path.isAbsolute(localPath) || localPath.includes("\\") || localPath.includes("\0")) {
    throw new Error("localPath must remain under public/products/local-concepts");
  }
  const parts = localPath.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("localPath must remain under public/products/local-concepts");
  }
  const absolute = path.resolve(rootDir, ...parts);
  if (!contained(root, absolute) || absolute === root) {
    throw new Error("localPath must remain under public/products/local-concepts");
  }
  return { root, absolute };
}

async function rejectSymlinkAncestors(rootDir, target) {
  const root = path.resolve(rootDir);
  let cursor = path.parse(root).root;
  for (const segment of root.slice(path.parse(root).root.length).split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, segment);
    const stat = await lstat(cursor);
    if (stat.isSymbolicLink()) throw new Error("concept media path contains a symbolic link or junction");
  }
  const relative = path.relative(root, target);
  cursor = root;
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, segment);
    try {
      const stat = await lstat(cursor);
      if (stat.isSymbolicLink()) throw new Error("concept media path contains a symbolic link or junction");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      return;
    }
  }
}

async function decodeImage(bytes) {
  const image = sharp(bytes, {
    limitInputPixels: 40_000_000,
    sequentialRead: true,
    failOn: "warning",
  });
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) > 1) throw new Error("animated or multi-page images are not supported");
  await sharp(bytes, {
    limitInputPixels: 40_000_000,
    sequentialRead: true,
    failOn: "warning",
  }).raw().toBuffer();
  const format = FORMATS.get(metadata.format);
  if (!format || !metadata.width || !metadata.height) throw new Error("unsupported raster image");
  return {
    ...format,
    width: metadata.width,
    height: metadata.height,
  };
}

export function isCommercialReuseLicense(record) {
  return Boolean(record && LICENSE_URLS.get(record.licenseId) === record.licenseUrl);
}

function validateFields(record, index, errors) {
  const at = "images[" + index + "]";
  for (const field of ["id", "productHandle", "sourceUrl", "sourcePageUrl", "licenseId", "licenseUrl", "retrievedAt", "localPath", "src", "alt"]) {
    if (!text(record?.[field])) errors.push(at + "." + field + " is required");
  }
  if (!SEGMENT.test(record?.id ?? "")) errors.push(at + ".id must be lowercase kebab-case");
  if (!SEGMENT.test(record?.productHandle ?? "")) errors.push(at + ".productHandle must be lowercase kebab-case");
  if (!httpsUrl(record?.sourceUrl)) errors.push(at + ".sourceUrl must be a valid HTTPS URL");
  if (!httpsUrl(record?.sourcePageUrl)) errors.push(at + ".sourcePageUrl must be a valid HTTPS URL");
  if (!isCommercialReuseLicense(record)) errors.push(at + " must record an explicit commercial-reuse licence");
  if (record?.licenseChecked !== true) errors.push(at + ".licenseChecked must be true");
  if (record?.watermark !== false) errors.push(at + ".watermark must be false after visual review");
  if (record?.branded !== false) errors.push(at + ".branded must be false after visual review");
  if (record?.visualReview !== "passed") errors.push(at + ".visualReview must be passed");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(record?.retrievedAt ?? "")) errors.push(at + ".retrievedAt must be an ISO date");
  if (text(record?.localPath)) {
    const expectedSrc = "/" + record.localPath.replace(/^public\//, "");
    if (record.src !== expectedSrc) errors.push(at + ".src must match localPath");
  }
  if (!text(record?.alt) || record.alt.length < 10) errors.push(at + ".alt must be descriptive");
}

export async function validateConceptMedia(manifest, { rootDir = process.cwd() } = {}) {
  const errors = [];
  if (!Array.isArray(manifest)) return { ok: false, errors: ["concept image manifest must be an array"], records: 0 };
  const ids = new Set();
  const hashes = new Map();

  for (const [index, record] of manifest.entries()) {
    const at = "images[" + index + "]";
    validateFields(record, index, errors);
    if (ids.has(record?.id)) errors.push(at + ".id duplicate image id: " + record.id);
    ids.add(record?.id);
    let resolved;
    try {
      resolved = resolveLocalPath(rootDir, record?.localPath);
      await rejectSymlinkAncestors(rootDir, resolved.absolute);
    } catch (error) {
      errors.push(at + ".localPath " + error.message);
      continue;
    }
    let bytes;
    try {
      bytes = await readFile(resolved.absolute);
    } catch {
      errors.push(at + ".localPath file is missing");
      continue;
    }
    let actual;
    try {
      actual = await decodeImage(bytes);
    } catch (error) {
      errors.push(at + " failed full image decode: " + error.message);
      continue;
    }
    const extensionMime = MIME_BY_EXTENSION.get(path.extname(record.localPath).toLowerCase());
    if (!extensionMime || extensionMime !== actual.mimeType || record.mimeType !== actual.mimeType) {
      errors.push(at + " MIME type and extension do not match decoded image");
    }
    if (record.width !== actual.width || record.height !== actual.height) {
      errors.push(at + " recorded dimensions do not match decoded dimensions");
    }
    if (Math.max(actual.width, actual.height) < MIN_LONGEST_EDGE) {
      errors.push(at + " longest edge is below 1600 px");
    }
    const hash = sha256(bytes);
    if (record.sha256 !== hash) errors.push(at + " SHA-256 does not match local bytes");
    if (hashes.has(hash)) errors.push(at + " duplicate SHA-256 matches " + hashes.get(hash));
    else hashes.set(hash, record.id);
  }

  return { ok: errors.length === 0, errors, records: manifest.length };
}

async function atomicWrite(destination, bytes) {
  const directory = path.dirname(destination);
  await mkdir(directory, { recursive: true });
  const temporary = path.join(directory, "." + path.basename(destination) + ".download-" + randomUUID());
  let handle;
  try {
    try {
      await access(destination);
      throw new Error("concept media destination already exists");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    handle = await open(temporary, "wx");
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporary, destination);
  } finally {
    if (handle) await handle.close().catch(() => {});
    await rm(temporary, { force: true }).catch(() => {});
  }
}

export async function downloadLicensedMedia(records, {
  fetchImpl,
  rootDir = process.cwd(),
  delayMs = 750,
  allowedSourceHosts = new Set(),
  sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
} = {}) {
  if (!Array.isArray(records)) throw new TypeError("records must be an array");
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl must be a function");
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60_000) {
    throw new RangeError("delayMs must be from 0 to 60000");
  }
  if (!(allowedSourceHosts instanceof Set)) throw new TypeError("allowedSourceHosts must be a Set");
  const output = [];
  for (const [index, record] of records.entries()) {
    if (record.licenseChecked !== true) throw new Error(record.id + ": licence must be checked before download");
    if (!isCommercialReuseLicense(record)) throw new Error(record.id + ": commercial-reuse licence is invalid");
    if (record.watermark !== false) throw new Error(record.id + ": watermark review must pass before download");
    if (record.branded !== false) throw new Error(record.id + ": branded media is not eligible");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(record.retrievedAt ?? "") || !text(record.alt) || record.alt.length < 10 || record.visualReview !== "passed") {
      throw new Error(record.id + ": review metadata is incomplete");
    }
    if (!SEGMENT.test(record.id ?? "") || !SEGMENT.test(record.productHandle ?? "")) {
      throw new Error("record id and productHandle must be lowercase kebab-case");
    }
    if (!httpsUrl(record.sourceUrl) || !httpsUrl(record.sourcePageUrl)) {
      throw new Error(record.id + ": source URLs must be HTTPS");
    }
    if (!allowedSourceHosts.has(new URL(record.sourceUrl).hostname)) {
      throw new Error(record.id + ": source host is not allowlisted");
    }
    if (index > 0 && delayMs > 0) await sleep(delayMs);
    const response = await fetchImpl(record.sourceUrl, {
      redirect: "error",
      headers: { "user-agent": "SlowPaperLicensedMedia/1.0" },
    });
    if (!response?.ok) throw new Error(record.id + ": media request failed with HTTP " + (response?.status ?? "unknown"));
    const declared = Number(response.headers?.get("content-length"));
    if (Number.isFinite(declared) && declared > MAX_BYTES) throw new Error(record.id + ": media response is too large");
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_BYTES) throw new Error(record.id + ": media response is too large");
    const actual = await decodeImage(bytes);
    if (Math.max(actual.width, actual.height) < MIN_LONGEST_EDGE) {
      throw new Error(record.id + ": longest edge is below 1600 px");
    }
    const localPath = "public/products/local-concepts/" + record.productHandle + "/" + record.id + "." + actual.extension;
    const resolved = resolveLocalPath(rootDir, localPath);
    await rejectSymlinkAncestors(rootDir, resolved.absolute);
    await atomicWrite(resolved.absolute, bytes);
    output.push({
      ...record,
      localPath,
      src: "/" + localPath.replace(/^public\//, ""),
      width: actual.width,
      height: actual.height,
      mimeType: actual.mimeType,
      sha256: sha256(bytes),
    });
  }
  return output;
}
