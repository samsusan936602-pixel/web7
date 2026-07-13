#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import path from "node:path";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { loadSourceRegistry } from "./source-registry.mjs";
import { isRobotsAllowed } from "./robots.mjs";
import { createFetcher } from "./fetcher.mjs";
import { discoverProductUrls } from "./discover.mjs";
import { parseFerrisWheelPressProduct } from "./adapters/ferris-wheel-press.mjs";
import { readCurrentCandidate, writeCandidateRevision, canonicalJson } from "./candidate-store.mjs";
import { buildReviewManifest } from "./review.mjs";
import { importApprovedCandidates } from "./import-local.mjs";
import { validateCatalog } from "../validate-catalog.mjs";
import { validateImageManifest } from "../validate-images.mjs";
import { buildStorefrontProducts, renderStorefrontModule } from "../generate-storefront.mjs";

const SOURCE_NAMES = new Set(["ferris-wheel-press"]);

function clean(message) {
  return String(message).replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
}

function parse(argv) {
  if (!Array.isArray(argv) || argv.some((value) => typeof value !== "string")) throw new Error("arguments must be strings");
  const [command, ...rest] = argv;
  if (!new Set(["crawl", "manifest", "import"]).has(command)) throw new Error("unknown command");
  const values = new Map();
  const switches = new Set();
  for (let index = 0; index < rest.length; index++) {
    const flag = rest[index];
    if (flag === "--dry-run") {
      if (switches.has(flag)) throw new Error(`duplicate flag: ${flag}`);
      switches.add(flag); continue;
    }
    if (flag !== "--source" && flag !== "--approval") throw new Error(`unknown flag: ${flag}`);
    if (values.has(flag)) throw new Error(`duplicate flag: ${flag}`);
    const value = rest[++index];
    if (!value || value.startsWith("--")) throw new Error(`${flag} requires a value`);
    values.set(flag, value);
  }
  if (command === "crawl") {
    if (values.has("--approval") || switches.size) throw new Error("crawl accepts only --source");
    const source = values.get("--source");
    if (!source) throw new Error("--source is required");
    if (!SOURCE_NAMES.has(source)) throw new Error("unknown source");
    return { command, options: { source } };
  }
  if (command === "manifest") {
    if (values.size || switches.size) throw new Error("manifest accepts no flags");
    return { command, options: {} };
  }
  if (values.has("--source")) throw new Error("import does not accept --source");
  const approvalPath = values.get("--approval");
  if (!approvalPath) throw new Error("--approval is required");
  return { command, options: { approvalPath, dryRun: switches.has("--dry-run") } };
}

export async function runCli(argv, deps) {
  let parsed;
  try { parsed = parse(argv); }
  catch (error) { return { exitCode: 2, summary: `usage error: ${clean(error.message)}` }; }
  try {
    if (parsed.command === "crawl") {
      const result = await deps.crawl(parsed.options);
      return { exitCode: 0, summary: `crawl ok source=${parsed.options.source} discovered=${result.discovered} written=${result.written} blocked=${result.blocked}` };
    }
    if (parsed.command === "manifest") {
      const result = await deps.manifest();
      return { exitCode: 0, summary: `manifest ok reviewable=${result.reviewable} needs-input=${result["needs-input"]} blocked=${result.blocked}` };
    }
    const result = await deps.importApproved(parsed.options);
    return { exitCode: 0, summary: `import ${parsed.options.dryRun ? "dry-run " : ""}ok added=${result.added} updated=${result.updated} unchanged=${result.unchanged}` };
  } catch (error) {
    return { exitCode: 1, summary: `${parsed.command} failed: ${clean(error.message)}` };
  }
}

