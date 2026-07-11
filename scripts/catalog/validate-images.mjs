import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MIME_BY_EXTENSION = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

function inspectImage(buffer) {
  if (buffer.length >= 24 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { mimeType: "image/png", width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    const type = buffer.toString("ascii", 12, 16);
    if (type === "VP8X" && buffer.length >= 30) {
      return { mimeType: "image/webp", width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3) };
    }
    throw new Error("unsupported WebP encoding");
  }
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 8 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue; }
      const marker = buffer[offset + 1];
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { mimeType: "image/jpeg", height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
      }
      if (marker === 0xd8 || marker === 0xd9) { offset += 2; continue; }
      const length = buffer.readUInt16BE(offset + 2);
      if (length < 2) break;
      offset += 2 + length;
    }
    throw new Error("JPEG dimensions not found");
  }
  throw new Error("file does not decode as JPEG, PNG, or WebP");
}

export async function validateImageManifest(products, { rootDir = process.cwd() } = {}) {
  const errors = [];
  const hashes = new Map();
  for (const product of products) {
    if (!product.handle) errors.push("product is missing handle");
    if (!Array.isArray(product.images) || product.images.length < 3) errors.push(`${product.handle ?? "unknown"}: at least 3 images are required`);
    for (const [index, image] of (product.images ?? []).entries()) {
      const label = `${product.handle ?? "unknown"} image ${index + 1}`;
      for (const field of ["localPath", "width", "height", "mimeType", "sha256", "sourceUrl", "sourceProductUrl", "rightsBasis", "retrievedAt", "alt"]) {
        if (image[field] === undefined || image[field] === null || image[field] === "") errors.push(`${label}: missing provenance field ${field}`);
      }
      if (!image.localPath) continue;
      let buffer;
      try { buffer = await readFile(path.resolve(rootDir, image.localPath)); }
      catch { errors.push(`${label}: file is missing (${image.localPath})`); continue; }
      let actual;
      try { actual = inspectImage(buffer); }
      catch (error) { errors.push(`${label}: ${error.message}`); continue; }
      const extensionMime = MIME_BY_EXTENSION[path.extname(image.localPath).toLowerCase()];
      if (!extensionMime || extensionMime !== actual.mimeType || image.mimeType !== actual.mimeType) errors.push(`${label}: MIME and extension disagree`);
      if (image.width !== actual.width || image.height !== actual.height) errors.push(`${label}: recorded dimensions do not match decoded dimensions`);
      if (Math.max(actual.width, actual.height) < 1600) errors.push(`${label}: longest side is below 1600 px`);
      const hash = createHash("sha256").update(buffer).digest("hex");
      if (image.sha256 !== hash) errors.push(`${label}: SHA-256 does not match file`);
      const prior = hashes.get(hash);
      if (prior && prior.handle !== product.handle && !image.sharedAssetNote) errors.push(`${label}: duplicate SHA-256 across products without shared-asset note`);
      else hashes.set(hash, { handle: product.handle, localPath: image.localPath });
    }
  }
  return { ok: errors.length === 0, errors, productCount: products.length, imageCount: products.reduce((sum, product) => sum + (product.images?.length ?? 0), 0) };
}

async function main() {
  const rootDir = process.cwd();
  const manifestPath = process.argv[2] ?? "data/catalog/raw/fwp-image-inspection-manifest-2026-07-11.json";
  let products;
  try { products = JSON.parse(await readFile(path.resolve(rootDir, manifestPath), "utf8")).products; }
  catch (error) { console.error(`FAIL unable to read manifest: ${error.message}`); process.exitCode = 1; return; }
  const result = await validateImageManifest(products, { rootDir });
  if (!result.ok) { for (const error of result.errors) console.error(`FAIL ${error}`); process.exitCode = 1; return; }
  console.log(`PASS products=${result.productCount} images=${result.imageCount} missing-provenance=0 duplicate-hashes=0 below-1600=0`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
