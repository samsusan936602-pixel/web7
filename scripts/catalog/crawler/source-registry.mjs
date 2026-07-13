import { readFile } from "node:fs/promises";
import { assertPlainData } from "./plain-data.mjs";

export async function loadSourceRegistry(path) {
  const registry = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(registry.sources)) {
    throw new TypeError("Source registry must contain a sources array");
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
        !["retail", "archive"].includes(sourceType)) throw new TypeError("Source policy metadata is malformed");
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
