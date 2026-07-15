#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import path from "node:path";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createSourcePolicySnapshot, loadSourceRegistry, resolveAllowedUrl } from "./source-registry.mjs";
import { isRobotsAllowed } from "./robots.mjs";
import { createFetcher } from "./fetcher.mjs";
import { discoverProductUrls } from "./discover.mjs";
import { parseFerrisWheelPressProduct } from "./adapters/ferris-wheel-press.mjs";
import { parseShopifyRetailProduct } from "./adapters/shopify-retailer.mjs";
import { downloadCandidateImage } from "./media.mjs";
import { assertSafeCandidateIdentity, readCurrentCandidate, writeCandidateRevision, canonicalJson } from "./candidate-store.mjs";
import { buildReviewManifest } from "./review.mjs";
import { buildDuplicateGroups } from "./duplicate-groups.mjs";
import { importApprovedCandidates } from "./import-local.mjs";
import { validateCatalog } from "../validate-catalog.mjs";
import { validateImageManifest } from "../validate-images.mjs";
import { buildStorefrontProducts, renderStorefrontModule } from "../generate-storefront.mjs";
import { checkpointPathFor, loadCrawlerCheckpoint, saveCrawlerCheckpoint } from "./checkpoint.mjs";
import { assertPlainData } from "./plain-data.mjs";
import { decodeSafeProductHandle } from "./shopify-product-url.mjs";
import { hasEligibleImageDimensions, hasOnlyUnverifiedCandidateImageFields, hasValidCandidateImageTransportAudit, isTrustedHumanReviewer,
  parseTrustedHumanReviewers } from "../image-review-policy.mjs";

const SOURCE_NAMES = new Set(["ferris-wheel-press", "atlas-stationers", "truphae"]);
const ADAPTERS = new Map([
  ["ferris-wheel-press", parseFerrisWheelPressProduct],
  ["shopify-retailer", parseShopifyRetailProduct]
]);
const MAX_SHOPIFY_PRODUCT_JSON_BYTES = 1024 * 1024;
function canonicalPositiveId(value) {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  return typeof value === "string" && /^[1-9]\d*$/.test(value) ? value : null;
}

function shopifyProductPageBinding(pageUrl) {
  const requested = new URL(pageUrl);
  const prefix = "/products/";
  const encodedHandle = requested.pathname.startsWith(prefix) ? requested.pathname.slice(prefix.length) : "";
  if (!encodedHandle || encodedHandle.includes("/") || requested.search || requested.hash || requested.username || requested.password) {
    throw new Error("Shopify product page URL is not canonical");
  }
  const handle = decodeSafeProductHandle(encodedHandle);
  if (handle === null) throw new Error("Shopify product page handle is malformed");
  return { requested, handle };
}

export function shopifyProductEndpointHtml({ text, pageUrl, contentType }) {
  if (typeof contentType !== "string" ||
      !/^(?:application\/json|text\/javascript)(?:[ \t]*;[ \t]*charset[ \t]*=[ \t]*(?:utf-8|"utf-8"))?[ \t]*$/i.test(contentType)) {
    throw new Error("Shopify product endpoint Content-Type must be application/json or text/javascript");
  }
  if (typeof text !== "string" || Buffer.byteLength(text, "utf8") > MAX_SHOPIFY_PRODUCT_JSON_BYTES) {
    throw new Error("Shopify product JSON is missing or too large");
  }
  let product;
  try { product = JSON.parse(text); }
  catch { throw new Error("Shopify product endpoint returned malformed JSON"); }
  assertPlainData(product, "Shopify product endpoint");
  canonicalJson(product);
  if (!product || typeof product !== "object" || Array.isArray(product)) {
    throw new Error("Shopify product endpoint must return a product record");
  }
  const { requested, handle } = shopifyProductPageBinding(pageUrl);
  let declared;
  try { declared = new URL(product.url, requested); }
  catch { throw new Error("Shopify product endpoint URL is malformed"); }
  const productId = canonicalPositiveId(product.id);
  if (product.handle !== handle || declared.origin !== requested.origin || declared.pathname !== requested.pathname ||
      declared.search || declared.hash || declared.username || declared.password || productId === null) {
    throw new Error("Shopify product endpoint identity does not match the product page");
  }
  for (const variant of Array.isArray(product.variants) ? product.variants : []) {
    if (variant && typeof variant === "object" && !Array.isArray(variant) &&
        Object.prototype.hasOwnProperty.call(variant, "product_id") && canonicalPositiveId(variant.product_id) !== productId) {
      throw new Error("Shopify variant ownership identity does not match the parent product");
    }
  }
  const json = JSON.stringify({ product }).replaceAll("<", "\\u003c");
  return `<script type="application/json">${json}</script>`;
}

