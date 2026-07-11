import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";

import { validateImageManifest } from "./validate-images.mjs";

const onePixelPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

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
