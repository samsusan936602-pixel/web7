import { randomUUID } from "node:crypto";
import { link, lstat, mkdir, open, readFile, realpath, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MISSING = "Unknown / not recorded";

function recorded(...values) {
  return values.find((value) => typeof value === "string" && value.trim().length > 0) ?? MISSING;
}

export function validateReviewEvidence(products, images, reviews) {
  const handles = new Set();
  const productsByHandle = new Map();
  for (const product of products) {
    if (handles.has(product.handle)) {
      throw new Error(`Duplicate product handle: ${product.handle}`);
    }
    handles.add(product.handle);
    productsByHandle.set(product.handle, product);
  }
  const imageIds = new Set();
  const imagesById = new Map();
  for (const image of images) {
    if (imageIds.has(image.id)) {
      throw new Error(`Duplicate image ID: ${image.id}`);
    }
    imageIds.add(image.id);
    imagesById.set(image.id, image);
  }
  const reviewKeys = new Set();
  for (const review of reviews) {
    const key = `${review.productHandle}\u0000${review.imageId}`;
    if (reviewKeys.has(key)) {
      throw new Error(`Duplicate review key: ${review.productHandle} / ${review.imageId}`);
    }
    reviewKeys.add(key);
    const product = productsByHandle.get(review.productHandle);
    if (!product) {
      throw new Error(`Review references missing product: ${review.productHandle}`);
    }
    const image = imagesById.get(review.imageId);
    if (!image) {
      throw new Error(`Review references missing image: ${review.imageId}`);
    }
    if (image && image.productHandle !== review.productHandle) {
      throw new Error(`Image ${review.imageId} belongs to ${image.productHandle}, not ${review.productHandle}`);
    }
    if (!Array.isArray(product.imageIds) || !product.imageIds.includes(review.imageId)) {
      throw new Error(`Product ${review.productHandle} does not reference image ${review.imageId}`);
    }
  }
}

async function linkedPathEntry(basePath, targetPath) {
  const relative = path.relative(basePath, targetPath);
  let current = basePath;
  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);
    try {
      if ((await lstat(current)).isSymbolicLink()) return current;
    } catch (error) {
      if (error?.code === "ENOENT") return null;
      throw error;
    }
  }
  return null;
}

export async function validateLocalImages(images, workspaceRoot) {
  const workspace = path.resolve(workspaceRoot);
  const resolvedImages = new Map();
  for (const image of images) {
    if (typeof image.localPath !== "string" || image.localPath.trim().length === 0) {
      throw new Error(`Image ${image.id} localPath must be a recorded relative path`);
    }
    const imagePath = path.resolve(workspace, image.localPath);
    if (path.isAbsolute(image.localPath) || !insideDirectory(workspace, imagePath)) {
      throw new Error(`Image ${image.id} localPath must be relative and stay inside the workspace`);
    }
    let imageStat;
    try {
      imageStat = await lstat(imagePath);
    } catch (error) {
      if (error?.code === "ENOENT") {
        throw new Error(`Image ${image.id} localPath does not exist as a regular local file`);
      }
      throw error;
    }
    if (!imageStat.isFile() || imageStat.isSymbolicLink()) {
      throw new Error(`Image ${image.id} localPath must reference a regular local file`);
    }
    if (await linkedPathEntry(workspace, imagePath)) {
      throw new Error(`Image ${image.id} localPath contains a symlink, junction, or reparse point`);
    }
    resolvedImages.set(image.id, imagePath);
  }
  return resolvedImages;
}

export function buildReviewRows(products, images, reviews) {
  const productsByHandle = new Map(products.map((product) => [product.handle, product]));
  const imagesById = new Map(images.map((image) => [image.id, image]));

  return reviews
    .map((review) => {
      const product = productsByHandle.get(review.productHandle) ?? {};
      const image = imagesById.get(review.imageId) ?? {};
      return {
        productTitle: recorded(product.title),
        productHandle: recorded(review.productHandle),
        sourceProductTitle: recorded(review.sourceProductTitle, image.sourceProductTitle),
        sourceProductUrl: recorded(review.sourceProductUrl, image.sourcePageUrl),
        observedImageSubject: recorded(review.observedSubject),
        imageId: recorded(review.imageId),
        decision: ["pending", "unreviewed"].includes(review.decision?.trim())
          ? "Pending / unreviewed"
          : recorded(review.decision) === MISSING ? "Pending / unreviewed" : review.decision,
        imageSrc: typeof image.localPath === "string" && image.localPath.trim().length > 0
          ? image.localPath
          : null,
      };
    })
    .sort((left, right) =>
      left.productHandle.localeCompare(right.productHandle, "en")
      || left.imageId.localeCompare(right.imageId, "en"),
    );
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function field(label, value) {
  return `<div class="field"><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`;
}

function safeSourceUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol)
      && url.username === ""
      && url.password === ""
      && url.href === value;
  } catch {
    return false;
  }
}

