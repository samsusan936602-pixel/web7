import { createHash } from "node:crypto";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const MIME_BY_EXTENSION = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

async function inspectImage(buffer) {
  const metadata = await sharp(buffer, { failOn: "error" }).metadata();
  await sharp(buffer, { failOn: "error" }).raw().toBuffer();
  const mimeType = metadata.format === "jpeg" ? "image/jpeg" : metadata.format === "png" ? "image/png" : metadata.format === "webp" ? "image/webp" : null;
  if (!mimeType || !metadata.width || !metadata.height) throw new Error("unsupported decoded image format");
  return { mimeType, width: metadata.width, height: metadata.height };
}

export async function validateImageManifest(products, { rootDir = process.cwd(), approvedHandles } = {}) {
  const errors = [];
  const hashes = new Map();
  for (const product of products) {
    if (!product.handle) errors.push("product is missing handle");
    if (approvedHandles && !approvedHandles.has(product.handle)) errors.push(`${product.handle ?? "unknown"}: not in approved source scope`);
    if (!Array.isArray(product.images) || product.images.length < 3) errors.push(`${product.handle ?? "unknown"}: at least 3 images are required`);
    const productHashes = new Set();
    for (const [index, image] of (product.images ?? []).entries()) {
      const label = `${product.handle ?? "unknown"} image ${index + 1}`;
      for (const field of ["localPath", "width", "height", "mimeType", "sha256", "sourceUrl", "sourceProductUrl", "assetPortalUrl", "rightsBasis", "rightsEvidencePath", "rightsScope", "retrievedAt", "alt", "visualReview"]) {
        if (image[field] === undefined || image[field] === null || image[field] === "") errors.push(`${label}: missing provenance field ${field}`);
      }
      for (const field of ["sourceUrl", "sourceProductUrl", "assetPortalUrl"]) {
        try { if (new URL(image[field]).protocol !== "https:") throw new Error(); } catch { errors.push(`${label}: ${field} must be a valid HTTPS URL`); }
      }
      if (!['supplier-authorized', 'manufacturer-authorized', 'licensed-library', 'merchant-owned'].includes(image.rightsBasis)) errors.push(`${label}: unsupported rightsBasis`);
      if (typeof image.rightsScope !== "string" || image.rightsScope.length < 20) errors.push(`${label}: rightsScope is not meaningful`);
      if (typeof image.visualReview !== "string" || !image.visualReview.startsWith("passed")) errors.push(`${label}: visualReview is not passed`);
      if (typeof image.alt !== "string" || image.alt.length < 10) errors.push(`${label}: alt text is not descriptive`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(image.retrievedAt ?? "")) errors.push(`${label}: retrievedAt must be an ISO date`);
      if (image.rightsEvidencePath) {
        try { await access(path.resolve(rootDir, image.rightsEvidencePath)); } catch { errors.push(`${label}: rights evidence file is missing`); }
      }
      if (!image.localPath) continue;
      let buffer;
      try { buffer = await readFile(path.resolve(rootDir, image.localPath)); }
      catch { errors.push(`${label}: file is missing (${image.localPath})`); continue; }
      let actual;
      try { actual = await inspectImage(buffer); }
      catch (error) { errors.push(`${label}: does not fully decode (${error.message})`); continue; }
      const extensionMime = MIME_BY_EXTENSION[path.extname(image.localPath).toLowerCase()];
      if (!extensionMime || extensionMime !== actual.mimeType || image.mimeType !== actual.mimeType) errors.push(`${label}: MIME and extension disagree`);
      if (image.width !== actual.width || image.height !== actual.height) errors.push(`${label}: recorded dimensions do not match decoded dimensions`);
      if (Math.max(actual.width, actual.height) < 1600) errors.push(`${label}: longest side is below 1600 px`);
      const hash = createHash("sha256").update(buffer).digest("hex");
      if (image.sha256 !== hash) errors.push(`${label}: SHA-256 does not match file`);
      const prior = hashes.get(hash);
      if (prior) {
        const note = image.sharedAssetNote;
        const validNote = note && typeof note === "object" && typeof note.reason === "string" && note.reason.length >= 10 && ["within-product", "cross-product"].includes(note.scope);
        if (!validNote) errors.push(`${label}: duplicate SHA-256 without structured shared-asset note`);
        if (prior.handle !== product.handle && (!validNote || note.scope !== "cross-product" || note.genericAsset !== true)) errors.push(`${label}: cross-product duplicate must be marked genericAsset with cross-product scope`);
      } else hashes.set(hash, { handle: product.handle, localPath: image.localPath });
      productHashes.add(hash);
    }
    if (productHashes.size < 3) errors.push(`${product.handle ?? "unknown"}: at least 3 distinct decoded images are required`);
  }
  return { ok: errors.length === 0, errors, productCount: products.length, imageCount: products.reduce((sum, product) => sum + (product.images?.length ?? 0), 0) };
}

async function main() {
  const rootDir = process.cwd();
  const manifestPath = process.argv[2] ?? "data/catalog/raw/fwp-image-inspection-manifest-2026-07-11.json";
  let manifest;
  try { manifest = JSON.parse(await readFile(path.resolve(rootDir, manifestPath), "utf8")); }
  catch (error) { console.error(`FAIL unable to read manifest: ${error.message}`); process.exitCode = 1; return; }
  const candidates = JSON.parse(await readFile(path.resolve(rootDir, "data/catalog/raw/ferris-wheel-press-candidates-2026-07-11.json"), "utf8"));
  const approvedHandles = new Set(candidates.candidates.filter((candidate) => candidate.status === "approved" && candidate.category === "Desk Writing").map((candidate) => candidate.handle));
  const represented = new Set([...(manifest.products ?? []).map((product) => product.handle), ...(manifest.blockedProducts ?? []).map((product) => product.handle)]);
  for (const handle of approvedHandles) if (!represented.has(handle)) { console.error(`FAIL ${handle}: approved source is neither accepted nor explicitly blocked`); process.exitCode = 1; return; }
  for (const blocked of manifest.blockedProducts ?? []) {
    if (!approvedHandles.has(blocked.handle) || blocked.status !== "blocked" || typeof blocked.reason !== "string" || blocked.reason.length < 30) { console.error(`FAIL ${blocked.handle}: invalid blocked-product disposition`); process.exitCode = 1; return; }
  }
  const result = await validateImageManifest(manifest.products, { rootDir, approvedHandles });
  const recordedFiles = new Set((manifest.products ?? []).flatMap((product) => product.images.map((image) => path.normalize(image.localPath))));
  const productRoot = path.resolve(rootDir, "public/products");
  const diskFiles = (await readdir(productRoot, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile()).map((entry) => path.normalize(path.relative(rootDir, path.join(entry.parentPath, entry.name))));
  for (const file of diskFiles) if (!recordedFiles.has(file)) result.errors.push(`orphan product asset is not in reviewed manifest: ${file}`);
  result.ok = result.errors.length === 0;
  if (!result.ok) { for (const error of result.errors) console.error(`FAIL ${error}`); process.exitCode = 1; return; }
  console.log(`PASS products=${result.productCount} images=${result.imageCount} missing-provenance=0 duplicate-hashes=0 below-1600=0`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
