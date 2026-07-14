import { resolveAllowedUrl } from "./source-registry.mjs";
import { isRobotsAllowed } from "./robots.mjs";
import { decodeSafeProductHandle } from "./shopify-product-url.mjs";

function anchors(html) {
  const found = [];
  for (const match of html.matchAll(/<a\b([^>]*)>/gi)) {
    const attributes = Object.fromEntries([...match[1].matchAll(/([\w-]+)\s*=\s*(["'])(.*?)\2/gi)]
      .map((attribute) => [attribute[1].toLowerCase(), attribute[3]]));
    if (attributes.href) found.push(attributes);
  }
  return found;
}

function itemListUrls(html) {
  const urls = [];
  const scripts = [...html.matchAll(/<script\b[^>]*type\s*=\s*(["'])application\/ld\+json\1[^>]*>([\s\S]*?)<\/script>/gi)].slice(0, 64);
  for (const match of scripts) {
    if (Buffer.byteLength(match[2], "utf8") > 256 * 1024) continue;
    let value; try { value = JSON.parse(match[2]); } catch { continue; }
    const nodes = Array.isArray(value) ? value : [value];
    for (const node of nodes) {
      if (node?.["@type"] !== "ItemList" || !Array.isArray(node.itemListElement) || node.itemListElement.length > 100) continue;
      for (const item of node.itemListElement) if (item?.["@type"] === "ListItem" && typeof item.url === "string") urls.push(item.url);
    }
  }
  return urls;
}

function canonicalProduct(href, base, source) {
  try {
    let url = new URL(href, base);
    const collectionProductPrefix = `${source.collection}${source.productPrefix}`;
    if (url.pathname.startsWith(collectionProductPrefix)) {
      const handle = url.pathname.slice(collectionProductPrefix.length);
      if (decodeSafeProductHandle(handle) === null || url.username || url.password || url.hash || url.search) return null;
      url = new URL(`${source.productPrefix}${handle}`, url.origin);
    }
    url.search = "";
    url.hash = "";
    if (!url.pathname.startsWith(source.productPrefix)) return null;
    const handle = url.pathname.slice(source.productPrefix.length);
    if (decodeSafeProductHandle(handle) === null) return null;
    return resolveAllowedUrl(url.href, source).href;
  } catch {
    return null;
  }
}

function pageNumber(url) {
  if (!url.searchParams.has("page")) return 1;
  const values = url.searchParams.getAll("page");
  if (values.length !== 1 || !/^[1-9]\d{0,3}$/.test(values[0])) return null;
  return Number(values[0]);
}

function allowedCollectionPage(href, base, source, expectedPage) {
  try {
    const decodedHref = href.replace(/&(?:amp|#0*38|#x0*26);/gi, "&");
    const allowed = resolveAllowedUrl(new URL(decodedHref, base).href, source);
    if (allowed.pathname !== source.collection || allowed.username || allowed.password || allowed.hash) return null;
    const policy = source.pagination;
    if (!policy) return allowed.href;
    const keys = [...allowed.searchParams.keys()];
    if (new Set(keys).size !== keys.length || keys.some((key) => !policy.queryKeys.includes(key))) return null;
    const page = pageNumber(allowed);
    if (page !== expectedPage || page > policy.maxPages) return null;
    const cursors = allowed.searchParams.getAll("phcursor");
    if (policy.requireCursorAfterPageOne && page > 1 && cursors.length !== 1) return null;
    if (cursors.length && !/^[A-Za-z0-9._~-]{1,2048}$/.test(cursors[0])) return null;
    return allowed.href;
  } catch {
    return null;
  }
}

export async function discoverProductUrls({ source, fetchPage, checkpoint, robotsText, userAgent, productLimit }) {
  if (typeof robotsText !== "string") throw new TypeError("robotsText is required before discovery");
  if (typeof userAgent !== "string" || !userAgent.trim()) throw new TypeError("A user agent is required before discovery");
  if (source.pagination && !new Set(["page", "shopify-cursor"]).has(source.pagination.mode)) {
    throw new Error(`Unsupported pagination mode: ${source.pagination.mode}`);
  }

  const initial = resolveAllowedUrl(`https://${source.host}${source.collection}`, source).href;
  const validatePage = (rawUrl, label) => {
    const url = resolveAllowedUrl(rawUrl, source);
    const expectedPage = pageNumber(url);
    const allowed = expectedPage === null ? null : allowedCollectionPage(url.href, initial, source, expectedPage);
    if (!allowed) throw new Error(`Checkpoint ${label} is not an allowlisted collection page`);
    return allowed;
  };
  const validateProduct = (rawUrl) => {
    const url = resolveAllowedUrl(rawUrl, source);
    if (!url.pathname.startsWith(source.productPrefix)) throw new Error("Checkpoint product is not an allowlisted product URL");
    const handle = url.pathname.slice(source.productPrefix.length);
    if (decodeSafeProductHandle(handle) === null) throw new Error("Checkpoint product handle is malformed");
    url.search = "";
    return url.href;
  };
  const visited = new Set((checkpoint?.visitedPages ?? []).map((url) => validatePage(url, "visited page")));
  const checkpointProducts = [...(checkpoint?.productUrls ?? []), ...(checkpoint?.products ?? [])];
  const products = new Set(checkpointProducts.map((rawUrl) => {
    const allowed = resolveAllowedUrl(rawUrl, source);
    if (!allowed.pathname.startsWith(source.productPrefix)) throw new Error("Checkpoint product is not an allowlisted product URL");
    const validated = validateProduct(allowed.href);
    if (!isRobotsAllowed(robotsText, userAgent, `${allowed.pathname}${allowed.search}`)) {
      throw new Error(`Robots denied checkpoint product: ${allowed.href}`);
    }
    return validated;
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
    for (const href of itemListUrls(html)) {
      const product = canonicalProduct(href, pageUrl, source);
      if (product) products.add(product);
    }
    for (const anchor of anchors(html)) {
      const product = canonicalProduct(anchor.href, pageUrl, source);
      if (product) products.add(product);
      if (!nextPage && source.pagination) {
        nextPage = allowedCollectionPage(anchor.href, pageUrl, source, pageNumber(pageUrl) + 1);
      } else if (!nextPage && (anchor.rel ?? "").toLowerCase().split(/\s+/).includes("next")) {
        nextPage = allowedCollectionPage(anchor.href, pageUrl, source);
      }
    }
    if (productLimit !== undefined && products.size >= productLimit) {
      const productUrls = [...products].sort();
      return {
        productUrls,
        checkpoint: { visitedPages: [...visited].sort(), productUrls, ...(nextPage && !visited.has(nextPage) ? { nextPage } : {}) }
      };
    }
    page = nextPage;
  }

  const productUrls = [...products].sort();
  return {
    productUrls,
    checkpoint: { visitedPages: [...visited].sort(), productUrls }
  };
}