function renderCard(row) {
  const sourceUrl = escapeHtml(row.sourceProductUrl);
  const sourceUrlMarkup = safeSourceUrl(row.sourceProductUrl)
    ? `<a href="${sourceUrl}">${sourceUrl}</a>`
    : `<span class="source-url">${sourceUrl}</span>`;
  return `<article class="review-card">
<img class="review-image" src="${escapeHtml(row.imageSrc)}" alt="">
<dl>
${field("Product title", row.productTitle)}
${field("Handle", row.productHandle)}
${field("Source product title", row.sourceProductTitle)}
<div class="field"><dt>Source product URL</dt><dd>${sourceUrlMarkup}</dd></div>
${field("Observed image subject", row.observedImageSubject)}
${field("Image ID", row.imageId)}
${field("Decision", row.decision)}
</dl>
</article>`;
}

export function renderReviewHtml(reviewRows, { columns = 2, rows = 2 } = {}) {
  if (!Number.isInteger(columns) || columns < 1 || columns > 8) {
    throw new RangeError("columns must be an integer from 1 to 8");
  }
  if (!Number.isInteger(rows) || rows < 1 || rows > 8) {
    throw new RangeError("rows must be an integer from 1 to 8");
  }
  for (const row of reviewRows) {
    if (typeof row.imageSrc !== "string" || row.imageSrc.trim().length === 0 || row.imageSrc === MISSING) {
      throw new Error(`imageSrc is required for ${row.imageId}`);
    }
  }
  const perSheet = columns * rows;
  const sheets = [];
  for (let index = 0; index < reviewRows.length; index += perSheet) {
    sheets.push(reviewRows.slice(index, index + perSheet));
  }
  const sheetCount = sheets.length;
  const content = sheets.map((sheet, index) => `<section class="contact-sheet" data-sheet-index="${index + 1}" data-sheet-count="${sheetCount}">
${sheet.map(renderCard).join("\n")}
</section>`).join("\n");

  return `<!doctype html>
<html lang="en" data-columns="${columns}" data-rows="${rows}" data-items-per-sheet="${perSheet}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Semantic review contact sheets</title>
<style>
:root { color-scheme: light; font-family: Arial, sans-serif; }
* { box-sizing: border-box; }
body { margin: 0; background: #eceae5; color: #181817; }
.contact-sheet { display: grid; grid-template-columns: repeat(${columns}, minmax(0, 1fr)); grid-template-rows: repeat(${rows}, minmax(0, 1fr)); gap: 12px; width: 297mm; min-height: 210mm; padding: 12mm; margin: 0 auto 12px; background: white; break-after: page; }
.review-card { display: grid; grid-template-columns: minmax(0, 42%) 1fr; gap: 12px; min-width: 0; border: 1px solid #bbb8b0; padding: 10px; }
.review-image { width: 100%; height: 100%; min-height: 0; object-fit: contain; background: #f4f2ed; }
dl { min-width: 0; margin: 0; }
.field { margin: 0 0 7px; }
dt { color: #5e5b55; font-size: 10px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
dd { margin: 1px 0 0; overflow-wrap: anywhere; font-size: 12px; line-height: 1.3; }
a { color: inherit; }
@page { size: A4 landscape; margin: 0; }
@media print { body { background: white; } .contact-sheet { margin: 0; } }
</style>
</head>
<body data-sheet-count="${sheetCount}">
${content}
</body>
</html>
`;
}

