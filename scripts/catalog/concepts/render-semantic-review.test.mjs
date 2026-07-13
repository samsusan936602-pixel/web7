import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { link, mkdir, mkdtemp, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

function evidenceFixture() {
  return {
    products: [{
      handle: "fixture-product",
      title: "Fixture Product",
      imageIds: ["fixture-image"],
    }],
    images: [{
      id: "fixture-image",
      productHandle: "fixture-product",
      localPath: "public/fixture.jpg",
      sourcePageUrl: "https://source.example/fixture",
    }],
    reviews: [{
      productHandle: "fixture-product",
      imageId: "fixture-image",
      sourceProductUrl: "https://source.example/fixture",
      sourceImageUrl: "https://images.example/fixture.jpg",
      observedSubject: "Recorded fixture subject.",
      decision: "rejected",
    }],
  };
}

test("buildReviewRows sorts by product handle and then image ID", async () => {
  const { buildReviewRows } = await import("./render-semantic-review.mjs");
  const products = [
    { handle: "zeta-product", title: "Zeta Product" },
    { handle: "alpha-product", title: "Alpha Product" },
  ];
  const images = [
    { id: "image-z", productHandle: "zeta-product" },
    { id: "image-b", productHandle: "alpha-product" },
    { id: "image-a", productHandle: "alpha-product" },
  ];
  const reviews = [
    { productHandle: "alpha-product", imageId: "image-b", decision: "rejected" },
    { productHandle: "zeta-product", imageId: "image-z", decision: "rejected" },
    { productHandle: "alpha-product", imageId: "image-a", decision: "pending" },
  ];

  const rows = buildReviewRows(products, images, reviews);

  assert.deepEqual(
    rows.map(({ productHandle, imageId }) => [productHandle, imageId]),
    [
      ["alpha-product", "image-a"],
      ["alpha-product", "image-b"],
      ["zeta-product", "image-z"],
    ],
  );
});

test("buildReviewRows output is invariant to input array order", async () => {
  const { buildReviewRows } = await import("./render-semantic-review.mjs");
  const products = [
    { handle: "zeta-product", title: "Zeta Product" },
    { handle: "alpha-product", title: "Alpha Product" },
  ];
  const images = [
    { id: "image-z", productHandle: "zeta-product", localPath: "public/z.jpg" },
    { id: "image-a", productHandle: "alpha-product", localPath: "public/a.jpg" },
  ];
  const reviews = [
    { productHandle: "zeta-product", imageId: "image-z", decision: "rejected" },
    { productHandle: "alpha-product", imageId: "image-a", decision: "pending" },
  ];

  assert.deepEqual(
    buildReviewRows(products, images, reviews),
    buildReviewRows([...products].reverse(), [...images].reverse(), [...reviews].reverse()),
  );
});

test("buildReviewRows uses explicit missing labels and never infers source titles", async () => {
  const { buildReviewRows } = await import("./render-semantic-review.mjs");
  const products = [{
    handle: "handle-that-looks-like-a-title",
    title: "Recorded Product Title",
  }];
  const images = [{
    id: "image-title-looking-id",
    productHandle: "handle-that-looks-like-a-title",
    sourcePageUrl: "https://source.example/recorded-page",
    alt: "Alt text that looks like a source product title",
    localPath: "/recorded-image.jpg",
  }];
  const reviews = [{
    productHandle: "handle-that-looks-like-a-title",
    imageId: "image-title-looking-id",
    observedSubject: "Recorded observed subject.",
  }];

  assert.deepEqual(buildReviewRows(products, images, reviews), [{
    productTitle: "Recorded Product Title",
    productHandle: "handle-that-looks-like-a-title",
    sourceProductTitle: "Unknown / not recorded",
    sourceProductUrl: "https://source.example/recorded-page",
    observedImageSubject: "Recorded observed subject.",
    imageId: "image-title-looking-id",
    decision: "Pending / unreviewed",
    imageSrc: "/recorded-image.jpg",
  }]);
});

test("buildReviewRows treats whitespace-only evidence as not recorded", async () => {
  const { buildReviewRows } = await import("./render-semantic-review.mjs");
  const rows = buildReviewRows(
    [{ handle: "record-handle", title: "   " }],
    [{ id: "record-image", productHandle: "record-handle", sourceProductTitle: "\t", sourcePageUrl: " " }],
    [{ productHandle: "record-handle", imageId: "record-image", observedSubject: "\n", decision: "" }],
  );

  assert.equal(rows[0].productTitle, "Unknown / not recorded");
  assert.equal(rows[0].sourceProductTitle, "Unknown / not recorded");
  assert.equal(rows[0].sourceProductUrl, "Unknown / not recorded");
  assert.equal(rows[0].observedImageSubject, "Unknown / not recorded");
  assert.equal(rows[0].decision, "Pending / unreviewed");
});

test("buildReviewRows never falls back to a web-root src for a local review image", async () => {
  const { buildReviewRows } = await import("./render-semantic-review.mjs");
  const [row] = buildReviewRows(
    [{ handle: "record-handle", title: "Recorded title" }],
    [{ id: "record-image", productHandle: "record-handle", src: "/web-root-only.jpg" }],
    [{ productHandle: "record-handle", imageId: "record-image", decision: "pending" }],
  );

  assert.equal(row.imageSrc, null);
});

test("validateReviewEvidence rejects duplicate product handles", async () => {
  const { validateReviewEvidence } = await import("./render-semantic-review.mjs");
  const fixture = evidenceFixture();
  fixture.products.push({ ...fixture.products[0] });

  assert.throws(
    () => validateReviewEvidence(fixture.products, fixture.images, fixture.reviews),
    /duplicate product handle: fixture-product/i,
  );
});

test("validateReviewEvidence rejects duplicate image IDs", async () => {
  const { validateReviewEvidence } = await import("./render-semantic-review.mjs");
  const fixture = evidenceFixture();
  fixture.images.push({ ...fixture.images[0] });

  assert.throws(
    () => validateReviewEvidence(fixture.products, fixture.images, fixture.reviews),
    /duplicate image ID: fixture-image/i,
  );
});

test("validateReviewEvidence rejects duplicate review product-image keys", async () => {
  const { validateReviewEvidence } = await import("./render-semantic-review.mjs");
  const fixture = evidenceFixture();
  fixture.reviews.push({ ...fixture.reviews[0] });

  assert.throws(
    () => validateReviewEvidence(fixture.products, fixture.images, fixture.reviews),
    /duplicate review key: fixture-product.*fixture-image/i,
  );
});

test("validateReviewEvidence rejects an image assigned to a different product", async () => {
  const { validateReviewEvidence } = await import("./render-semantic-review.mjs");
  const fixture = evidenceFixture();
  fixture.images[0].productHandle = "other-product";

  assert.throws(
    () => validateReviewEvidence(fixture.products, fixture.images, fixture.reviews),
    /image fixture-image belongs to other-product, not fixture-product/i,
  );
});

test("validateReviewEvidence requires the product to reference the reviewed image", async () => {
  const { validateReviewEvidence } = await import("./render-semantic-review.mjs");
  const fixture = evidenceFixture();
  fixture.products[0].imageIds = ["another-image"];

  assert.throws(
    () => validateReviewEvidence(fixture.products, fixture.images, fixture.reviews),
    /product fixture-product does not reference image fixture-image/i,
  );
});

test("validateReviewEvidence rejects a review for a missing product", async () => {
  const { validateReviewEvidence } = await import("./render-semantic-review.mjs");
  const fixture = evidenceFixture();
  fixture.products = [];

  assert.throws(
    () => validateReviewEvidence(fixture.products, fixture.images, fixture.reviews),
    /review references missing product: fixture-product/i,
  );
});

test("validateReviewEvidence rejects a review for a missing image", async () => {
  const { validateReviewEvidence } = await import("./render-semantic-review.mjs");
  const fixture = evidenceFixture();
  fixture.images = [];

  assert.throws(
    () => validateReviewEvidence(fixture.products, fixture.images, fixture.reviews),
    /review references missing image: fixture-image/i,
  );
});

test("validateLocalImages accepts a recorded relative regular file inside the workspace", async () => {
  const { validateLocalImages } = await import("./render-semantic-review.mjs");
  const workspace = await mkdtemp(path.join(os.tmpdir(), "semantic-review-image-valid-"));
  const localPath = path.join("public", "fixture.jpg");
  const imagePath = path.join(workspace, localPath);
  await mkdir(path.dirname(imagePath), { recursive: true });
  await writeFile(imagePath, "fixture image bytes");

  const resolved = await validateLocalImages([{ id: "fixture-image", localPath }], workspace);

  assert.equal(resolved.get("fixture-image"), imagePath);
});

test("validateLocalImages rejects absolute, traversal, other-drive, and UNC paths", async () => {
  const { validateLocalImages } = await import("./render-semantic-review.mjs");
  const parent = await mkdtemp(path.join(os.tmpdir(), "semantic-review-image-outside-"));
  const workspace = path.join(parent, "workspace");
  const outsidePath = path.join(parent, "outside.jpg");
  await mkdir(workspace);
  await writeFile(outsidePath, "outside image bytes");
  const unsafePaths = [
    outsidePath,
    path.join("..", "outside.jpg"),
    "Z:\\outside.jpg",
    "\\\\server\\share\\outside.jpg",
  ];

  for (const localPath of unsafePaths) {
    await assert.rejects(
      validateLocalImages([{ id: "fixture-image", localPath }], workspace),
      /localPath must be relative and stay inside the workspace/i,
    );
  }
});

test("validateLocalImages rejects a missing recorded image file", async () => {
  const { validateLocalImages } = await import("./render-semantic-review.mjs");
  const workspace = await mkdtemp(path.join(os.tmpdir(), "semantic-review-image-missing-"));

  await assert.rejects(
    validateLocalImages([{ id: "fixture-image", localPath: "public/missing.jpg" }], workspace),
    /image fixture-image localPath does not exist as a regular local file/i,
  );
});

test("validateLocalImages rejects a symlink or junction ancestor", async (context) => {
  const { validateLocalImages } = await import("./render-semantic-review.mjs");
  const parent = await mkdtemp(path.join(os.tmpdir(), "semantic-review-image-link-"));
  const workspace = path.join(parent, "workspace");
  const outsideDirectory = path.join(parent, "outside-images");
  const linkedDirectory = path.join(workspace, "public");
  await mkdir(workspace);
  await mkdir(outsideDirectory);
  await writeFile(path.join(outsideDirectory, "fixture.jpg"), "linked image bytes");
  try {
    await symlink(outsideDirectory, linkedDirectory, process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if (["EPERM", "EACCES", "UNKNOWN"].includes(error?.code)) {
      context.skip(`OS denied link creation: ${error.code}`);
      return;
    }
    throw error;
  }

  await assert.rejects(
    validateLocalImages([{ id: "fixture-image", localPath: "public/fixture.jpg" }], workspace),
    /image fixture-image localPath contains a symlink, junction, or reparse point/i,
  );
});

test("validateLocalImages rejects a final image symlink", async (context) => {
  const { validateLocalImages } = await import("./render-semantic-review.mjs");
  const workspace = await mkdtemp(path.join(os.tmpdir(), "semantic-review-image-final-link-"));
  const publicDirectory = path.join(workspace, "public");
  const targetPath = path.join(publicDirectory, "target.jpg");
  const linkedPath = path.join(publicDirectory, "fixture.jpg");
  await mkdir(publicDirectory);
  await writeFile(targetPath, "linked image bytes");
  try {
    await symlink(targetPath, linkedPath, "file");
  } catch (error) {
    if (["EPERM", "EACCES", "UNKNOWN"].includes(error?.code)) {
      context.skip(`OS denied file-link creation: ${error.code}`);
      return;
    }
    throw error;
  }

  await assert.rejects(
    validateLocalImages([{ id: "fixture-image", localPath: "public/fixture.jpg" }], workspace),
    /image fixture-image localPath contains a symlink, junction, or reparse point/i,
  );
});

test("renderReviewHtml escapes recorded values and emits deterministic sheet layout metadata", async () => {
  const { renderReviewHtml } = await import("./render-semantic-review.mjs");
  const row = {
    productTitle: "Ink <Bottle>",
    productHandle: "ink-&-bottle",
    sourceProductTitle: 'Recorded "Source"',
    sourceProductUrl: "https://example.test/product?a=1&b=2",
    observedImageSubject: "Bottle </dd><script>alert(1)</script>",
    imageId: "image-'one'",
    decision: "rejected",
    imageSrc: "/images/a&b.jpg",
  };

  const html = renderReviewHtml([row], { columns: 2, rows: 2 });

  assert.match(html, /data-columns="2" data-rows="2" data-items-per-sheet="4"/);
  assert.match(html, /data-sheet-index="1" data-sheet-count="1"/);
  assert.match(html, /Ink &lt;Bottle&gt;/);
  assert.match(html, /ink-&amp;-bottle/);
  assert.match(html, /Recorded &quot;Source&quot;/);
  assert.match(html, /product\?a=1&amp;b=2/);
  assert.match(html, /Bottle &lt;\/dd&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /image-&#39;one&#39;/);
  assert.match(html, /src="\/images\/a&amp;b\.jpg"/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
});

test("renderReviewHtml rejects unsafe sheet dimensions before layout arithmetic", async () => {
  const { renderReviewHtml } = await import("./render-semantic-review.mjs");

  for (const columns of [0, -1, "2", 9, Number.POSITIVE_INFINITY]) {
    assert.throws(
      () => renderReviewHtml([], { columns, rows: 2 }),
      /columns must be an integer from 1 to 8/i,
    );
  }
  for (const rows of [0, -1, "2", 9, Number.NaN]) {
    assert.throws(
      () => renderReviewHtml([], { columns: 2, rows }),
      /rows must be an integer from 1 to 8/i,
    );
  }
});

test("renderReviewHtml rejects a missing local image reference instead of emitting a placeholder src", async () => {
  const { renderReviewHtml } = await import("./render-semantic-review.mjs");
  const row = {
    productTitle: "Recorded product",
    productHandle: "recorded-product",
    sourceProductTitle: "Recorded source",
    sourceProductUrl: "https://example.test/product",
    observedImageSubject: "Recorded subject.",
    imageId: "recorded-image",
    decision: "pending",
    imageSrc: null,
  };

  assert.throws(() => renderReviewHtml([row]), /imageSrc is required for recorded-image/i);
  assert.throws(
    () => renderReviewHtml([{ ...row, imageSrc: "Unknown / not recorded" }]),
    /imageSrc is required for recorded-image/i,
  );
});

test("four cards use one sheet while five cards use two indexed sheets", async () => {
  const { renderReviewHtml } = await import("./render-semantic-review.mjs");
  const rows = Array.from({ length: 5 }, (_, index) => ({
    productTitle: `Product ${index}`,
    productHandle: `product-${index}`,
    sourceProductTitle: `Source ${index}`,
    sourceProductUrl: `https://example.test/product-${index}`,
    observedImageSubject: `Recorded subject ${index}.`,
    imageId: `image-${index}`,
    decision: "pending",
    imageSrc: `../../public/image-${index}.jpg`,
  }));

  const fourCards = renderReviewHtml(rows.slice(0, 4));
  const fiveCards = renderReviewHtml(rows);

  assert.equal((fourCards.match(/<section class="contact-sheet"/g) ?? []).length, 1);
  assert.match(fourCards, /data-sheet-index="1" data-sheet-count="1"/);
  assert.equal((fiveCards.match(/<section class="contact-sheet"/g) ?? []).length, 2);
  assert.match(fiveCards, /data-sheet-index="1" data-sheet-count="2"/);
  assert.match(fiveCards, /data-sheet-index="2" data-sheet-count="2"/);
});

test("only canonical credential-free HTTP source URLs are clickable", async () => {
  const { renderReviewHtml } = await import("./render-semantic-review.mjs");
  const baseRow = {
    productTitle: "Recorded product",
    productHandle: "recorded-product",
    sourceProductTitle: "Recorded source",
    observedImageSubject: "Recorded subject.",
    imageId: "recorded-image",
    decision: "rejected",
    imageSrc: "../../public/recorded.jpg",
  };
  const urls = [
    "https://example.test/product",
    "javascript:alert(1)",
    "data:text/html,unsafe",
    "file:///C:/private.txt",
    "https://user:secret@example.test/product",
    "HTTPS://EXAMPLE.TEST/product",
  ];
  const html = renderReviewHtml(urls.map((sourceProductUrl, index) => ({
    ...baseRow,
    productHandle: `${baseRow.productHandle}-${index}`,
    imageId: `${baseRow.imageId}-${index}`,
    sourceProductUrl,
  })));

  assert.match(html, /<a href="https:\/\/example\.test\/product">https:\/\/example\.test\/product<\/a>/);
  for (const unsafeUrl of urls.slice(1)) {
    const escaped = unsafeUrl.replaceAll("&", "&amp;");
    assert.match(html, new RegExp(`<span class="source-url">${escaped.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</span>`));
  }
  assert.doesNotMatch(html, /href="(?:javascript:|data:|file:|https:\/\/user:)/i);
});

test("the CLI is deterministic and never writes to decision inputs", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-render-"));
  const productsPath = path.join(directory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "decisions.json");
  const outputPath = path.join(directory, "output", "local-semantic-review", "contact-sheets.html");
  const localImagePath = path.join(directory, "public", "fixture.jpg");
  await mkdir(path.dirname(localImagePath), { recursive: true });
  await writeFile(localImagePath, "fixture image bytes");
  const fixtures = {
    [productsPath]: [{
      handle: "fixture-product",
      title: "Fixture Product",
      imageIds: ["fixture-image"],
    }],
    [imagesPath]: [{
      id: "fixture-image",
      productHandle: "fixture-product",
      sourcePageUrl: "https://source.example/fixture",
      src: "/fixture.jpg",
      localPath: "public/fixture.jpg",
    }],
    [reviewsPath]: [{
      productHandle: "fixture-product",
      imageId: "fixture-image",
      observedSubject: "Recorded fixture subject.",
      decision: "pending",
    }],
  };
  for (const [filePath, value] of Object.entries(fixtures)) {
    await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
  }
  const before = await Promise.all(
    Object.keys(fixtures).map((filePath) => readFile(filePath, "utf8")),
  );
  const argumentsList = [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ];

  const first = spawnSync(process.execPath, argumentsList, { cwd: directory, encoding: "utf8" });
  assert.equal(first.status, 0, first.stderr);
  assert.equal(existsSync(outputPath), true, "CLI must create the requested contact sheet");
  const firstOutput = await readFile(outputPath, "utf8");
  const second = spawnSync(process.execPath, argumentsList, { cwd: directory, encoding: "utf8" });
  assert.equal(second.status, 0, second.stderr);
  const secondOutput = await readFile(outputPath, "utf8");

  assert.equal(secondOutput, firstOutput);
  assert.deepEqual(
    await Promise.all(Object.keys(fixtures).map((filePath) => readFile(filePath, "utf8"))),
    before,
  );
  assert.match(firstOutput, /Pending \/ unreviewed/);
  assert.doesNotMatch(firstOutput, /approved/i);
  assert.match(firstOutput, /src="\.\.\/\.\.\/public\/fixture\.jpg"/);
});

test("the CLI rejects output paths outside the isolated local review directory", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-output-guard-"));
  const productsPath = path.join(directory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "semantic-review.json");
  await writeFile(productsPath, "[]\n");
  await writeFile(imagesPath, "[]\n");
  await writeFile(reviewsPath, "[]\n");
  const before = await readFile(reviewsPath, "utf8");

  const result = spawnSync(process.execPath, [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", reviewsPath,
  ], { cwd: directory, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output must stay inside/i);
  assert.equal(await readFile(reviewsPath, "utf8"), before);
});

test("renderSemanticReview does not allow callers to override the fixed output root", async () => {
  const { renderSemanticReview } = await import("./render-semantic-review.mjs");
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-output-root-"));

  await assert.rejects(
    renderSemanticReview({
      productsPath: path.join(directory, "missing-products.json"),
      imagesPath: path.join(directory, "missing-images.json"),
      reviewsPath: path.join(directory, "missing-reviews.json"),
      outputPath: path.join(directory, "escaped.html"),
      workspaceRoot: directory,
      outputRoot: directory,
    }),
    new RegExp(`output must stay inside.*${path.join("output", "local-semantic-review").replaceAll("\\", "\\\\")}`, "i"),
  );
});

test("the CLI rejects a direct same-path alias between output and an input", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-output-alias-"));
  const outputPath = path.join(directory, "output", "local-semantic-review", "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "reviews.json");
  const fixture = evidenceFixture();
  await mkdir(path.dirname(outputPath), { recursive: true });
  await mkdir(path.join(directory, "public"));
  await writeFile(path.join(directory, "public", "fixture.jpg"), "fixture image bytes");
  await writeFile(outputPath, `${JSON.stringify(fixture.products)}\n`);
  await writeFile(imagesPath, `${JSON.stringify(fixture.images)}\n`);
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);
  const before = await readFile(outputPath, "utf8");

  const result = spawnSync(process.execPath, [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", outputPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ], { cwd: directory, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output aliases an input file/i);
  assert.equal(await readFile(outputPath, "utf8"), before);
});

test("the CLI rejects an output hard link to an input file", async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-output-hardlink-"));
  const productsPath = path.join(directory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "reviews.json");
  const outputPath = path.join(directory, "output", "local-semantic-review", "review.html");
  const fixture = evidenceFixture();
  await mkdir(path.dirname(outputPath), { recursive: true });
  await mkdir(path.join(directory, "public"));
  await writeFile(path.join(directory, "public", "fixture.jpg"), "fixture image bytes");
  await writeFile(productsPath, `${JSON.stringify(fixture.products)}\n`);
  await writeFile(imagesPath, `${JSON.stringify(fixture.images)}\n`);
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);
  try {
    await link(productsPath, outputPath);
  } catch (error) {
    if (["EPERM", "EACCES", "ENOTSUP"].includes(error?.code)) {
      context.skip(`OS denied hard-link creation: ${error.code}`);
      return;
    }
    throw error;
  }
  const before = await readFile(productsPath, "utf8");

  const result = spawnSync(process.execPath, [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ], { cwd: directory, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output (?:aliases an input file|must not be a hard link)/i);
  assert.equal(await readFile(productsPath, "utf8"), before);
});

test("the CLI rejects a symlink or junction in the output path", async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-output-junction-"));
  const productsPath = path.join(directory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "reviews.json");
  const outputDirectory = path.join(directory, "output");
  const outsideDirectory = path.join(directory, "outside-output");
  const linkedOutputRoot = path.join(outputDirectory, "local-semantic-review");
  const outputPath = path.join(linkedOutputRoot, "review.html");
  const fixture = evidenceFixture();
  await mkdir(outputDirectory);
  await mkdir(outsideDirectory);
  await mkdir(path.join(directory, "public"));
  await writeFile(path.join(directory, "public", "fixture.jpg"), "fixture image bytes");
  await writeFile(productsPath, `${JSON.stringify(fixture.products)}\n`);
  await writeFile(imagesPath, `${JSON.stringify(fixture.images)}\n`);
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);
  try {
    await symlink(outsideDirectory, linkedOutputRoot, process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if (["EPERM", "EACCES", "UNKNOWN"].includes(error?.code)) {
      context.skip(`OS denied output-link creation: ${error.code}`);
      return;
    }
    throw error;
  }

  const result = spawnSync(process.execPath, [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ], { cwd: directory, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output path contains a symlink, junction, or reparse point/i);
  assert.equal(existsSync(path.join(outsideDirectory, "review.html")), false);
});

test("the CLI rejects a final output symlink or junction", async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-output-final-link-"));
  const productsPath = path.join(directory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "reviews.json");
  const outputRoot = path.join(directory, "output", "local-semantic-review");
  const outsideDirectory = path.join(directory, "outside-output");
  const outputPath = path.join(outputRoot, "review.html");
  const fixture = evidenceFixture();
  await mkdir(outputRoot, { recursive: true });
  await mkdir(outsideDirectory);
  await mkdir(path.join(directory, "public"));
  await writeFile(path.join(directory, "public", "fixture.jpg"), "fixture image bytes");
  await writeFile(productsPath, `${JSON.stringify(fixture.products)}\n`);
  await writeFile(imagesPath, `${JSON.stringify(fixture.images)}\n`);
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);
  try {
    await symlink(outsideDirectory, outputPath, process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if (["EPERM", "EACCES", "UNKNOWN"].includes(error?.code)) {
      context.skip(`OS denied final output-link creation: ${error.code}`);
      return;
    }
    throw error;
  }

  const result = spawnSync(process.execPath, [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ], { cwd: directory, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output path contains a symlink, junction, or reparse point/i);
});

test("the CLI rejects a realpath alias between output and an input", async (context) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-output-real-alias-"));
  const outputRoot = path.join(directory, "output", "local-semantic-review");
  const outputPath = path.join(outputRoot, "products.json");
  const inputAliasDirectory = path.join(directory, "input-alias");
  const productsPath = path.join(inputAliasDirectory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "reviews.json");
  const fixture = evidenceFixture();
  await mkdir(outputRoot, { recursive: true });
  await mkdir(path.join(directory, "public"));
  await writeFile(path.join(directory, "public", "fixture.jpg"), "fixture image bytes");
  await writeFile(outputPath, `${JSON.stringify(fixture.products)}\n`);
  await writeFile(imagesPath, `${JSON.stringify(fixture.images)}\n`);
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);
  try {
    await symlink(outputRoot, inputAliasDirectory, process.platform === "win32" ? "junction" : "dir");
  } catch (error) {
    if (["EPERM", "EACCES", "UNKNOWN"].includes(error?.code)) {
      context.skip(`OS denied input-alias link creation: ${error.code}`);
      return;
    }
    throw error;
  }
  const before = await readFile(outputPath, "utf8");

  const result = spawnSync(process.execPath, [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ], { cwd: directory, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /output aliases an input file/i);
  assert.equal(await readFile(outputPath, "utf8"), before);
});

test("the CLI refuses changed output and leaves no temporary file", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-safe-write-"));
  const productsPath = path.join(directory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "reviews.json");
  const outputRoot = path.join(directory, "output", "local-semantic-review");
  const outputPath = path.join(outputRoot, "review.html");
  const fixture = evidenceFixture();
  await mkdir(path.join(directory, "public"));
  await writeFile(path.join(directory, "public", "fixture.jpg"), "fixture image bytes");
  await writeFile(productsPath, `${JSON.stringify(fixture.products)}\n`);
  await writeFile(imagesPath, `${JSON.stringify(fixture.images)}\n`);
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);
  const argumentsList = [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ];
  const first = spawnSync(process.execPath, argumentsList, { cwd: directory, encoding: "utf8" });
  assert.equal(first.status, 0, first.stderr);
  const before = await readFile(outputPath, "utf8");
  fixture.reviews[0].observedSubject = "Changed recorded subject.";
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);

  const second = spawnSync(process.execPath, argumentsList, { cwd: directory, encoding: "utf8" });

  assert.notEqual(second.status, 0);
  assert.match(second.stderr, /refusing to replace existing output with different content/i);
  assert.equal(await readFile(outputPath, "utf8"), before);
  assert.deepEqual(await readdir(outputRoot), ["review.html"]);
});

