import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";

import { findOrphanProductAssets, validateDisposition, validateImageManifest } from "./validate-images.mjs";

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

const HUMAN_REVIEWER = "human:550e8400-e29b-41d4-a716-446655440000";
const UNTRUSTED_HUMAN_REVIEWER = "human:550e8400-e29b-41d4-a716-446655440001";
const TRUSTED_HUMAN_REVIEWERS = new Set([HUMAN_REVIEWER]);
const trustedOptions = (options = {}) => ({ ...options, trustedHumanReviewers: TRUSTED_HUMAN_REVIEWERS });

const unverifiedReview = {
  rightsBasis: "unverified",
  rightsScope: "reuse authorization has not been verified",
  visualReview: "passed",
  semanticMatch: "exact-product",
  watermark: false,
  reviewType: "human",
  reviewer: HUMAN_REVIEWER,
  reviewedAt: "2026-07-14T00:00:00.000Z",
  reviewReason: "Exact source product view, high resolution, and no visible watermark.",
};

async function reviewedUnverifiedManifest({ widths = [1600, 1600, 1600], heights = [10, 10, 10] } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "catalog-image-test-"));
  const images = [];
  for (let index = 0; index < 3; index++) {
    const buffer = await sharp({ create: { width: widths[index], height: heights[index], channels: 3, background: { r: index + 1, g: 0, b: 0 } } }).jpeg().toBuffer();
    const localPath = `public/products/sample/0${index + 1}-view.jpg`;
    await mkdir(path.dirname(path.join(root, localPath)), { recursive: true });
    await writeFile(path.join(root, localPath), buffer);
    images.push({
      localPath,
      width: widths[index],
      height: heights[index],
      mimeType: "image/jpeg",
      sha256: (await import("node:crypto")).createHash("sha256").update(buffer).digest("hex"),
      sourceUrl: `https://supplier.example/media/${index + 1}.jpg`,
      sourceProductUrl: "https://supplier.example/products/sample",
      retrievedAt: "2026-07-14",
      alt: `Sample product view ${index + 1}.`,
      ...unverifiedReview,
    });
  }
  return { root, manifest: [{ handle: "sample", images }] };
}

test("accepts three distinct decoded reviewed images with unverified reuse authorization", async (t) => {
  const { root, manifest } = await reviewedUnverifiedManifest();
  t.after(() => import("node:fs/promises").then(({ rm }) => rm(root, { recursive: true, force: true })));
  const result = await validateImageManifest(manifest, trustedOptions({ rootDir: root, approvedHandles: new Set(["sample"]) }));
  assert.deepEqual(result.errors, []);
});

test("reviewed unverified images retain decode, size, hash, distinctness, provenance, semantic, and watermark gates", async (t) => {
  for (const [label, prepare, pattern] of [
    ["decode", async ({ root, manifest }) => writeFile(path.join(root, manifest[0].images[0].localPath), Buffer.from("not-an-image")), /fully decode/],
    ["minimum longest edge", async ({ root, manifest }) => {
      const buffer = await sharp({ create: { width: 1599, height: 10, channels: 3, background: { r: 1, g: 0, b: 0 } } }).jpeg().toBuffer();
      await writeFile(path.join(root, manifest[0].images[0].localPath), buffer);
      Object.assign(manifest[0].images[0], {
        width: 1599,
        sha256: (await import("node:crypto")).createHash("sha256").update(buffer).digest("hex"),
      });
    }, /below 1600/],
    ["hash", async ({ manifest }) => Object.assign(manifest[0].images[0], { sha256: "0".repeat(64) }), /SHA-256/],
    ["three distinct images", async ({ root, manifest }) => {
      const first = await import("node:fs/promises").then(({ readFile }) => readFile(path.join(root, manifest[0].images[0].localPath)));
      const firstHash = manifest[0].images[0].sha256;
      for (const image of manifest[0].images.slice(1)) {
        await writeFile(path.join(root, image.localPath), first);
        image.sha256 = firstHash;
      }
    }, /at least 3 distinct/],
    ["source product URL", async ({ manifest }) => Object.assign(manifest[0].images[0], { sourceProductUrl: "not-a-url" }), /sourceProductUrl.*HTTPS/],
    ["visual review", async ({ manifest }) => Object.assign(manifest[0].images[0], { visualReview: "failed" }), /visualReview/],
    ["visual review prefix", async ({ manifest }) => Object.assign(manifest[0].images[0], { visualReview: "passed-by-bot" }), /visualReview/],
    ["semantic review", async ({ manifest }) => Object.assign(manifest[0].images[0], { semanticMatch: "similar-product" }), /semanticMatch/],
    ["watermark review", async ({ manifest }) => Object.assign(manifest[0].images[0], { watermark: true }), /watermark/],
    ["reviewer", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewer: "" }), /reviewer/],
    ["missing human discriminator", async ({ manifest }) => { delete manifest[0].images[0].reviewType; }, /reviewType|human/],
    ["bot reviewer", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewer: "human:catalog-bot" }), /reviewer|human|bot/],
    ["compound bot alias", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewer: "human:catalogbot" }), /reviewer|human|trusted/],
    ["automation alias", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewer: "human:openai-reviewer" }), /reviewer|human|trusted/],
    ["well-formed untrusted reviewer", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewer: UNTRUSTED_HUMAN_REVIEWER }), /reviewer|human|trusted/],
    ["numeric review timestamp", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewedAt: 0 }), /reviewedAt/],
    ["date-only review timestamp", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewedAt: "2026-07-14" }), /reviewedAt/],
    ["offset review timestamp", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewedAt: "2026-07-14T08:00:00.000+08:00" }), /reviewedAt/],
    ["review reason", async ({ manifest }) => Object.assign(manifest[0].images[0], { reviewReason: "" }), /reviewReason/],
  ]) {
    await t.test(label, async (t) => {
      const value = await reviewedUnverifiedManifest();
      t.after(() => import("node:fs/promises").then(({ rm }) => rm(value.root, { recursive: true, force: true })));
      await prepare(value);
      const result = await validateImageManifest(value.manifest, trustedOptions({ rootDir: value.root, approvedHandles: new Set(["sample"]) }));
      assert.match(result.errors.join("\n"), pattern);
    });
  }
});