function option(argumentsList, name, fallback) {
  const index = argumentsList.indexOf(name);
  return index === -1 ? fallback : argumentsList[index + 1];
}

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function writeNewOrIdenticalFile(outputPath, content) {
  const directory = path.dirname(outputPath);
  await mkdir(directory, { recursive: true });
  const temporaryPath = path.join(directory, `.${path.basename(outputPath)}.${randomUUID()}.tmp`);
  let handle;
  try {
    handle = await open(temporaryPath, "wx", 0o600);
    await handle.writeFile(content, "utf8");
    await handle.sync();
    await handle.close();
    handle = undefined;

    try {
      await link(temporaryPath, outputPath);
      return "created";
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
      const outputStat = await lstat(outputPath);
      if (!outputStat.isFile() || outputStat.isSymbolicLink() || outputStat.nlink > 1) {
        throw new Error("Refusing unsafe existing output target");
      }
      if (await readFile(outputPath, "utf8") === content) return "unchanged";
      throw new Error("Refusing to replace existing output with different content");
    }
  } finally {
    if (handle) await handle.close().catch(() => {});
    await unlink(temporaryPath).catch((error) => {
      if (error?.code !== "ENOENT") throw error;
    });
  }
}

function insideDirectory(directory, candidate) {
  const relative = path.relative(directory, candidate);
  return relative.length > 0
    && relative !== ".."
    && !relative.startsWith(`..${path.sep}`)
    && !path.isAbsolute(relative);
}

function samePath(left, right) {
  const leftPath = path.resolve(left);
  const rightPath = path.resolve(right);
  return process.platform === "win32"
    ? leftPath.toLowerCase() === rightPath.toLowerCase()
    : leftPath === rightPath;
}

export async function renderSemanticReview({
  productsPath,
  imagesPath,
  reviewsPath,
  outputPath,
}) {
  const workspaceRoot = path.resolve(process.cwd());
  const outputRoot = path.join(workspaceRoot, "output", "local-semantic-review");
  const resolvedOutputPath = path.resolve(outputPath);
  if (!insideDirectory(outputRoot, resolvedOutputPath)) {
    throw new Error(`Output must stay inside the isolated local review directory: ${outputRoot}`);
  }
  const inputPaths = [productsPath, imagesPath, reviewsPath].map((filePath) => path.resolve(filePath));
  if (inputPaths.some((inputPath) => samePath(inputPath, resolvedOutputPath))) {
    throw new Error("Output aliases an input file");
  }
  if (await linkedPathEntry(workspaceRoot, path.dirname(resolvedOutputPath))) {
    throw new Error("Output path contains a symlink, junction, or reparse point");
  }
  try {
    const outputStat = await lstat(resolvedOutputPath);
    if (outputStat.isSymbolicLink()) {
      throw new Error("Output path contains a symlink, junction, or reparse point");
    }
    if (outputStat.nlink > 1) {
      throw new Error("Output must not be a hard link");
    }
    const realOutputPath = await realpath(resolvedOutputPath);
    for (const inputPath of inputPaths) {
      const [realInputPath, inputStat] = await Promise.all([
        realpath(inputPath),
        lstat(inputPath),
      ]);
      if (samePath(realInputPath, realOutputPath)
        || inputStat.dev === outputStat.dev && inputStat.ino === outputStat.ino) {
        throw new Error("Output aliases an input file");
      }
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const [products, images, reviews] = await Promise.all([
    readJson(productsPath),
    readJson(imagesPath),
    readJson(reviewsPath),
  ]);
  validateReviewEvidence(products, images, reviews);
  const localImages = await validateLocalImages(images, workspaceRoot);
  const reviewRows = buildReviewRows(products, images, reviews).map((row) => ({
    ...row,
    imageSrc: path.relative(path.dirname(resolvedOutputPath), localImages.get(row.imageId)).replaceAll("\\", "/"),
  }));
  const html = renderReviewHtml(reviewRows);
  await mkdir(path.dirname(resolvedOutputPath), { recursive: true });
  if (await linkedPathEntry(workspaceRoot, path.dirname(resolvedOutputPath))) {
    throw new Error("Output path contains a symlink, junction, or reparse point");
  }
  await writeNewOrIdenticalFile(resolvedOutputPath, html);
  return { outputPath: resolvedOutputPath, reviewCount: reviews.length };
}

async function main() {
  const root = process.cwd();
  const argumentsList = process.argv.slice(2);
  const result = await renderSemanticReview({
    productsPath: path.resolve(root, option(argumentsList, "--products", "data/catalog/concepts/products.json")),
    imagesPath: path.resolve(root, option(argumentsList, "--images", "data/catalog/concepts/image-manifest.json")),
    reviewsPath: path.resolve(root, option(argumentsList, "--reviews", "data/catalog/concepts/semantic-review.json")),
    outputPath: path.resolve(root, option(argumentsList, "--output", "output/local-semantic-review/semantic-review-contact-sheets.html")),
  });
  console.log(`Rendered ${result.reviewCount} review cards to ${result.outputPath}`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
