import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const scriptUrl = pathToFileURL(path.join(process.cwd(), "scripts/catalog/generate-local-preview.mjs")).href;

async function loadGenerator() {
  try {
    return await import(scriptUrl);
  } catch {
    return {};
  }
}

function record({ id, source = "source-a", title = "Alpha Fountain Pen", price = 25, currency = "USD", priceScale = "major", sourceProductUrl = `https://example.test/products/${id}`, image = {}, images }) {
  return {
    id,
    source,
    revision: `${id}-revision`,
    candidate: {
      product: {
        title,
        vendor: "Recorded Maker",
        price,
        currency,
        priceScale,
        sourceProductUrl,
        images: images ?? [{
          candidatePath: `media/${id}.jpg`,
          status: "eligible",
          width: 1800,
          height: 1200,
          ...image,
        }],
      },
    },
  };
}

async function writeCandidate(root, item) {
  for (const image of item.candidate.product.images) {
    if (typeof image.candidatePath !== "string") continue;
    const target = path.join(root, "data/catalog/candidates", item.source, item.id, "revisions", image.candidatePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, "preview-image");
  }
}

test("selects complete source facts deterministically and caps each category", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const records = [
      record({ id: "pen-b", source: "source-b" }),
      record({ id: "pen-a", source: "source-a" }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const outputPath = path.join(root, "src/data/catalog.preview.generated.ts");
    const publicPath = path.join(root, "public/products/local-preview");
    const result = await generateLocalPreview({ root, manifestPath, outputPath, publicPath, cap: 1 });

    assert.deepEqual(result.map(({ id, source, category, image, images, sourceProductUrl }) => ({ id, source, category, image, images, sourceProductUrl })), [{
      id: "pen-a",
      source: "source-a",
      category: "Fountain Pens",
      image: "/products/local-preview/source-a/pen-a/1.jpg",
      images: ["/products/local-preview/source-a/pen-a/1.jpg"],
      sourceProductUrl: "https://example.test/products/pen-a",
    }]);
    assert.equal(await readFile(path.join(publicPath, "source-a/pen-a/1.jpg"), "utf8"), "preview-image");
    assert.match(await readFile(outputPath, "utf8"), /export const previewProducts: LocalPreviewProduct\[\]/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("uses the category estimate when recorded price and currency are unavailable", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const item = record({ id: "price-unavailable", source: "truphae", price: null, currency: null });
    await writeCandidate(root, item);
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records: [item] }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result.map(({ id, price, currency, priceKind }) => ({ id, price, currency, priceKind })), [{
      id: "price-unavailable",
      price: 95,
      currency: "USD",
      priceKind: "estimated",
    }]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("uses minor-unit source price with the deterministic source currency mapping", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const records = [
      record({ id: "atlas-minor", source: "atlas-stationers", price: 1250, currency: "EUR", priceScale: "minor" }),
      record({ id: "fwp-ink", source: "ferris-wheel-press", title: "Cobalt Ink", price: null, currency: null }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result.map(({ id, price, currency, priceKind }) => ({ id, price, currency, priceKind })), [
      { id: "atlas-minor", price: 12.5, currency: "USD", priceKind: "estimated" },
      { id: "fwp-ink", price: 25, currency: "USD", priceKind: "estimated" },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("emits one local default selection with category inventory status", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const records = [
      record({ id: "fountain", title: "Alpha Fountain Pen" }),
      record({ id: "ink", title: "Cobalt Ink" }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
    });

    assert.deepEqual(result.map(({ category, localVariantId, inventoryLimit, stockStatus }) => ({
      category,
      localVariantId,
      inventoryLimit,
      stockStatus,
    })), [
      {
        category: "Fountain Pens",
        localVariantId: "local-source-a-fountain",
        inventoryLimit: 3,
        stockStatus: "low-stock",
      },
      {
        category: "Inks",
        localVariantId: "local-source-a-ink",
        inventoryLimit: 12,
        stockStatus: "in-stock",
      },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects missing source facts, low-resolution, unmatched, and unsafe candidate media", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const records = [
      record({ id: "missing-url", sourceProductUrl: null }),
      record({ id: "small-pen", image: { width: 1599, height: 1200 } }),
      record({ id: "unmatched", title: "Mystery Object" }),
      record({ id: "traversal", image: { candidatePath: "../outside.jpg" } }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result, []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects a candidate whose intermediate media directory is a link", async (t) => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const item = record({ id: "linked-media" });
    const revisionDirectory = path.join(root, "data/catalog/candidates", item.source, item.id, "revisions");
    const outsideDirectory = path.join(root, "outside-media");
    await mkdir(revisionDirectory, { recursive: true });
    await mkdir(outsideDirectory, { recursive: true });
    await writeFile(path.join(outsideDirectory, "linked-media.jpg"), "outside-image");
    try {
      await symlink(outsideDirectory, path.join(revisionDirectory, "media"), process.platform === "win32" ? "junction" : "dir");
    } catch (error) {
      if (["EACCES", "EPERM", "ENOSYS", "ENOTSUP"].includes(error?.code)) {
        t.skip(`directory links are unavailable in this runtime (${error.code})`);
        return;
      }
      throw error;
    }
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records: [item] }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result, []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("maps sticker, stamp, washi, and genuine paper titles to storefront categories ahead of ink", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const records = [
      record({ id: "ink-pad-stamp", title: "Vintage Ink Pad Stamp" }),
      record({ id: "print-on", title: "MU Print-On Sticker 046" }),
      record({ id: "washi", title: "Craft Washi Tape 03" }),
      record({ id: "sketchbook", title: "The Sketchbook A5: Enveloped in Rattan - Teal" }),
      record({ id: "swatchbook", title: "The Colour Spectrum Swatchbook" }),
      record({ id: "notebook", title: "Pocket Notebook" }),
      record({ id: "journal", title: "Daily Journal" }),
      record({ id: "generic-paper", title: "Fine Writing Paper" }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result.map(({ id, category, inventoryLimit, stockStatus }) => ({ id, category, inventoryLimit, stockStatus })), [
      { id: "sketchbook", category: "Paper", inventoryLimit: 12, stockStatus: "in-stock" },
      { id: "swatchbook", category: "Paper", inventoryLimit: 12, stockStatus: "in-stock" },
      { id: "ink-pad-stamp", category: "Stickers & Stamps", inventoryLimit: 12, stockStatus: "in-stock" },
      { id: "print-on", category: "Stickers & Stamps", inventoryLimit: 12, stockStatus: "in-stock" },
      { id: "washi", category: "Washi Tape", inventoryLimit: 12, stockStatus: "in-stock" },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("no longer selects retired refill and gift set categories", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const records = [
      record({ id: "converter", title: "Brass Piston Converter" }),
      record({ id: "gift", title: "Anniversary Gift Set" }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result, []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("uses the new-category price estimates when source price is unavailable", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const records = [
      record({ id: "sticker-estimate", source: "truphae", title: "Botanical Sticker Sheet", price: null, currency: null }),
      record({ id: "washi-estimate", source: "truphae", title: "Meadow Washi Tape", price: null, currency: null }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result.map(({ id, price, currency, priceKind }) => ({ id, price, currency, priceKind })), [
      { id: "sticker-estimate", price: 8, currency: "USD", priceKind: "estimated" },
      { id: "washi-estimate", price: 10, currency: "USD", priceKind: "estimated" },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("copies up to two gallery images per product and skips unsafe extras", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const eligible = (candidatePath) => ({ candidatePath, status: "eligible", width: 1800, height: 1200 });
    const records = [
      record({
        id: "gallery",
        images: [eligible("media/gallery-1.jpg"), eligible("media/gallery-2.png"), eligible("media/gallery-3.jpg")],
      }),
      record({
        id: "unsafe-extra",
        images: [eligible("media/unsafe-extra-1.jpg"), eligible("../escape.jpg")],
      }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const publicPath = path.join(root, "public/products/local-preview");
    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath,
      cap: 20,
    });

    assert.deepEqual(result.map(({ id, image, images }) => ({ id, image, images })), [
      {
        id: "gallery",
        image: "/products/local-preview/source-a/gallery/1.jpg",
        images: [
          "/products/local-preview/source-a/gallery/1.jpg",
          "/products/local-preview/source-a/gallery/2.png",
        ],
      },
      {
        id: "unsafe-extra",
        image: "/products/local-preview/source-a/unsafe-extra/1.jpg",
        images: ["/products/local-preview/source-a/unsafe-extra/1.jpg"],
      },
    ]);
    assert.equal(await readFile(path.join(publicPath, "source-a/gallery/2.png"), "utf8"), "preview-image");
    await assert.rejects(readFile(path.join(publicPath, "source-a/gallery/3.jpg")));
    await assert.rejects(readFile(path.join(publicPath, "source-a/unsafe-extra/2.jpg")));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("orders selections by category, then source, then id before applying the cap", async () => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    // The source-b id sorts before the source-a id, so an id-only sort
    // would invert this order and let source-b win the cap.
    const records = [
      record({ id: "100-pen", source: "source-b" }),
      record({ id: "900-pen", source: "source-a" }),
    ];
    await Promise.all(records.map((item) => writeCandidate(root, item)));
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 1,
    });

    assert.deepEqual(result.map(({ id, source }) => ({ id, source })), [
      { id: "900-pen", source: "source-a" },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rejects a candidate whose revisions directory is a link", async (t) => {
  const { generateLocalPreview } = await loadGenerator();
  assert.equal(typeof generateLocalPreview, "function", "generateLocalPreview must be exported");

  const root = await mkdtemp(path.join(os.tmpdir(), "local-preview-"));
  try {
    const item = record({ id: "linked-revisions" });
    const candidateDirectory = path.join(root, "data/catalog/candidates", item.source, item.id);
    const outsideRevisionDirectory = path.join(root, "outside-revisions");
    await mkdir(candidateDirectory, { recursive: true });
    await mkdir(path.join(outsideRevisionDirectory, "media"), { recursive: true });
    await writeFile(path.join(outsideRevisionDirectory, "media", "linked-revisions.jpg"), "outside-image");
    try {
      await symlink(outsideRevisionDirectory, path.join(candidateDirectory, "revisions"), process.platform === "win32" ? "junction" : "dir");
    } catch (error) {
      if (["EACCES", "EPERM", "ENOSYS", "ENOTSUP"].includes(error?.code)) {
        t.skip(`directory links are unavailable in this runtime (${error.code})`);
        return;
      }
      throw error;
    }
    const manifestPath = path.join(root, "data/catalog/review-manifest.json");
    await mkdir(path.dirname(manifestPath), { recursive: true });
    await writeFile(manifestPath, JSON.stringify({ records: [item] }));

    const result = await generateLocalPreview({
      root,
      manifestPath,
      outputPath: path.join(root, "src/data/catalog.preview.generated.ts"),
      publicPath: path.join(root, "public/products/local-preview"),
      cap: 20,
    });

    assert.deepEqual(result, []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