export function parseAdapterProduct({ adapter, html, pageUrl, retrievedAt }) {
  const parser = ADAPTERS.get(adapter);
  if (!parser) throw new Error(`unknown source adapter: ${adapter}`);
  return parser({ html, pageUrl, retrievedAt });
}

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
  checkpoint.mediaRequests = Array.isArray(checkpoint.mediaRequests) ? checkpoint.mediaRequests : [];
  if (deps.mediaPolicy !== undefined) {
    const mediaPolicy = structuredClone(deps.mediaPolicy);
    if (checkpoint.mediaPolicy !== undefined && canonicalJson(checkpoint.mediaPolicy) !== canonicalJson(mediaPolicy)) {
      throw new Error("crawl checkpoint media policy differs from the reviewed policy");
    }
    checkpoint.mediaPolicy = mediaPolicy;
  }
  const urls = [...new Set(await deps.discover({ checkpoint }))].sort();
  await deps.saveCheckpoint(checkpoint, sourceName);
  const completed = new Set(checkpoint.completed);
  const records = [];
  let blocked = 0;
  for (const url of urls) {
    if (completed.has(url)) continue;
    try {
      const html = await deps.fetchProduct(url);
      const parsed = await deps.parseProduct(html, url);
      assertSafeCandidateIdentity(sourceName, parsed.id);
      const media = [];
      try {
        if (parsed.mediaEligible === true) {
          for (const image of parsed.images ?? []) {
            const sourceUrl = typeof image === "string" ? image : image?.url;
            media.push(await deps.downloadMedia(image, parsed.id, {
              productUrl: url, imageEvidence: { productUrl: url, sourceUrl },
              onAudit: (event) => checkpoint.mediaRequests.push(normalizeMediaAuditEvent(event))
            }));
          }
        }
      } catch (error) {
        if (media.length > 0) {
          const partialParsed = { ...parsed, status: "needs-input",
            reasons: [...new Set([...(parsed.reasons ?? []), "media-acquisition-failed"])] };
          const built = await deps.buildCandidate({ parsed: partialParsed, media, url, sourceName });
          const candidate = { ...built, status: "needs-input",
            reasons: [...new Set([...(built.reasons ?? []), "media-acquisition-failed"])] };
          const revision = await deps.writeRevision(candidate);
          records.push({ candidate, ...revision });
        }
        throw error;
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

export function versionDiscoveryCheckpoint(checkpoint, version) {
  if (!Number.isSafeInteger(version) || version < 1) throw new TypeError("discovery checkpoint version must be a positive safe integer");
  return { ...structuredClone(checkpoint), version };
}

export function crawlerCheckpointValue({ passthrough = {}, discovery, discoveryVersion, crawl, requests }) {
  assertPlainData(passthrough, "checkpoint passthrough");
  if (!passthrough || typeof passthrough !== "object" || Array.isArray(passthrough)) {
    throw new TypeError("checkpoint passthrough must be a plain record");
  }
  for (const field of ["discovery", "crawl", "requests"]) {
    if (Object.hasOwn(passthrough, field)) throw new TypeError(`checkpoint passthrough contains reserved field: ${field}`);
  }
  canonicalJson(passthrough);
  return {
    ...structuredClone(passthrough),
    discovery: versionDiscoveryCheckpoint(discovery, discoveryVersion),
    crawl,
    requests,
  };
}

function resumedProductCount(checkpoint, source) {
  const products = [...(checkpoint?.productUrls ?? []), ...(checkpoint?.products ?? [])].map((rawUrl) => {
    const url = resolveAllowedUrl(rawUrl, source);
    if (!url.pathname.startsWith(source.productPrefix)) throw new Error("Checkpoint product is not an allowlisted product URL");
    url.search = "";
    return url.href;
  });
  return new Set(products).size;
}

function normalizeMediaAuditEvent(event) {
  if (!event || typeof event !== "object" || Array.isArray(event) || Object.getPrototypeOf(event) !== Object.prototype ||
      !["attempt", "response", "rejected"].includes(event.phase) || typeof event.host !== "string" || !event.host ||
      typeof event.path !== "string" || !event.path.startsWith("/") || event.path.includes("?") || event.path.includes("#")) {
    throw new TypeError("media audit event is malformed or may contain secrets");
  }
  const normalized = { phase: event.phase, host: event.host, path: event.path };
  if (event.phase === "response") {
    if (!Number.isInteger(event.status) || event.status < 100 || event.status > 599) throw new TypeError("media response audit status is malformed");
    normalized.status = event.status;
  } else if (event.phase === "rejected") {
    if (!new Set(["media-policy", "network-safety"]).has(event.reason)) throw new TypeError("media rejection audit reason is malformed");
    normalized.reason = event.reason;
  }
  return normalized;
}

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(?:([A-Za-z]:))/, "$1")), "../../..");
const USER_AGENT = "SlowPaperCatalogCrawler/1.0";