export async function orchestrateCrawl({ sourceName, deps }) {
  const checkpoint = await deps.loadCheckpoint(sourceName) ?? { completed: [], failures: [] };
  checkpoint.completed = [...new Set(checkpoint.completed ?? [])].sort();
  checkpoint.failures = Array.isArray(checkpoint.failures) ? checkpoint.failures : [];
  const urls = [...new Set(await deps.discover({ checkpoint }))].sort();
  const completed = new Set(checkpoint.completed);
  const records = [];
  let blocked = 0;
  for (const url of urls) {
    if (completed.has(url)) continue;
    try {
      const html = await deps.fetchProduct(url);
      const parsed = await deps.parseProduct(html, url);
      const media = [];
      if (parsed.status === "reviewable") {
        for (const image of parsed.images ?? []) media.push(await deps.downloadMedia(image, parsed.id));
      }
      const candidate = await deps.buildCandidate({ parsed, media, url, sourceName });
      const revision = await deps.writeRevision(candidate);
      records.push({ candidate, ...revision });
      if (candidate.status === "blocked") blocked++;
      completed.add(url);
      checkpoint.completed = [...completed].sort();
      checkpoint.failures = checkpoint.failures.filter((failure) => failure.url !== url);
    } catch (error) {
      checkpoint.failures = checkpoint.failures.filter((failure) => failure.url !== url);
      checkpoint.failures.push({ url, error: clean(error.message) });
      checkpoint.failures.sort((a, b) => a.url < b.url ? -1 : a.url > b.url ? 1 : 0);
    }
    await deps.saveCheckpoint(checkpoint, sourceName);
  }
  const summary = await deps.writeManifest(records);
  return { discovered: urls.length, written: records.length, blocked, failed: checkpoint.failures.length, summary };
}

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(?:([A-Za-z]:))/, "$1")), "../../..");
const USER_AGENT = "SlowPaperCatalogCrawler/1.0";

async function defaultCrawl({ source: sourceName }) {
  const registry = await loadSourceRegistry(path.join(ROOT, "data/catalog/crawler-sources.json"));
  const source = registry.sources.find(({ host }) => sourceName === "ferris-wheel-press" && host === "ferriswheelpress.com");
  if (!source || source.concurrency !== 1 || source.delay < 750) throw new Error("source policy is missing or unsafe");
  const requests = [];
  const fetchPage = createFetcher({ fetchImpl: fetch, delayMs: source.delay, maxAttempts: 2, maxBytes: 3 * 1024 * 1024,
    sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)), timeoutMs: 20_000,
    userAgent: USER_AGENT, onRequest: (event) => requests.push(event) });
  const robotsText = await fetchPage(`https://${source.host}${source.robots}`, source);
  if (!isRobotsAllowed(robotsText, USER_AGENT, source.collection)) throw new Error("robots denied collection path");
  const candidateRoot = path.join(ROOT, "data/catalog/candidates");
  const checkpointPath = path.join(ROOT, "data/catalog/crawler-checkpoints/ferris-wheel-press.json");
  const readCheckpoint = async () => JSON.parse(await readFile(checkpointPath, "utf8")).crawl ?? { completed: [], failures: [] };
  const discovery = await discoverProductUrls({ source, robotsText, userAgent: USER_AGENT,
    fetchPage: (url) => fetchPage(url, source), checkpoint: await readFile(checkpointPath, "utf8").then(JSON.parse).catch(() => ({})).then((v) => v.discovery) });
  if (!discovery.productUrls.length) throw new Error("collection structure yielded no product links");
  return orchestrateCrawl({ sourceName, deps: {
    loadCheckpoint: () => readCheckpoint().catch(() => ({ completed: [], failures: [] })),
    saveCheckpoint: async (crawl) => { await mkdir(path.dirname(checkpointPath), { recursive: true });
      await writeFile(checkpointPath, canonicalJson({ discovery: discovery.checkpoint, crawl, requests })); },
    discover: async () => discovery.productUrls,
    fetchProduct: async (url) => { const pathname = new URL(url).pathname;
      if (!isRobotsAllowed(robotsText, USER_AGENT, pathname)) throw new Error(`robots denied product path: ${pathname}`);
      return fetchPage(url, source); },
    parseProduct: (html, url) => { const parsed = parseFerrisWheelPressProduct({ html, pageUrl: url, retrievedAt: new Date().toISOString() });
      if (!parsed.product.title || !parsed.supplier.productId) throw new Error("unexpected product structure");
      if (parsed.status === "reviewable") parsed = { ...parsed, status: "needs-input",
        decision: { ...parsed.decision, reason: "missing-verified-candidate-media" } };
      return { ...parsed, id: String(parsed.supplier.productId), images: parsed.product.images }; },
    downloadMedia: async () => { throw new Error("verified shared-scheduler media transport is unavailable"); },
    buildCandidate: ({ parsed, media, url }) => {
      const status = parsed.status === "reviewable" && media.length === 0 ? "needs-input" : parsed.status;
      const reasons = status === "needs-input" ? [parsed.decision.reason ?? "missing-verified-candidate-media"]
        : parsed.status === "blocked" ? [parsed.decision.reason] : [];
      return { source: sourceName, id: parsed.id, status, reasons, evidence: [{ field: "product", url }],
        product: { ...parsed.product, category: parsed.category, vendor: "Ferris Wheel Press", supplierProductId: parsed.supplier.productId,
          sourceProductUrl: url, images: media } };
    },
    writeRevision: (candidate) => writeCandidateRevision(candidate, candidateRoot),
    writeManifest: async () => defaultManifest(),
  } });
}

