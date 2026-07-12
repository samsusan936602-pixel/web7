#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import path from "node:path";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { loadSourceRegistry } from "./source-registry.mjs";
import { isRobotsAllowed } from "./robots.mjs";
import { createFetcher } from "./fetcher.mjs";
import { discoverProductUrls } from "./discover.mjs";
import { parseFerrisWheelPressProduct } from "./adapters/ferris-wheel-press.mjs";
import { readCurrentCandidate, canonicalJson } from "./candidate-store.mjs";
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
  const result = await discoverProductUrls({ source, robotsText, userAgent: USER_AGENT, fetchPage: (url) => fetchPage(url, source) });
  if (!result.productUrls.length) throw new Error("collection structure yielded no product links");
  const firstUrl = result.productUrls[0];
  const firstPath = new URL(firstUrl).pathname;
  if (!isRobotsAllowed(robotsText, USER_AGENT, firstPath)) throw new Error("robots denied product path");
  const firstHtml = await fetchPage(firstUrl, source);
  const first = parseFerrisWheelPressProduct({ html: firstHtml, pageUrl: firstUrl, retrievedAt: new Date().toISOString() });
  if (!first.product.title || !first.supplier.productId) throw new Error("unexpected product structure; smoke stopped before draft crawl");
  throw new Error("live full crawl requires a successful current structure smoke and media pipeline review");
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

async function defaultImport({ approvalPath, dryRun }) {
  return importApprovedCandidates({ approvalPath: path.resolve(approvalPath), candidateRoot: path.join(ROOT, "data/catalog/candidates"),
    catalogPath: path.join(ROOT, "data/catalog/normalized/products.json"), publicRoot: path.join(ROOT, "public"),
    generatedPath: path.join(ROOT, "src/data/catalog.generated.ts"), dryRun,
    runValidation: async ({ catalog, publicRoot, generatedPath }) => {
      const catalogErrors = validateCatalog(catalog);
      const media = await validateImageManifest(catalog, { rootDir: path.dirname(publicRoot) });
      const bytes = renderStorefrontModule(buildStorefrontProducts(catalog));
      await writeFile(generatedPath, bytes, "utf8");
      return { catalog: { ok: catalogErrors.length === 0, errors: catalogErrors }, media,
        generated: { ok: true, bytes } };
    } });
}

export async function main(argv = process.argv.slice(2), deps = { crawl: defaultCrawl, manifest: defaultManifest, importApproved: defaultImport }) {
  const result = await runCli(argv, deps);
  console.log(result.summary);
  return result.exitCode;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exitCode = await main();