test("unverified image validation rejects authorization-only fields", async (t) => {
  for (const field of ["rightsReferenceUrl", "rightsEvidencePath", "assetPortalUrl", "portalAllowlistPath", "authorizationEvidence"]) {
    const value = await reviewedUnverifiedManifest();
    t.after(() => import("node:fs/promises").then(({ rm }) => rm(value.root, { recursive: true, force: true })));
    value.manifest[0].images[0][field] = field.endsWith("Url")
      ? "https://supplier.example/rights/authorization"
      : "docs/authorization.md";
    const result = await validateImageManifest(value.manifest, trustedOptions({ rootDir: value.root, approvedHandles: new Set(["sample"]) }));
    assert.match(result.errors.join("\n"), /authorization|unverified|rights/i, field);
  }
});

test("image validation fails closed without trusted reviewer configuration", async (t) => {
  const value = await reviewedUnverifiedManifest();
  t.after(() => import("node:fs/promises").then(({ rm }) => rm(value.root, { recursive: true, force: true })));
  const result = await validateImageManifest(value.manifest,
    { rootDir: value.root, approvedHandles: new Set(["sample"]) });
  assert.match(result.errors.join("\n"), /trusted|reviewer|human/i);
});

test("image validation gates recorded dimensions before decoded-file comparison", async (t) => {
  const tooSmall = await reviewedUnverifiedManifest();
  t.after(() => import("node:fs/promises").then(({ rm }) => rm(tooSmall.root, { recursive: true, force: true })));
  Object.assign(tooSmall.manifest[0].images[0], { width: 2, height: 2 });
  const rejected = await validateImageManifest(tooSmall.manifest,
    trustedOptions({ rootDir: tooSmall.root, approvedHandles: new Set(["sample"]) }));
  assert.match(rejected.errors.join("\n"), /positive integer.*1600|1600.*positive integer/i);

  const accepted = await reviewedUnverifiedManifest({ heights: [100, 100, 100] });
  t.after(() => import("node:fs/promises").then(({ rm }) => rm(accepted.root, { recursive: true, force: true })));
  const result = await validateImageManifest(accepted.manifest,
    trustedOptions({ rootDir: accepted.root, approvedHandles: new Set(["sample"]) }));
  assert.deepEqual(result.errors, []);
});

