import { readFile } from "node:fs/promises";
import { assertPlainData } from "./plain-data.mjs";

const SOURCE_FIELDS = ["adapter", "collection", "completionPolicy", "concurrency", "delay", "discoveryVersion",
  "genericFallback", "host", "id", "media", "pagination", "productPrefix", "robots", "sourceType"];
const PAGINATION_FIELDS = ["maxPages", "mode", "queryKeys", "requireCursorAfterPageOne"];
const SOURCE_TYPES = new Set(["official", "retail", "aggregator", "archive"]);

function isPlainRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}

function validateDiscoverySource(source) {
  if (!isPlainRecord(source) || Object.keys(source).sort().join(",") !== SOURCE_FIELDS.join(",")) {
    throw new TypeError("Source policy entries must be plain closed records");
  }
  const requiredStrings = ["id", "host", "adapter", "robots", "collection", "productPrefix"];
  if (requiredStrings.some((key) => typeof source[key] !== "string" || !source[key].trim()) ||
      !SOURCE_TYPES.has(source.sourceType)) throw new TypeError("Source policy metadata is malformed");
  if (!Number.isInteger(source.delay) || source.delay < 750 || source.delay > 60_000 || source.concurrency !== 1 ||
      typeof source.genericFallback !== "boolean" || !Number.isSafeInteger(source.discoveryVersion) || source.discoveryVersion < 1 ||
      !new Set(["complete-catalog", "target-bounded"]).has(source.completionPolicy)) {
    throw new TypeError("Source discovery policy is malformed");
  }
  if (!isPlainRecord(source.pagination) || Object.keys(source.pagination).sort().join(",") !== PAGINATION_FIELDS.join(",")) {
    throw new TypeError("Source pagination policy must be a plain closed record");
  }
  const { mode, queryKeys, maxPages, requireCursorAfterPageOne } = source.pagination;
  if (!new Set(["page", "shopify-cursor"]).has(mode) || !Array.isArray(queryKeys) || queryKeys.length === 0 ||
      queryKeys.some((key) => typeof key !== "string" || !key) || new Set(queryKeys).size !== queryKeys.length ||
      !Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 1000 || typeof requireCursorAfterPageOne !== "boolean") {
    throw new TypeError("Source pagination query/maxPages policy is malformed");
  }
  validateMediaPolicy(source.media);
}

export async function loadSourceRegistry(path) {
  const registry = JSON.parse(await readFile(path, "utf8"));
  assertPlainData(registry, "source registry");
  if (!isPlainRecord(registry) || Object.keys(registry).join(",") !== "sources" || !Array.isArray(registry.sources)) {
    throw new TypeError("Source registry must contain a sources array");
  }
  for (const source of registry.sources) validateDiscoverySource(source);
  if (new Set(registry.sources.map(({ id }) => id)).size !== registry.sources.length) {
    throw new Error("Source policy IDs must be unique");
  }
  return registry;
}

export function createSourcePolicySnapshot(registry) {
  assertPlainData(registry, "source registry");
  if (!registry || typeof registry !== "object" || !Array.isArray(registry.sources)) {
    throw new TypeError("Source registry must contain a sources array");
  }
  const sources = registry.sources.map((source) => {
    if (!source || typeof source !== "object" || Array.isArray(source) || Object.getPrototypeOf(source) !== Object.prototype ||
        ["id", "adapter", "sourceType", "host"].some((key) => {
          const descriptor = Object.getOwnPropertyDescriptor(source, key);
          return !descriptor?.enumerable || !("value" in descriptor);
        })) throw new TypeError("Source policy metadata must use plain own-property records");
    const { id, adapter, sourceType, host } = source;
    if (![id, adapter, sourceType, host].every((value) => typeof value === "string" && value.trim()) ||
        !SOURCE_TYPES.has(sourceType)) throw new TypeError("Source policy metadata is malformed");
    validateMediaPolicy(source.media);
    return { id, adapter, sourceType, host };
  }).sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
  if (new Set(sources.map(({ id }) => id)).size !== sources.length) throw new Error("Source policy IDs must be unique");
  return { schemaVersion: 1, sources };
}

function validateMediaPolicy(policy) {
  if (!Array.isArray(policy) || policy.length === 0) throw new TypeError("Source media policy must be a non-empty array");
  const normalized = policy.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry) || Object.getPrototypeOf(entry) !== Object.prototype ||
        Object.keys(entry).sort().join(",") !== "host,pathPrefix") throw new TypeError("Source media policy entries must be plain closed records");
    const { host, pathPrefix } = entry;
    if (typeof host !== "string" || !host || host !== host.toLowerCase() || host.includes(":") ||
        typeof pathPrefix !== "string" || !pathPrefix.startsWith("/") || !pathPrefix.endsWith("/") || pathPrefix.includes("?") || pathPrefix.includes("#")) {
      throw new TypeError("Source media policy host/path is malformed");
    }
    return { host, pathPrefix };
  });
  if (new Set(normalized.map(({ host, pathPrefix }) => `${host}\0${pathPrefix}`)).size !== normalized.length) {
    throw new Error("Source media policy entries must be unique");
  }
  return normalized.sort((left, right) => left.host.localeCompare(right.host) || left.pathPrefix.localeCompare(right.pathPrefix));
}

export function resolveAllowedMediaUrl(rawUrl, policy) {
  const url = new URL(rawUrl);
  if (url.protocol !== "https:") throw new Error("Media policy permits HTTPS URLs only");
  if (url.port) throw new Error("Media policy permits the default HTTPS port only");
  if (url.username || url.password) throw new Error("Credentials are not allowed in media URLs");
  if (url.hash) throw new Error("Fragments are not allowed in media URLs");
  const reviewed = validateMediaPolicy(policy);
  if (!reviewed.some(({ host, pathPrefix }) => url.hostname === host && url.pathname.startsWith(pathPrefix))) {
    throw new Error(`Media host/path is not allowlisted: ${url.hostname}${url.pathname}`);
  }
  return url;
}

export function resolveAllowedUrl(rawUrl, source) {
  const url = new URL(rawUrl);

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only HTTP(S) source URLs are supported");
  }
  if (url.host !== source.host) {
    throw new Error(`Host is not allowlisted: ${url.host}`);
  }
  if (url.username || url.password) {
    throw new Error("Credentials are not allowed in source URLs");
  }
  if (url.hash) {
    throw new Error("Fragments are not allowed in source URLs");
  }
  if (url.pathname !== source.robots && url.pathname !== source.collection && !url.pathname.startsWith(source.productPrefix)) {
    throw new Error(`Path is not allowlisted: ${url.pathname}`);
  }

  url.protocol = "https:";
  return url;
}