export function buildCandidateArtifact({ parsed, media, url, sourceName, sourcePolicy, trustedHumanReviewers }) {
  const sourceRevisionTimestamp = parsed.source?.retrievedAt;
  const sourceMilliseconds = typeof sourceRevisionTimestamp === "string" ? Date.parse(sourceRevisionTimestamp) : NaN;
  if (!Number.isFinite(sourceMilliseconds) || new Date(sourceMilliseconds).toISOString() !== sourceRevisionTimestamp) {
    throw new TypeError("candidate source retrieval time must be a canonical ISO timestamp");
  }
  const supplierName = parsed.supplier?.name;
  if (typeof supplierName !== "string" || !supplierName.trim()) {
    throw new TypeError("candidate supplier name must be a non-empty string");
  }
  const generic = parsed.genericEvidence?.evidence ?? {};
  const completeIndexedProvenance = (field, value, scale) => {
    const observations = generic && typeof generic === "object" ? generic[field] : null;
    if (!Array.isArray(observations) || observations.length === 0) return null;
    for (const item of observations) {
      if (!item || typeof item !== "object" || Array.isArray(item) || Object.getPrototypeOf(item) !== Object.prototype) return null;
      const keys = Object.keys(item).sort().join(",");
      if (keys !== (field === "price" ? "path,scale,source,value" : "path,source,value")) return null;
      for (const key of Object.keys(item)) {
        const descriptor = Object.getOwnPropertyDescriptor(item, key);
        if (!descriptor?.enumerable || !("value" in descriptor)) return null;
      }
      if (typeof item.source !== "string" || !item.source.trim() || typeof item.path !== "string" || !item.path.trim()) return null;
      if (field === "price" && (typeof scale !== "string" || !scale || item.scale !== scale)) return null;
      try { if (canonicalJson(item.value) !== canonicalJson(value)) return null; }
      catch { return null; }
    }
    try { return structuredClone(observations); }
    catch { return null; }
  };
  const variants = (parsed.product?.variants ?? []).map((variant) => ({
    supplierVariantId: variant.id, title: variant.title, supplierSku: variant.sku,
    options: structuredClone(variant.options), price: variant.price, priceScale: variant.priceScale,
    currency: variant.currency, available: variant.available
  }));
  const specifications = structuredClone(parsed.product?.specifications ?? []);
  const images = (media ?? []).map((image) => structuredClone(image));
  const evidence = [];
  const productId = parsed.supplier?.productId;
  const title = parsed.product?.title;
  if ((generic.supplierProductId ?? []).some(({ value }) => value === productId)) {
    evidence.push({ field: "identity", url, productId, provenance: structuredClone(generic.supplierProductId) });
  }
  if ((generic.title ?? []).some(({ value }) => value === title)) {
    evidence.push({ field: "title", url, value: title, provenance: structuredClone(generic.title) });
  }
  const scalarFacts = {};
  const unsupportedScalarFacts = [];
  for (const field of ["description", "sku", "price", "currency"]) {
    const value = parsed.product?.[field];
    const observations = generic && typeof generic === "object" ? generic[field] : undefined;
    if (value === undefined || value === null) {
      if ((observations !== undefined && (!Array.isArray(observations) || observations.length > 0)) ||
          (field === "price" && parsed.product?.priceScale != null)) unsupportedScalarFacts.push(field);
      continue;
    }
    const provenance = completeIndexedProvenance(field, value, field === "price" ? parsed.product?.priceScale : undefined);
    if (provenance === null) {
      unsupportedScalarFacts.push(field);
      continue;
    }
    scalarFacts[field] = structuredClone(value);
    evidence.push({ field, url, value: structuredClone(value), provenance: structuredClone(provenance) });
    if (field === "price") {
      const priceScale = parsed.product?.priceScale;
      if (typeof priceScale === "string" && priceScale) {
        scalarFacts.priceScale = priceScale;
        evidence.push({ field: "priceScale", url, value: priceScale, provenance: structuredClone(provenance) });
      }
    }
  }
  if (variants.length > 0 && (generic.options ?? []).length > 0 && (generic.variants ?? []).length >= variants.length) {
    evidence.push({ field: "options", url, value: variants.map(({ options }) => structuredClone(options)), provenance: structuredClone(generic.options) });
    evidence.push({ field: "variants", url, value: structuredClone(variants), provenance: structuredClone(generic.variants) });
  }
  if (specifications.length > 0 && Array.isArray(parsed.specificationEvidence) && parsed.specificationEvidence.length > 0) {
    evidence.push({ field: "specifications", url, value: structuredClone(specifications), provenance: structuredClone(parsed.specificationEvidence) });
  }
  const canonicalRightsReference = (image) => {
    if (typeof image.rightsReferenceUrl !== "string") return null;
    try {
      const canonical = new URL(image.rightsReferenceUrl).href;
      return canonical === image.rightsReferenceUrl && canonical !== image.sourceUrl && canonical !== url ? canonical : null;
    } catch { return null; }
  };
  for (const image of images) {
    if (typeof image.sourceUrl === "string") evidence.push({ field: "image", productUrl: url, url: image.sourceUrl });
    const rightsReferenceUrl = canonicalRightsReference(image);
    if (image.rightsBasis !== "unverified" && rightsReferenceUrl) {
      evidence.push({ field: "rights", url: image.sourceUrl, basis: image.rightsBasis, referenceUrl: rightsReferenceUrl });
    }
  }
  const required = ["identity", "title", "options", "variants", "specifications"];
  const missing = required.filter((field) => !evidence.some((item) => item.field === field));
  const reviewed = images.length >= 3 && new Set(images.map((image) => image.sha256)).size >= 3 && images.every((image) =>
    image.status === "eligible" &&
    /^[a-f0-9]{64}$/.test(image.sha256 ?? "") &&
    hasEligibleImageDimensions(image) &&
    hasValidCandidateImageTransportAudit(image) &&
    image.visualReview === "passed" &&
    image.semanticMatch === "exact-product" &&
    image.watermark === false &&
    image.reviewType === "human" && isTrustedHumanReviewer(image.reviewer, trustedHumanReviewers) &&
    typeof image.reviewedAt === "string" && Number.isFinite(Date.parse(image.reviewedAt)) &&
    new Date(Date.parse(image.reviewedAt)).toISOString() === image.reviewedAt &&
    typeof image.reviewReason === "string" && image.reviewReason.trim()
  );
  if (images.length === 0) missing.push("media");
  else if (!reviewed) missing.push("image-review");
  const supportedRights = new Set(["unverified", "supplier-authorized", "manufacturer-authorized", "licensed-library", "merchant-owned"]);
  const invalidRights = images.some((image) =>
    !supportedRights.has(image.rightsBasis) ||
    (image.rightsBasis === "unverified" && !hasOnlyUnverifiedCandidateImageFields(image)) ||
    (image.rightsBasis !== "unverified" && !canonicalRightsReference(image))
  );
  if (invalidRights) missing.push("rights");
  for (const field of unsupportedScalarFacts) missing.push(field);
  if (sourcePolicy.sourceType === "archive") missing.push("archive-source");
  const status = parsed.status === "blocked" ? "blocked" : parsed.status === "reviewable" && missing.length === 0 ? "reviewable" : "needs-input";
  const reasons = status === "blocked" ? [...new Set(parsed.reasons ?? [parsed.decision?.reason].filter(Boolean))]
    : status === "needs-input" ? [...new Set([...(parsed.reasons ?? []), ...missing.map((field) => `missing-source-${field}-evidence`)])]
    : [];
  return {
    source: sourceName, id: parsed.id, status, reasons,
    sourceRevisionTimestamp,
    sourceAdapter: sourcePolicy.adapter, sourceType: sourcePolicy.sourceType, retrievedAt: parsed.source?.retrievedAt,
    evidence,
    product: { ...Object.fromEntries(Object.entries(structuredClone(parsed.product ?? {}))
      .filter(([field]) => !["description", "sku", "price", "priceScale", "currency"].includes(field))),
      ...scalarFacts, category: parsed.category, vendor: supplierName,
      supplierProductId: productId, sourceProductUrl: url, variants, specifications, images }
  };
}

