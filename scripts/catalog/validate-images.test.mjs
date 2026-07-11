import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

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