test("authorized images cannot bypass exact human semantic and watermark review", async (t) => {
  for (const [label, mutate, pattern] of [
    ["semantic", (image) => delete image.semanticMatch, /semanticMatch/],
    ["watermark", (image) => delete image.watermark, /watermark/],
    ["reviewer", (image) => delete image.reviewer, /reviewer/],
    ["review timestamp", (image) => delete image.reviewedAt, /reviewedAt/],
    ["review reason", (image) => delete image.reviewReason, /reviewReason/],
  ]) {
    await t.test(label, async (t) => {
      const value = await reviewedUnverifiedManifest();
      t.after(() => import("node:fs/promises").then(({ rm }) => rm(value.root, { recursive: true, force: true })));
      await mkdir(path.join(value.root, "docs"), { recursive: true });
      await writeFile(path.join(value.root, "docs", "rights.md"), "rights");
      await writeFile(path.join(value.root, "docs", "portal.md"), "portal");
      for (const image of value.manifest[0].images) Object.assign(image, {
        rightsBasis: "supplier-authorized",
        assetPortalUrl: "https://supplier.example/assets",
        portalAllowlistPath: "docs/portal.md",
        rightsEvidencePath: "docs/rights.md",
      });
      mutate(value.manifest[0].images[0]);
      const result = await validateImageManifest(value.manifest, { rootDir: value.root, approvedHandles: new Set(["sample"]) });
      assert.match(result.errors.join("\n"), pattern);
    });
  }
});

test("audited orphan detection ignores the isolated concept media root", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "catalog-image-test-"));
  const reviewed = "public/products/reviewed/01.jpg";
  const auditedOrphan = "public/products/unreviewed/01.jpg";
  const conceptAsset = "public/products/local-concepts/concept/01.jpg";
  for (const relativePath of [reviewed, auditedOrphan, conceptAsset]) {
    await mkdir(path.dirname(path.join(root, relativePath)), { recursive: true });
    await writeFile(path.join(root, relativePath), onePixelPng);
  }

  const orphans = await findOrphanProductAssets(root, new Set([path.normalize(reviewed)]));
  assert.deepEqual(orphans, [path.normalize(auditedOrphan)]);
});

test("rejects a product with fewer than three qualifying images", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "catalog-image-test-"));
  await mkdir(path.join(root, "public", "products", "sample"), { recursive: true });
  await writeFile(path.join(root, "public", "products", "sample", "01-hero.png"), onePixelPng);
  const manifest = [{
    handle: "sample",
    images: [{
      localPath: "public/products/sample/01-hero.png",
      width: 1,
      height: 1,
      mimeType: "image/png",
      sha256: "placeholder",
      sourceUrl: "https://supplier.example/original.png",
      sourceProductUrl: "https://supplier.example/products/sample",
      rightsBasis: "supplier-authorized",
      retrievedAt: "2026-07-11",
      alt: "Sample product.",
    }],
  }];

  const result = await validateImageManifest(manifest, { rootDir: root });
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /at least 3 images/);
});

test("rejects a manifest record whose local file is missing", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "catalog-image-test-"));
  const image = {
    localPath: "public/products/sample/missing.jpg",
    width: 2000,
    height: 2000,
    mimeType: "image/jpeg",
    sha256: "0".repeat(64),
    sourceUrl: "https://supplier.example/original.jpg",
    sourceProductUrl: "https://supplier.example/products/sample",
    rightsBasis: "supplier-authorized",
    retrievedAt: "2026-07-11",
    alt: "Sample product.",
  };
  const result = await validateImageManifest([{ handle: "sample", images: [image, image, image] }], { rootDir: root });
  assert.equal(result.ok, false);
  assert.match(result.errors.join("\n"), /file is missing/);
});

test("rejects a corrupt PNG even when its header contains plausible dimensions", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "catalog-image-test-"));
  const localPath = "public/products/sample/01-corrupt.png";
  await mkdir(path.dirname(path.join(root, localPath)), { recursive: true });
  const corrupt = Buffer.alloc(24);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(corrupt);
  corrupt.writeUInt32BE(2000, 16);
  corrupt.writeUInt32BE(2000, 20);
  await writeFile(path.join(root, localPath), corrupt);
  const base = { localPath, width: 2000, height: 2000, mimeType: "image/png", sha256: "x", sourceUrl: "https://supplier.example/x.png", sourceProductUrl: "https://supplier.example/p", assetPortalUrl: "https://supplier.example/assets", rightsBasis: "supplier-authorized", rightsEvidencePath: "docs/evidence.md", rightsScope: "local draft preview only", retrievedAt: "2026-07-11", alt: "Sample.", visualReview: "passed" };
  const result = await validateImageManifest([{ handle: "sample", images: [base, { ...base, localPath: "two" }, { ...base, localPath: "three" }] }], { rootDir: root, approvedHandles: new Set(["sample"]) });
  assert.match(result.errors.join("\n"), /does not fully decode/);
});