async function candidateRecords(candidateRoot) {
  const records = [];
  for (const source of await readdir(candidateRoot, { withFileTypes: true }).catch((error) => error.code === "ENOENT" ? [] : Promise.reject(error))) {
    if (!source.isDirectory()) continue;
    for (const id of await readdir(path.join(candidateRoot, source.name), { withFileTypes: true })) {
      if (!id.isDirectory()) continue;
      const current = await readCurrentCandidate(source.name, id.name, candidateRoot);
      records.push({ source: source.name, id: id.name, revision: current.revision, status: current.candidate.status,
        reasons: current.candidate.reasons, evidence: current.candidate.evidence, candidate: current.candidate });
    }
  }
  return records;
}

async function defaultManifest() {
  const manifest = buildReviewManifest(await candidateRecords(path.join(ROOT, "data/catalog/candidates")));
  const jsonPath = path.join(ROOT, "data/catalog/review-manifest.json");
  const markdownPath = path.join(ROOT, "data/catalog/review-manifest.md");
  await mkdir(path.dirname(jsonPath), { recursive: true });
  await writeFile(jsonPath, canonicalJson(manifest));
  const rows = manifest.records.map((r) => `| ${r.source} | ${r.id} | ${r.status} | ${r.reasons.join("; ")} |`).join("\n");
  await writeFile(markdownPath, `# Candidate review manifest\n\nRevision: \`${manifest.revision}\`\n\n| Source | ID | Status | Reasons |\n|---|---|---|---|\n${rows}\n`);
  return manifest.summary;
}

export function createDefaultDependencies(root = ROOT) {
  return { crawl: defaultCrawl, manifest: defaultManifest, importApproved: ({ approvalPath, dryRun }) =>
    importApprovedCandidates({ approvalPath: path.resolve(approvalPath), candidateRoot: path.join(root, "data/catalog/candidates"),
    catalogPath: path.join(root, "data/catalog/normalized/products.json"), publicRoot: path.join(root, "public"),
    generatedPath: path.join(root, "src/data/catalog.generated.ts"), dryRun,
    runValidation: async ({ catalog, publicRoot, generatedPath }) => {
      const catalogErrors = validateCatalog(catalog);
      const audited = JSON.parse(await readFile(path.join(ROOT, "data/catalog/raw/fwp-image-inspection-manifest-2026-07-11.json"), "utf8"));
      const provenance = new Map((audited.products ?? []).flatMap((product) =>
        (product.images ?? []).map((image) => [image.sourceUrl, image])));
      const validationCatalog = structuredClone(catalog);
      for (const product of validationCatalog) {
        product.images = (product.images ?? []).map((image) => {
          const merged = { ...(provenance.get(image.sourceUrl) ?? {}), ...image };
          merged.localPath = path.resolve(path.dirname(publicRoot), image.localPath);
          for (const field of ["rightsEvidencePath", "portalAllowlistPath"]) {
            if (merged[field] && !path.isAbsolute(merged[field])) merged[field] = path.resolve(ROOT, merged[field]);
          }
          return merged;
        });
      }
      const media = await validateImageManifest(validationCatalog, { rootDir: ROOT });
      const bytes = renderStorefrontModule(buildStorefrontProducts(catalog));
      await writeFile(generatedPath, bytes, "utf8");
      if (catalogErrors.length || !media.ok) {
        throw new Error(`repository validation failed: ${[...catalogErrors, ...(media.errors ?? [])].join("; ")}`);
      }
      return { catalog: { ok: catalogErrors.length === 0, errors: catalogErrors }, media,
        generated: { ok: true, bytes } };
    } }) };
}

export async function main(argv = process.argv.slice(2), deps = createDefaultDependencies()) {
  const result = await runCli(argv, deps);
  console.log(result.summary);
  return result.exitCode;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await main();
