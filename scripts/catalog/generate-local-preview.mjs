import { copyFile, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PREVIEW_NOTICE = "Local preview – source facts may be incomplete.";

const CATEGORY_RULES = [
  ["Stickers & Stamps", /\b(sticker|stamp)s?\b/i],
  ["Washi Tape", /\b(washi|masking tape|paper tape)\b/i],
  ["Fountain Pens", /\bfountain pen\b/i],
  ["Inks", /\bink\b/i],
  ["Ballpoint & Rollerball Pens", /\b(ballpoint|rollerball)\b/i],
  ["Paper", /\b(notebook|journal|paper|sketchbook|swatchbook)\b/i],
  ["Desk Accessories", /\b(inkwell|pen stand|desk)\b/i],
  ["Leather Accessories", /\bleather\b/i],
];

const CATEGORY_FALLBACK_PRICES = {
  "Fountain Pens": 95,
  Inks: 25,
  "Ballpoint & Rollerball Pens": 35,
  Paper: 20,
  "Desk Accessories": 45,
  "Leather Accessories": 55,
  "Stickers & Stamps": 8,
  "Washi Tape": 10,
};

const CATEGORY_INVENTORY_LIMITS = {
  "Fountain Pens": 3,
  Inks: 12,
  "Ballpoint & Rollerball Pens": 12,
  Paper: 12,
  "Desk Accessories": 6,
  "Leather Accessories": 3,
  "Stickers & Stamps": 12,
  "Washi Tape": 12,
};

const SOURCE_CURRENCIES = {
  "ferris-wheel-press": "CAD",
  "atlas-stationers": "USD",
  truphae: "USD",
};

function categoryFor(title) {
  return CATEGORY_RULES.find(([, rule]) => rule.test(title))?.[0] ?? null;
}

function isSafeSegment(value) {
  return typeof value === "string" && /^[A-Za-z0-9._-]+$/.test(value) && value !== "." && value !== "..";
}

function isRecordedUrl(value) {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function compareProducts(left, right) {
  for (const key of ["category", "source", "id"]) {
    if (left[key] < right[key]) return -1;
    if (left[key] > right[key]) return 1;
  }
  return 0;
}

function toPreviewProduct(product) {
  return {
    id: product.id,
    source: product.source,
    localVariantId: product.localVariantId,
    category: product.category,
    title: product.title,
    vendor: product.vendor,
    price: product.price,
    currency: product.currency,
    priceKind: product.priceKind,
    image: product.image,
    images: product.images,
    imageAlt: product.imageAlt,
    sourceProductUrl: product.sourceProductUrl,
    inventoryLimit: product.inventoryLimit,
    stockStatus: product.stockStatus,
  };
}

async function isContainedRegularFile(candidateRoot, source, id, candidatePath) {
  const revisionDirectory = path.join(candidateRoot, source, id, "revisions");
  const relativeCandidatePath = path.relative(revisionDirectory, candidatePath);
  if (!relativeCandidatePath || relativeCandidatePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativeCandidatePath)) return false;

  let rootStat;
  try {
    rootStat = await lstat(candidateRoot);
  } catch {
    return false;
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return false;

  const components = [source, id, "revisions", ...relativeCandidatePath.split(path.sep)];
  let currentPath = candidateRoot;
  for (const [index, component] of components.entries()) {
    currentPath = path.join(currentPath, component);
    let stat;
    try {
      stat = await lstat(currentPath);
    } catch {
      return false;
    }
    if (stat.isSymbolicLink()) return false;
    if (index === components.length - 1) return stat.isFile();
    if (!stat.isDirectory()) return false;
  }
  return false;
}

async function selectedProduct(root, record, maxImages) {
  const product = record?.candidate?.product;
  const { id, source } = record ?? {};
  if (!isSafeSegment(id) || !isSafeSegment(source)) return null;
  if (typeof product?.title !== "string" || !product.title.trim()) return null;
  if (typeof product?.vendor !== "string" || !product.vendor.trim()) return null;
  if (!isRecordedUrl(product.sourceProductUrl)) return null;
  const category = categoryFor(product.title);
  if (!category) return null;

  const currency = SOURCE_CURRENCIES[source]
    ?? (typeof product.currency === "string" && product.currency.trim() ? product.currency : null);
  if (!currency) return null;
  const price = Number.isFinite(product.price) && product.price >= 0
    ? (product.priceScale === "minor" ? product.price / 100 : product.price)
    : CATEGORY_FALLBACK_PRICES[category];

  const eligibleImages = (product.images ?? []).filter((candidate) =>
    candidate?.status === "eligible"
    && Math.max(candidate.width ?? 0, candidate.height ?? 0) >= 1600
    && typeof candidate.candidatePath === "string",
  );
  if (!eligibleImages.length) return null;

  const candidateRoot = path.resolve(root, "data/catalog/candidates");
  const revisionDirectory = path.join(candidateRoot, source, id, "revisions");
  const files = [];
  for (const image of eligibleImages) {
    if (files.length >= maxImages) break;
    const candidatePath = path.resolve(revisionDirectory, image.candidatePath);
    if (!await isContainedRegularFile(candidateRoot, source, id, candidatePath)) continue;
    const extension = path.extname(candidatePath);
    if (!extension) continue;
    files.push({ candidatePath, outputRelativePath: path.join(source, id, `${files.length + 1}${extension}`) });
  }
  if (!files.length) return null;

  const imagePaths = files.map(({ outputRelativePath }) => `/products/local-preview/${outputRelativePath.split(path.sep).join("/")}`);
  const inventoryLimit = CATEGORY_INVENTORY_LIMITS[category];
  return {
    id,
    source,
    localVariantId: `local-${source}-${id}`,
    category,
    title: product.title,
    vendor: product.vendor,
    price,
    currency,
    priceKind: "estimated",
    image: imagePaths[0],
    images: imagePaths,
    imageAlt: product.title,
    sourceProductUrl: product.sourceProductUrl,
    inventoryLimit,
    stockStatus: inventoryLimit <= 3 ? "low-stock" : "in-stock",
    files,
  };
}

export function renderLocalPreviewModule(products) {
  const serialized = products.map(toPreviewProduct);
  return `// Generated by scripts/catalog/generate-local-preview.mjs. Do not edit.\n\nexport type LocalPreviewProduct = {\n  id: string;\n  source: string;\n  localVariantId: string;\n  category: string;\n  title: string;\n  vendor: string;\n  price: number;\n  currency: string;\n  priceKind: "estimated";\n  image: string;\n  images: string[];\n  imageAlt: string;\n  sourceProductUrl: string;\n  inventoryLimit: number;\n  stockStatus: "in-stock" | "low-stock";\n};\n\nexport const previewProducts: LocalPreviewProduct[] = ${JSON.stringify(serialized, null, 2)};\n`;
}

export async function generateLocalPreview({
  root = process.cwd(),
  manifestPath = path.join(root, "data/catalog/review-manifest.json"),
  outputPath = path.join(root, "src/data/catalog.preview.generated.ts"),
  publicPath = path.join(root, "public/products/local-preview"),
  cap = 40,
  maxImages = 2,
} = {}) {
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const candidates = (await Promise.all((manifest.records ?? []).map((record) => selectedProduct(root, record, maxImages)))).filter(Boolean);
  const categoryCounts = new Map();
  const products = candidates.sort(compareProducts).filter((product) => {
    const count = categoryCounts.get(product.category) ?? 0;
    if (count >= cap) return false;
    categoryCounts.set(product.category, count + 1);
    return true;
  });

  await rm(publicPath, { recursive: true, force: true });
  await mkdir(publicPath, { recursive: true });
  await Promise.all(products.flatMap(({ files }) => files.map(async ({ candidatePath, outputRelativePath }) => {
    const target = path.join(publicPath, outputRelativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(candidatePath, target);
  })));
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, renderLocalPreviewModule(products), "utf8");
  return products.map(toPreviewProduct);
}

async function main() {
  const products = await generateLocalPreview();
  console.log(`Generated local preview products=${products.length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
