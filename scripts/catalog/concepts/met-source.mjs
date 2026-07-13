const MET_API_ROOT = "https://collectionapi.metmuseum.org/public/collection/v1";
const MET_IMAGE_HOST = "images.metmuseum.org";
const MET_OBJECT_HOST = "www.metmuseum.org";
const CC0_URL = "https://creativecommons.org/publicdomain/zero/1.0/";

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function exactHttpsHost(value, hostname, pathPrefix) {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && url.hostname === hostname
      && url.pathname.startsWith(pathPrefix)
      && !url.username
      && !url.password;
  } catch {
    return false;
  }
}

function eligibleMetObject(object) {
  return Boolean(
    object?.isPublicDomain === true
    && Number.isInteger(object.objectID)
    && exactHttpsHost(object.primaryImage, MET_IMAGE_HOST, "/CRDImages/")
    && exactHttpsHost(object.objectURL, MET_OBJECT_HOST, "/art/collection/search/"),
  );
}

async function fetchJson(fetchImpl, url, {
  allowInaccessible = false,
  retryDelayMs,
  sleep,
} = {}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetchImpl(url, {
      headers: { "user-agent": "SlowPaperLicensedMedia/1.0" },
    });
    if (response?.ok) return response.json();
    const status = response?.status;
    if (allowInaccessible && [403, 404].includes(status)) return null;
    if ((status === 429 || status >= 500) && attempt < 2) {
      await sleep(retryDelayMs * (attempt + 1));
      continue;
    }
    throw new Error(`Met API request failed with HTTP ${status ?? "unknown"}`);
  }
  throw new Error("Met API request exhausted retries");
}

export async function discoverMetObjects(queries, {
  fetchImpl = globalThis.fetch,
  delayMs = 150,
  retryDelayMs = 1_500,
  maximumObjects = 80,
  sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
} = {}) {
  if (!Array.isArray(queries) || queries.length === 0 || queries.some((query) => !nonEmpty(query))) {
    throw new TypeError("queries must contain search terms");
  }
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl must be a function");
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60_000) throw new RangeError("delayMs must be from 0 to 60000");
  if (!Number.isInteger(retryDelayMs) || retryDelayMs < 0 || retryDelayMs > 60_000) throw new RangeError("retryDelayMs must be from 0 to 60000");
  if (!Number.isInteger(maximumObjects) || maximumObjects < 1) throw new RangeError("maximumObjects must be positive");

  const ids = [];
  const seen = new Set();
  for (const [index, query] of queries.entries()) {
    if (index > 0 && delayMs > 0) await sleep(delayMs);
    const url = new URL(`${MET_API_ROOT}/search`);
    url.searchParams.set("hasImages", "true");
    url.searchParams.set("q", query);
    const result = await fetchJson(fetchImpl, url, { retryDelayMs, sleep });
    for (const id of result?.objectIDs ?? []) {
      if (!Number.isInteger(id) || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      if (ids.length >= maximumObjects) break;
    }
    if (ids.length >= maximumObjects) break;
  }

  const eligible = [];
  for (const [index, id] of ids.entries()) {
    if ((queries.length > 0 || index > 0) && delayMs > 0) await sleep(delayMs);
    const object = await fetchJson(fetchImpl, `${MET_API_ROOT}/objects/${id}`, {
      allowInaccessible: true,
      retryDelayMs,
      sleep,
    });
    if (eligibleMetObject(object)) eligible.push(object);
  }
  return eligible;
}

export function buildReviewedMetRecord(object, review) {
  if (object?.isPublicDomain !== true) throw new Error("Met object must be public domain");
  if (!exactHttpsHost(object?.primaryImage, MET_IMAGE_HOST, "/CRDImages/")) {
    throw new Error("Met object must provide an eligible image");
  }
  if (!exactHttpsHost(object?.objectURL, MET_OBJECT_HOST, "/art/collection/search/")) {
    throw new Error("Met object must provide an official source page");
  }
  if (review?.visualReview !== "passed" || review?.watermark !== false || review?.branded !== false) {
    throw new Error("visual review must pass without watermark or branding");
  }
  for (const field of ["id", "productHandle", "alt", "retrievedAt"]) {
    if (!nonEmpty(review?.[field])) throw new Error(`review.${field} is required`);
  }

  return {
    id: review.id,
    productHandle: review.productHandle,
    sourceUrl: object.primaryImage,
    sourcePageUrl: object.objectURL,
    licenseId: "cc0-1.0",
    licenseUrl: CC0_URL,
    creator: "The Metropolitan Museum of Art",
    licenseChecked: true,
    retrievedAt: review.retrievedAt,
    watermark: false,
    branded: false,
    alt: review.alt,
    visualReview: "passed",
  };
}
