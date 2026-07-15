import { createHash } from "node:crypto";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

import { validateConceptMedia } from "./concepts/media.mjs";
import { hasEligibleImageDimensions, hasOnlyUnverifiedCandidateImageFields, hasOnlyUnverifiedCatalogImageFields,
  isTrustedHumanReviewer, parseTrustedHumanReviewers } from "./image-review-policy.mjs";

const MIME_BY_EXTENSION = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
async function inspectImage(buffer) {
  const metadata = await sharp(buffer, { failOn: "error" }).metadata();
  await sharp(buffer, { failOn: "error" }).raw().toBuffer();
  const mimeType = metadata.format === "jpeg" ? "image/jpeg" : metadata.format === "png" ? "image/png" : metadata.format === "webp" ? "image/webp" : null;
  if (!mimeType || !metadata.width || !metadata.height) throw new Error("unsupported decoded image format");
  return { mimeType, width: metadata.width, height: metadata.height };
}

export async function validateImageManifest(products, { rootDir = process.cwd(), approvedHandles, approvedPortals, portalFileIds, portalSourceUrls,
  trustedHumanReviewers, unverifiedImageSchema = "candidate" } = {}) {
  const errors = [];
  const hashes = new Map();
  for (const product of products) {
    if (!product.handle) errors.push("product is missing handle");
    if (approvedHandles && !approvedHandles.has(product.handle)) errors.push(`${product.handle ?? "unknown"}: not in approved source scope`);
    if (!Array.isArray(product.images) || product.images.length < 3) errors.push(`${product.handle ?? "unknown"}: at least 3 images are required`);
    const productHashes = new Set();
    for (const [index, image] of (product.images ?? []).entries()) {
      const label = `${product.handle ?? "unknown"} image ${index + 1}`;
      const isUnverified = image.rightsBasis === "unverified";
      const reviewFields = ["visualReview", "semanticMatch", "watermark", "reviewType", "reviewer", "reviewedAt", "reviewReason"];
      const requiredFields = isUnverified
        ? ["localPath", "width", "height", "mimeType", "sha256", "sourceUrl", "sourceProductUrl", "rightsBasis", "rightsScope", "retrievedAt", "alt", ...reviewFields]
        : ["localPath", "width", "height", "mimeType", "sha256", "sourceUrl", "sourceProductUrl", "assetPortalUrl", "portalAllowlistPath", "rightsBasis", "rightsEvidencePath", "rightsScope", "retrievedAt", "alt", ...reviewFields];
      for (const field of requiredFields) {
        if (image[field] === undefined || image[field] === null || image[field] === "") errors.push(`${label}: missing provenance field ${field}`);
      }
      for (const field of isUnverified ? ["sourceUrl", "sourceProductUrl"] : ["sourceUrl", "sourceProductUrl", "assetPortalUrl"]) {
        try { if (new URL(image[field]).protocol !== "https:") throw new Error(); } catch { errors.push(`${label}: ${field} must be a valid HTTPS URL`); }
      }
      if (!['unverified', 'supplier-authorized', 'manufacturer-authorized', 'licensed-library', 'merchant-owned'].includes(image.rightsBasis)) errors.push(`${label}: unsupported rightsBasis`);
      const validUnverifiedShape = unverifiedImageSchema === "catalog"
        ? hasOnlyUnverifiedCatalogImageFields(image)
        : unverifiedImageSchema === "candidate" && hasOnlyUnverifiedCandidateImageFields(image);
      if (isUnverified && !validUnverifiedShape) {
        errors.push(`${label}: unverified image must not carry authorization-only rights fields`);
      }
      if (!hasEligibleImageDimensions(image)) errors.push(`${label}: recorded dimensions must be positive integers with longest side at least 1600 px`);
      if (typeof image.rightsScope !== "string" || image.rightsScope.length < 20) errors.push(`${label}: rightsScope is not meaningful`);
      if (image.visualReview !== "passed") errors.push(`${label}: visualReview must equal passed`);
      if (image.semanticMatch !== "exact-product") errors.push(`${label}: semanticMatch must be exact-product`);
      if (image.watermark !== false) errors.push(`${label}: watermark review must confirm no visible watermark`);
      if (image.reviewType !== "human") errors.push(`${label}: reviewType must equal human`);
      if (!isTrustedHumanReviewer(image.reviewer, trustedHumanReviewers)) errors.push(`${label}: reviewer must be a trusted human reviewer ID`);
      const reviewedAtTime = typeof image.reviewedAt === "string" ? Date.parse(image.reviewedAt) : Number.NaN;
      if (!Number.isFinite(reviewedAtTime) || new Date(reviewedAtTime).toISOString() !== image.reviewedAt) errors.push(`${label}: reviewedAt must be a valid canonical timestamp`);
      if (typeof image.reviewReason !== "string" || !image.reviewReason.trim()) errors.push(`${label}: reviewReason is required`);
      if (typeof image.alt !== "string" || image.alt.length < 10) errors.push(`${label}: alt text is not descriptive`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(image.retrievedAt ?? "")) errors.push(`${label}: retrievedAt must be an ISO date`);
      if (image.rightsEvidencePath) {
        try { await access(path.resolve(rootDir, image.rightsEvidencePath)); } catch { errors.push(`${label}: rights evidence file is missing`); }
      }
      if (image.portalAllowlistPath) {
        try { await access(path.resolve(rootDir, image.portalAllowlistPath)); } catch { errors.push(`${label}: portal allowlist evidence file is missing`); }
      }
      if (!isUnverified && approvedPortals?.has(product.handle)) {
        const approvedPortal = approvedPortals.get(product.handle);
        if (image.assetPortalUrl !== approvedPortal) errors.push(`${label}: assetPortalUrl does not exactly match the approved candidate portal`);
        let fileId;
        try {
          const source = new URL(image.sourceUrl);
          if (source.hostname !== "drive.google.com" || source.pathname !== "/uc") throw new Error();
          fileId = source.searchParams.get("id");
        } catch { /* reported by membership gate below */ }
        if (!fileId || !portalFileIds?.get(product.handle)?.has(fileId) || !portalSourceUrls?.get(product.handle)?.has(image.sourceUrl)) errors.push(`${label}: sourceUrl is not a member of the authorized asset portal allowlist`);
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

export function validateDisposition(manifest, approvedHandles, needsPermissionHandles = new Set()) {
  const errors = [];
  const accepted = (manifest.products ?? []).map((product) => product.handle);
  const blocked = (manifest.blockedProducts ?? []).map((product) => product.handle);
  if (new Set(accepted).size !== accepted.length) errors.push("accepted handles contain duplicates");
  if (new Set(blocked).size !== blocked.length) errors.push("blocked handles contain duplicates");
  if (accepted.some((handle) => blocked.includes(handle))) errors.push("accepted and blocked handles are not mutually exclusive");
  for (const handle of approvedHandles) if (!accepted.includes(handle)) errors.push(`${handle}: approved source is not accepted`);
  for (const handle of accepted) if (!approvedHandles.has(handle)) errors.push(`${handle}: accepted disposition is outside approved source scope`);
  for (const handle of needsPermissionHandles) if (!blocked.includes(handle)) errors.push(`${handle}: needs-permission source is not explicitly blocked`);
  for (const handle of blocked) if (!needsPermissionHandles.has(handle)) errors.push(`${handle}: blocked disposition is outside needs-permission source scope`);
  return errors;
}

export async function findOrphanProductAssets(
  rootDir,
  recordedFiles,
  { ignoredRoots = ["public/products/local-concepts"] } = {},
) {
  const productRoot = path.resolve(rootDir, "public/products");
  const ignored = ignoredRoots.map((entry) => path.normalize(entry));
  const diskFiles = (await readdir(productRoot, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => path.normalize(path.relative(rootDir, path.join(entry.parentPath, entry.name))))
    .sort();
  return diskFiles.filter((file) => {
    const isIgnored = ignored.some((ignoredRoot) => file === ignoredRoot || file.startsWith(`${ignoredRoot}${path.sep}`));
    return !isIgnored && !recordedFiles.has(file);
  });
}

async function main() {
  const rootDir = process.cwd();
  const trustedHumanReviewers = parseTrustedHumanReviewers(process.env.SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS);
  if (process.argv.includes("--concepts")) {
    const conceptManifestPath = path.resolve(rootDir, "data/catalog/concepts/image-manifest.json");
    let conceptManifest;
    try { conceptManifest = JSON.parse(await readFile(conceptManifestPath, "utf8")); }
    catch (error) { console.error(`FAIL unable to read concept manifest: ${error.message}`); process.exitCode = 1; return; }
    const conceptResult = await validateConceptMedia(conceptManifest, { rootDir });
    if (!conceptResult.ok) {
      for (const error of conceptResult.errors) console.error(`FAIL ${error}`);
      process.exitCode = 1;
      return;
    }
    console.log(`PASS concept-images=${conceptResult.records} missing-license=0 duplicate-hashes=0 below-1600=0`);
    return;
  }
  const manifestPath = process.argv[2] ?? "data/catalog/raw/fwp-image-inspection-manifest-2026-07-11.json";
  let manifest;
  try { manifest = JSON.parse(await readFile(path.resolve(rootDir, manifestPath), "utf8")); }
  catch (error) { console.error(`FAIL unable to read manifest: ${error.message}`); process.exitCode = 1; return; }
  const candidates = JSON.parse(await readFile(path.resolve(rootDir, "data/catalog/raw/ferris-wheel-press-candidates-2026-07-11.json"), "utf8"));
  const approvedCandidates = candidates.candidates.filter((candidate) => candidate.status === "approved" && candidate.category === "Desk Writing");
  const needsPermissionCandidates = candidates.candidates.filter((candidate) => candidate.status === "needs-permission" && candidate.category === "Desk Writing");
  const approvedHandles = new Set(approvedCandidates.map((candidate) => candidate.handle));
  const needsPermissionHandles = new Set(needsPermissionCandidates.map((candidate) => candidate.handle));
  const approvedPortals = new Map(approvedCandidates.map((candidate) => [candidate.handle, candidate.assetFolder]));
  const allowlistPath = "data/catalog/raw/fwp-portal-file-allowlist-2026-07-11.json";
  const allowlist = JSON.parse(await readFile(path.resolve(rootDir, allowlistPath), "utf8"));
  for (const binding of allowlist.productBindings) {
    if (approvedPortals.get(binding.handle) !== allowlist.portalUrl) { console.error(`FAIL ${binding.handle}: allowlist portal does not exactly match approved candidate assetFolder`); process.exitCode = 1; return; }
  }
  const portalFileIds = new Map(allowlist.productBindings.map((binding) => [binding.handle, new Set(binding.files.map((file) => file.fileId))]));
  const portalSourceUrls = new Map(allowlist.productBindings.map((binding) => [binding.handle, new Set(binding.files.map((file) => file.sourceUrl))]));
  const dispositionErrors = validateDisposition(manifest, approvedHandles, needsPermissionHandles);
  if (dispositionErrors.length) { for (const error of dispositionErrors) console.error(`FAIL ${error}`); process.exitCode = 1; return; }
  for (const blocked of manifest.blockedProducts ?? []) {
    if (!needsPermissionHandles.has(blocked.handle) || blocked.status !== "blocked" || typeof blocked.reason !== "string" || blocked.reason.length < 30) { console.error(`FAIL ${blocked.handle}: invalid blocked-product disposition`); process.exitCode = 1; return; }
  }
  const result = await validateImageManifest(manifest.products, { rootDir, approvedHandles, approvedPortals, portalFileIds,
    portalSourceUrls, trustedHumanReviewers, unverifiedImageSchema: "candidate" });
  const recordedFiles = new Set((manifest.products ?? []).flatMap((product) => product.images.map((image) => path.normalize(image.localPath))));
  const orphanFiles = await findOrphanProductAssets(rootDir, recordedFiles);
  for (const file of orphanFiles) result.errors.push(`orphan product asset is not in reviewed manifest: ${file}`);
  result.ok = result.errors.length === 0;
  if (!result.ok) { for (const error of result.errors) console.error(`FAIL ${error}`); process.exitCode = 1; return; }
  console.log(`PASS products=${result.productCount} images=${result.imageCount} missing-provenance=0 duplicate-hashes=0 below-1600=0`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