test("three copies of one image do not satisfy the distinct-image gate", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "catalog-image-test-"));
  const buffer = await sharp({ create: { width: 1600, height: 10, channels: 3, background: "white" } }).jpeg().toBuffer();
  const hash = (await import("node:crypto")).createHash("sha256").update(buffer).digest("hex");
  const images = [];
  for (let i = 1; i <= 3; i++) {
    const localPath = `public/products/sample/0${i}-same.jpg`;
    await mkdir(path.dirname(path.join(root, localPath)), { recursive: true });
    await writeFile(path.join(root, localPath), buffer);
    images.push({ localPath, width: 1600, height: 10, mimeType: "image/jpeg", sha256: hash, sourceUrl: `https://supplier.example/${i}.jpg`, sourceProductUrl: "https://supplier.example/p", assetPortalUrl: "https://supplier.example/assets", rightsBasis: "supplier-authorized", rightsEvidencePath: "docs/evidence.md", rightsScope: "local draft preview only", retrievedAt: "2026-07-11", alt: "Sample.", visualReview: "passed", sharedAssetNote: { reason: "same asset", scope: "within-product" } });
  }
  const result = await validateImageManifest([{ handle: "sample", images }], { rootDir: root, approvedHandles: new Set(["sample"]) });
  assert.match(result.errors.join("\n"), /at least 3 distinct/);
});

test("rejects missing rights scope, rights evidence, and unapproved handles", async () => {
  const result = await validateImageManifest([{ handle: "not-approved", images: [{ localPath: "x", width: 1, height: 1, mimeType: "image/jpeg", sha256: "x", sourceUrl: "https://x", sourceProductUrl: "https://x", assetPortalUrl: "https://x", rightsBasis: "supplier-authorized", retrievedAt: "2026-07-11", alt: "x", visualReview: "passed" }] }], { approvedHandles: new Set(["approved"]) });
  assert.match(result.errors.join("\n"), /not in approved source scope/);
  assert.match(result.errors.join("\n"), /rightsEvidencePath/);
  assert.match(result.errors.join("\n"), /rightsScope/);
});

test("rejects a Shopify CDN URL paired with an authorized Drive folder claim", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "catalog-image-test-"));
  await mkdir(path.join(root, "docs"), { recursive: true });
  await writeFile(path.join(root, "docs", "evidence.md"), "evidence");
  const portal = "https://drive.google.com/drive/folders/approved-folder";
  const images = [];
  for (let i = 1; i <= 3; i++) {
    const buffer = await sharp({ create: { width: 1600, height: 10, channels: 3, background: { r: i, g: 0, b: 0 } } }).jpeg().toBuffer();
    const localPath = `public/products/sample/0${i}-view.jpg`;
    await mkdir(path.dirname(path.join(root, localPath)), { recursive: true });
    await writeFile(path.join(root, localPath), buffer);
    images.push({ localPath, width: 1600, height: 10, mimeType: "image/jpeg", sha256: (await import("node:crypto")).createHash("sha256").update(buffer).digest("hex"), sourceUrl: i === 1 ? "https://cdn.shopify.com/not-authorized.jpg" : `https://drive.google.com/uc?id=file-${i}&export=download`, sourceProductUrl: "https://supplier.example/p", assetPortalUrl: portal, rightsBasis: "supplier-authorized", rightsEvidencePath: "docs/evidence.md", rightsScope: "official retailer portal local draft only", retrievedAt: "2026-07-11", alt: `Sample product view ${i}.`, visualReview: "passed" });
  }
  const result = await validateImageManifest([{ handle: "sample", images }], {
    rootDir: root,
    approvedHandles: new Set(["sample"]),
    approvedPortals: new Map([["sample", portal]]),
    portalFileIds: new Map([["sample", new Set(["file-1", "file-2", "file-3"])]]),
    portalSourceUrls: new Map([["sample", new Set(["https://drive.google.com/uc?id=file-1&export=download", "https://drive.google.com/uc?id=file-2&export=download", "https://drive.google.com/uc?id=file-3&export=download"])]]),
  });
  assert.match(result.errors.join("\n"), /not a member of the authorized asset portal allowlist/);
});

test("accepted and blocked dispositions must be duplicate-free and exclusive", () => {
  const errors = validateDisposition({ products: [{ handle: "same" }, { handle: "same" }], blockedProducts: [{ handle: "same" }, { handle: "same" }] }, new Set(["same"]), new Set(["same"]));
  assert.match(errors.join("\n"), /accepted handles contain duplicates/);
  assert.match(errors.join("\n"), /blocked handles contain duplicates/);
  assert.match(errors.join("\n"), /not mutually exclusive/);
});

test("blocked dispositions must correspond to needs-permission sources", () => {
  const errors = validateDisposition(
    { products: [{ handle: "approved" }], blockedProducts: [{ handle: "blocked" }] },
    new Set(["approved"]),
    new Set(["blocked"]),
  );
  assert.deepEqual(errors, []);
});