async function defaultCrawl({ source: sourceName }, root = ROOT, runtime = {}) {
  const registry = await loadSourceRegistry(path.join(root, "data/catalog/crawler-sources.json"));
  const policy = createSourcePolicySnapshot(registry);
  const source = registry.sources.find(({ id }) => id === sourceName);
  const sourcePolicy = policy.sources.find(({ id }) => id === sourceName);
  if (!source || source.concurrency !== 1 || source.delay < 750) throw new Error("source policy is missing or unsafe");
  const discoveryVersion = source.discoveryVersion ?? (source.id === "ferris-wheel-press" ? 2 : null);
  if (!Number.isSafeInteger(discoveryVersion) || discoveryVersion < 1) throw new Error("source discovery version is missing or unsafe");
  const checkpointPath = checkpointPathFor(root, sourceName);
  const loaded = await loadCrawlerCheckpoint({ path: checkpointPath, source: { id: source.id, discoveryVersion },
    backupRoot: path.join(path.dirname(checkpointPath), "backups") });
  const requests = [...loaded.requests];
  const fetchPage = createFetcher({ fetchImpl: runtime.fetchImpl ?? fetch, delayMs: source.delay, maxAttempts: 2, maxBytes: 3 * 1024 * 1024,
    sleep: runtime.sleep ?? ((milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))), timeoutMs: 20_000,
    userAgent: USER_AGENT, onRequest: (event) => requests.push(event) });
  const robotsText = await fetchPage(`https://${source.host}${source.robots}`, source);
  if (!isRobotsAllowed(robotsText, USER_AGENT, source.collection)) throw new Error("robots denied collection path");
  const candidateRoot = path.join(root, "data/catalog/candidates");
  const remainingTarget = source.completionPolicy === "target-bounded"
    ? Math.max(0, 200 - await verifiedCandidateCount(candidateRoot))
    : undefined;
  const productLimit = remainingTarget === undefined
    ? undefined
    : resumedProductCount(loaded.discovery, source) + remainingTarget;
  const discover = runtime.discoverProductUrls ?? discoverProductUrls;
  const discovery = await discover({ source, robotsText, userAgent: USER_AGENT,
    fetchPage: (url) => fetchPage(url, source), checkpoint: loaded.discovery, productLimit });
  const persist = (crawl) => saveCrawlerCheckpoint({ path: checkpointPath,
    value: crawlerCheckpointValue({ passthrough: loaded.passthrough, discovery: discovery.checkpoint,
      discoveryVersion, crawl, requests }) });
  if (!discovery.productUrls.length) {
    await persist(loaded.crawl);
    throw new Error("collection structure yielded no product links");
  }
  return orchestrateCrawl({ sourceName, deps: {
    mediaPolicy: source.media,
    loadCheckpoint: async () => loaded.crawl,
    saveCheckpoint: persist,
    discover: async () => discovery.productUrls,
    fetchProduct: async (url) => { const productUrl = new URL(url); const pathname = productUrl.pathname;
      if (!isRobotsAllowed(robotsText, USER_AGENT, pathname)) throw new Error(`robots denied product path: ${pathname}`);
      let endpointUrl = null;
      if (source.adapter === "shopify-retailer") {
        endpointUrl = shopifyProductPageBinding(url).requested;
        endpointUrl.pathname = `${endpointUrl.pathname}.js`;
      }
      const html = await fetchPage(url, source);
      if (source.adapter !== "shopify-retailer") return html;
      const endpointPath = `${endpointUrl.pathname}${endpointUrl.search}`;
      if (!isRobotsAllowed(robotsText, USER_AGENT, endpointPath)) {
        throw new Error(`robots denied product JSON path: ${endpointPath}`);
      }
      const { text, contentType } = await fetchPage.withMetadata(endpointUrl.href, source);
      return shopifyProductEndpointHtml({ text, pageUrl: url, contentType }); },
    parseProduct: (html, url) => { const parsed = parseAdapterProduct({ adapter: source.adapter, html, pageUrl: url,
      retrievedAt: new Date().toISOString() });
      if (!parsed.product.title || !parsed.supplier.productId) throw new Error("unexpected product structure");
      return { ...parsed, id: String(parsed.supplier.productId), images: parsed.product.images }; },
    downloadMedia: async (image, id, binding) => {
      await new Promise((resolve) => setTimeout(resolve, source.delay));
      const sourceUrl = typeof image === "string" ? image : image.url;
      const revisionRoot = path.join(candidateRoot, sourceName, String(id), "revisions");
      await mkdir(revisionRoot, { recursive: true });
      const downloaded = await downloadCandidateImage({
        url: sourceUrl,
        productUrl: binding.productUrl,
        imageEvidence: binding.imageEvidence,
        candidateRoot: revisionRoot,
        destination: "media",
        mediaPolicy: source.media,
        onAudit: binding.onAudit
      });
      const { mime, ...normalized } = downloaded;
      return {
        ...normalized,
        mimeType: mime,
        candidatePath: path.relative(revisionRoot, downloaded.candidatePath).replaceAll("\\", "/"),
        sourceUrl,
        sourceProductUrl: binding.productUrl,
        rightsBasis: "unverified",
        visualReview: "pending",
        semanticMatch: "pending",
        watermark: null
      };
    },
    buildCandidate: (context) => buildCandidateArtifact({ ...context, sourceName, sourcePolicy,
      trustedHumanReviewers: runtime.trustedHumanReviewers }),
    writeRevision: (candidate) => writeCandidateRevision(candidate, candidateRoot),
    writeManifest: async () => defaultManifest(root, runtime.trustedHumanReviewers),
  } });
}

