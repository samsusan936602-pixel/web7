import { readFile } from "node:fs/promises";

export async function loadSourceRegistry(path) {
  const registry = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(registry.sources)) {
    throw new TypeError("Source registry must contain a sources array");
  }
  return registry;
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
