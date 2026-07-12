import { resolveAllowedUrl } from "./source-registry.mjs";
import { isRobotsAllowed } from "./robots.mjs";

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
    const allowed = resolveAllowedUrl(url.href, source);
    if (allowed.pathname !== source.collection) return null;
    return allowed.href;
  } catch {
    return null;
  }
}

export async function discoverProductUrls({ source, fetchPage, checkpoint, robotsText, userAgent }) {
  if (typeof robotsText !== "string") throw new TypeError("robotsText is required before discovery");
  if (typeof userAgent !== "string" || !userAgent.trim()) throw new TypeError("A user agent is required before discovery");

  const initial = resolveAllowedUrl(`https://${source.host}${source.collection}`, source).href;
  const validatePage = (rawUrl, label) => {
    const url = resolveAllowedUrl(rawUrl, source);
    if (url.pathname !== source.collection) throw new Error(`Checkpoint ${label} is not an allowlisted collection page`);
    return url.href;
  };
  const validateProduct = (rawUrl) => {
    const url = resolveAllowedUrl(rawUrl, source);
    if (!url.pathname.startsWith(source.productPrefix)) throw new Error("Checkpoint product is not an allowlisted product URL");
    url.search = "";
    return url.href;
  };
  const visited = new Set((checkpoint?.visitedPages ?? []).map((url) => validatePage(url, "visited page")));
  const checkpointProducts = [...(checkpoint?.productUrls ?? []), ...(checkpoint?.products ?? [])];
  const products = new Set(checkpointProducts.map((rawUrl) => {
    const allowed = resolveAllowedUrl(rawUrl, source);
    if (!allowed.pathname.startsWith(source.productPrefix)) throw new Error("Checkpoint product is not an allowlisted product URL");
    if (!isRobotsAllowed(robotsText, userAgent, `${allowed.pathname}${allowed.search}`)) {
      throw new Error(`Robots denied checkpoint product: ${allowed.href}`);
    }
    return validateProduct(allowed.href);
  }));
  let page = checkpoint?.nextPage ? validatePage(checkpoint.nextPage, "next page") : initial;

  for (const visitedPage of visited) {
    const url = new URL(visitedPage);
    if (!isRobotsAllowed(robotsText, userAgent, `${url.pathname}${url.search}`)) {
      throw new Error(`Robots denied checkpoint page: ${url.href}`);
    }
  }
  while (page && !visited.has(page)) {
    const pageHref = validatePage(page, "page");
    const pageUrl = new URL(pageHref);
    const robotsPath = `${pageUrl.pathname}${pageUrl.search}`;
    if (!isRobotsAllowed(robotsText, userAgent, robotsPath)) {
      const kind = pageHref === initial ? "collection" : "pagination";
      throw new Error(`Robots denied ${kind} page: ${pageUrl.href}`);
    }
    const html = await fetchPage(pageHref);
    visited.add(pageHref);
    let nextPage = null;
    for (const anchor of anchors(html)) {
      const product = canonicalProduct(anchor.href, pageUrl, source);
      if (product) products.add(product);
      if (!nextPage && (anchor.rel ?? "").toLowerCase().split(/\s+/).includes("next")) {
        nextPage = allowedCollectionPage(anchor.href, pageUrl, source);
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
