import { resolveAllowedUrl } from "./source-registry.mjs";

function anchors(html) {
  const found = [];
  for (const match of html.matchAll(/<a\b([^>]*)>/gi)) {
    const attributes = Object.fromEntries([...match[1].matchAll(/([\w-]+)\s*=\s*(["'])(.*?)\2/gi)]
      .map((attribute) => [attribute[1].toLowerCase(), attribute[3]]));
    if (attributes.href) found.push(attributes);
  }
  return found;
}

function canonicalProduct(href, base, source) {
  try {
    const url = new URL(href, base);
    url.search = "";
    url.hash = "";
    if (!url.pathname.startsWith(source.productPrefix)) return null;
    return resolveAllowedUrl(url.href, source).href;
  } catch {
    return null;
  }
}

function allowedCollectionPage(href, base, source) {
  try {
    const url = new URL(href, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.host !== source.host || url.pathname !== source.collection || url.username || url.password || url.hash) return null;
    url.protocol = "https:";
    return url.href;
  } catch {
    return null;
  }
}

export async function discoverProductUrls({ source, fetchPage, checkpoint }) {
  const visited = new Set(checkpoint?.visitedPages ?? []);
  const products = new Set(checkpoint?.productUrls ?? []);
  let page = checkpoint?.nextPage ?? `https://${source.host}${source.collection}`;

  while (page && !visited.has(page)) {
    const html = await fetchPage(page);
    visited.add(page);
    let nextPage = null;
    for (const anchor of anchors(html)) {
      const product = canonicalProduct(anchor.href, page, source);
      if (product) products.add(product);
      if (!nextPage && (anchor.rel ?? "").toLowerCase().split(/\s+/).includes("next")) {
        nextPage = allowedCollectionPage(anchor.href, page, source);
      }
    }
    page = nextPage;
  }

  const productUrls = [...products].sort();
  return {
    productUrls,
    checkpoint: { visitedPages: [...visited].sort(), productUrls }
  };
}