test("the CLI rejects ambiguous evidence before creating output", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "semantic-review-evidence-cli-"));
  const productsPath = path.join(directory, "products.json");
  const imagesPath = path.join(directory, "images.json");
  const reviewsPath = path.join(directory, "reviews.json");
  const outputPath = path.join(directory, "output", "local-semantic-review", "review.html");
  const fixture = evidenceFixture();
  fixture.products.push({ ...fixture.products[0] });
  await mkdir(path.join(directory, "public"));
  await writeFile(path.join(directory, "public", "fixture.jpg"), "fixture image bytes");
  await writeFile(productsPath, `${JSON.stringify(fixture.products)}\n`);
  await writeFile(imagesPath, `${JSON.stringify(fixture.images)}\n`);
  await writeFile(reviewsPath, `${JSON.stringify(fixture.reviews)}\n`);

  const result = spawnSync(process.execPath, [
    path.join(process.cwd(), "scripts/catalog/concepts/render-semantic-review.mjs"),
    "--products", productsPath,
    "--images", imagesPath,
    "--reviews", reviewsPath,
    "--output", outputPath,
  ], { cwd: directory, encoding: "utf8" });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /duplicate product handle/i);
  assert.equal(existsSync(outputPath), false);
});

test("the decision template is pending and fails the approval contract until completed", async () => {
  const templatePath = path.join(process.cwd(), "data/catalog/concepts/review-template.json");
  assert.equal(existsSync(templatePath), true, "review template must exist");
  const template = JSON.parse(await readFile(templatePath, "utf8"));
  const { validateSemanticReview } = await import("./validate-semantic-review.mjs");

  assert.equal(template.nonCommerce, true);
  assert.equal(template.record.decision, "pending");
  assert.equal(template.record.reviewer, "");
  assert.equal(template.record.reviewedAt, "");
  assert.equal(template.record.exactProductMatch, null);
  assert.equal(template.record.exactVariantMatch, null);
  assert.equal(JSON.stringify(template).includes('"approved"'), false);

  const validation = validateSemanticReview(
    [template.record],
    [{ handle: "", sourceProductUrl: "", variants: [] }],
    [{ id: "", productHandle: "", sourceUrl: "" }],
  );
  assert.equal(validation.summary.approved, 0);
  assert.match(validation.errors.join("\n"), /decision must be approved or rejected/i);
  assert.match(validation.errors.join("\n"), /reviewer is required/i);
});
