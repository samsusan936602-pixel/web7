import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import sharp from "sharp";

import {
  downloadLicensedMedia,
  isCommercialReuseLicense,
  validateConceptMedia,
} from "./media.mjs";

async function setup(t) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), "slow-paper-concept-media-"));
  t.after(() => rm(rootDir, { recursive: true, force: true }));
  const bytes = await sharp({
    create: {
      width: 1800,
      height: 1800,
      channels: 3,
      background: { r: 24, g: 42, b: 64 },
    },
  }).jpeg({ quality: 90 }).toBuffer();
  const localPath = "public/products/local-concepts/midnight-pen/hero.jpg";
  await mkdir(path.dirname(path.join(rootDir, localPath)), { recursive: true });
  await writeFile(path.join(rootDir, localPath), bytes);
  return { rootDir, bytes, localPath };
}

function record(localPath, bytes, overrides = {}) {
  return {
    id: "concept-image-001",
    productHandle: "midnight-pen",
    sourceUrl: "https://media.example/midnight-pen.jpg",
    sourcePageUrl: "https://media.example/photos/midnight-pen",
    licenseId: "cc-by-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    creator: "Example Creator",
    licenseChecked: true,
    retrievedAt: "2026-07-13",
    watermark: false,
    branded: false,
    localPath,
    src: "/products/local-concepts/midnight-pen/hero.jpg",
    width: 1800,
    height: 1800,
    mimeType: "image/jpeg",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    alt: "A dark blue writing instrument on cream paper.",
    visualReview: "passed",
    ...overrides,
  };
}