export async function candidateRecords(candidateRoot) {
  const records = [];
  for (const source of await readdir(candidateRoot, { withFileTypes: true }).catch((error) => error.code === "ENOENT" ? [] : Promise.reject(error))) {
    if (!source.isDirectory()) continue;
    for (const id of await readdir(path.join(candidateRoot, source.name), { withFileTypes: true })) {
      if (!id.isDirectory()) continue;
      let current;
      try { current = await readCurrentCandidate(source.name, id.name, candidateRoot); }
      catch (error) {
        if (error.message === `no verified candidate revisions for ${source.name}/${id.name}`) continue;
        throw error;
      }
      records.push({ source: source.name, id: id.name, revision: current.revision, status: current.candidate.status,
        reasons: current.candidate.reasons, evidence: current.candidate.evidence, candidate: current.candidate });
    }
  }
  return records;
}

export async function verifiedCandidateCount(candidateRoot) {
  return (await candidateRecords(candidateRoot)).length;
}

async function sourcePolicyFor(root) {
  return createSourcePolicySnapshot(await loadSourceRegistry(path.join(root, "data/catalog/crawler-sources.json")));
}

async function defaultManifest(root = ROOT, trustedHumanReviewers) {
  const records = await candidateRecords(path.join(root, "data/catalog/candidates"));
  const manifest = buildReviewManifest(records, await sourcePolicyFor(root), { trustedHumanReviewers });
  const duplicateGroups = buildDuplicateGroups(records);
  const jsonPath = path.join(root, "data/catalog/review-manifest.json");
  const markdownPath = path.join(root, "data/catalog/review-manifest.md");
  const duplicatePath = path.join(root, "data/catalog/duplicate-groups.json");
  await mkdir(path.dirname(jsonPath), { recursive: true });
  await writeFile(jsonPath, canonicalJson(manifest));
  await writeFile(duplicatePath, canonicalJson(duplicateGroups));
  const rows = manifest.records.map((r) => `| ${r.source} | ${r.id} | ${r.status} | ${r.reasons.join("; ")} |`).join("\n");
  await writeFile(markdownPath, `# Candidate review manifest\n\nRevision: \`${manifest.revision}\`\n\n| Source | ID | Status | Reasons |\n|---|---|---|---|\n${rows}\n`);
  return manifest.summary;
}

export function createDefaultDependencies(root = ROOT, runtime = {}) {
  const environment = runtime.environment ?? process.env;
  const trustedHumanReviewers = parseTrustedHumanReviewers(environment?.SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS);
  const commandRuntime = { ...runtime, trustedHumanReviewers };
  return { crawl: (options) => defaultCrawl(options, root, commandRuntime), manifest: () => defaultManifest(root, trustedHumanReviewers), importApproved: async ({ approvalPath, dryRun }) =>
    importApprovedCandidates({ approvalPath: path.resolve(approvalPath), candidateRoot: path.join(root, "data/catalog/candidates"),
    catalogPath: path.join(root, "data/catalog/normalized/products.json"), publicRoot: path.join(root, "public"),
    generatedPath: path.join(root, "src/data/catalog.generated.ts"), dryRun, sourcePolicy: await sourcePolicyFor(root), trustedHumanReviewers,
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
      const media = await validateImageManifest(validationCatalog, { rootDir: ROOT, trustedHumanReviewers,
        unverifiedImageSchema: "catalog" });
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