test("explicit commercial-reuse licences are accepted and ambiguous rights are rejected", () => {
  assert.equal(isCommercialReuseLicense({ licenseId: "cc0-1.0", licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/" }), true);
  assert.equal(isCommercialReuseLicense({ licenseId: "all-rights-reserved", licenseUrl: "https://example.com/terms" }), false);
  assert.equal(isCommercialReuseLicense({ licenseId: "cc-by-4.0", licenseUrl: "" }), false);
  assert.equal(isCommercialReuseLicense({ licenseId: "cc-by-4.0", licenseUrl: "https://example.com/fake-license" }), false);
});

test("a decoded high-resolution licensed image passes validation", async (t) => {
  const { rootDir, bytes, localPath } = await setup(t);

  const result = await validateConceptMedia([record(localPath, bytes)], { rootDir });

  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(result.records, 1);
});

test("missing licence, watermark, low resolution, and duplicate hashes are rejected", async (t) => {
  const { rootDir, bytes, localPath } = await setup(t);
  const duplicatePath = "public/products/local-concepts/second-pen/hero.jpg";
  await mkdir(path.dirname(path.join(rootDir, duplicatePath)), { recursive: true });
  await writeFile(path.join(rootDir, duplicatePath), bytes);
  const manifest = [
    record(localPath, bytes, { licenseUrl: "", watermark: true, width: 1200 }),
    record(duplicatePath, bytes, {
      id: "concept-image-002",
      productHandle: "second-pen",
      src: "/products/local-concepts/second-pen/hero.jpg",
    }),
  ];

  const result = await validateConceptMedia(manifest, { rootDir });
  const errors = result.errors.join("\n");

  assert.match(errors, /commercial-reuse licence/i);
  assert.match(errors, /watermark/i);
  assert.match(errors, /recorded dimensions/i);
  assert.match(errors, /duplicate SHA-256/i);
});

test("concept media cannot escape its dedicated local root", async (t) => {
  const { rootDir, bytes } = await setup(t);
  const outside = path.join(rootDir, "outside.jpg");
  await writeFile(outside, bytes);

  const result = await validateConceptMedia([
    record("../outside.jpg", bytes),
  ], { rootDir });

  assert.match(result.errors.join("\n"), /public\/products\/local-concepts/i);
});

test("retrieval date and public src must exactly match the local asset", async (t) => {
  const { rootDir, bytes, localPath } = await setup(t);

  const result = await validateConceptMedia([
    record(localPath, bytes, { retrievedAt: "tomorrow", src: "/products/not-the-local-file.jpg" }),
  ], { rootDir });

  assert.match(result.errors.join("\n"), /retrievedAt must be an ISO date/i);
  assert.match(result.errors.join("\n"), /src must match localPath/i);
});

test("a genuinely low-resolution decoded image is rejected", async (t) => {
  const { rootDir } = await setup(t);
  const bytes = await sharp({
    create: { width: 900, height: 900, channels: 3, background: "white" },
  }).jpeg().toBuffer();
  const localPath = "public/products/local-concepts/small-pen/hero.jpg";
  await mkdir(path.dirname(path.join(rootDir, localPath)), { recursive: true });
  await writeFile(path.join(rootDir, localPath), bytes);

  const result = await validateConceptMedia([
    record(localPath, bytes, {
      id: "small-image",
      productHandle: "small-pen",
      src: "/products/local-concepts/small-pen/hero.jpg",
      width: 900,
      height: 900,
    }),
  ], { rootDir });

  assert.match(result.errors.join("\n"), /longest edge is below 1600 px/i);
});

test("downloader rejects unchecked records without fetching or writing", async (t) => {
  const { rootDir } = await setup(t);
  let fetched = false;

  await assert.rejects(
    downloadLicensedMedia([{
      id: "unchecked",
      productHandle: "unchecked",
      sourceUrl: "https://media.example/unchecked.jpg",
      sourcePageUrl: "https://media.example/photos/unchecked",
      licenseId: "cc-by-4.0",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      licenseChecked: false,
      watermark: false,
      branded: false,
    }], {
      rootDir,
      delayMs: 0,
      fetchImpl: async () => {
        fetched = true;
        return new Response();
      },
    }),
    /licence must be checked/i,
  );

  assert.equal(fetched, false);
});

test("downloader writes decoded bytes only inside the concept media root", async (t) => {
  const { rootDir, bytes } = await setup(t);
  const result = await downloadLicensedMedia([{
    id: "downloaded-image",
    productHandle: "downloaded-pen",
    sourceUrl: "https://media.example/downloaded.jpg",
    sourcePageUrl: "https://media.example/photos/downloaded",
    licenseId: "cc-by-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    creator: "Example Creator",
    licenseChecked: true,
    retrievedAt: "2026-07-13",
    watermark: false,
    branded: false,
    alt: "A blue pen prepared for a local concept preview.",
    visualReview: "passed",
  }], {
    rootDir,
    delayMs: 0,
    allowedSourceHosts: new Set(["media.example"]),
    fetchImpl: async () => new Response(bytes, {
      status: 200,
      headers: { "content-type": "image/jpeg" },
    }),
  });

  assert.equal(result.length, 1);
  assert.match(result[0].localPath, /^public\/products\/local-concepts\/downloaded-pen\//);
  assert.deepEqual(await readFile(path.join(rootDir, result[0].localPath)), bytes);
});

test("downloader rejects a source host absent from the explicit allowlist", async (t) => {
  const { rootDir } = await setup(t);
  let fetched = false;

  await assert.rejects(downloadLicensedMedia([{
    id: "blocked-host",
    productHandle: "blocked-host-pen",
    sourceUrl: "https://unlisted.example/image.jpg",
    sourcePageUrl: "https://unlisted.example/photos/image",
    licenseId: "cc-by-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    licenseChecked: true,
    retrievedAt: "2026-07-13",
    watermark: false,
    branded: false,
    alt: "A reviewed writing instrument from an unlisted source host.",
    visualReview: "passed",
  }], {
    rootDir,
    delayMs: 0,
    allowedSourceHosts: new Set(["media.example"]),
    fetchImpl: async () => {
      fetched = true;
      return new Response();
    },
  }), /source host is not allowlisted/i);

  assert.equal(fetched, false);
});

test("downloader rejects incomplete review metadata before fetching", async (t) => {
  const { rootDir } = await setup(t);
  let fetched = false;

  await assert.rejects(downloadLicensedMedia([{
    id: "incomplete-review",
    productHandle: "incomplete-review-pen",
    sourceUrl: "https://media.example/image.jpg",
    sourcePageUrl: "https://media.example/photos/image",
    licenseId: "cc-by-4.0",
    licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    licenseChecked: true,
    retrievedAt: "not-a-date",
    watermark: false,
    branded: false,
    alt: "",
    visualReview: "pending",
  }], {
    rootDir,
    delayMs: 0,
    allowedSourceHosts: new Set(["media.example"]),
    fetchImpl: async () => {
      fetched = true;
      return new Response();
    },
  }), /review metadata is incomplete/i);

  assert.equal(fetched, false);
});
