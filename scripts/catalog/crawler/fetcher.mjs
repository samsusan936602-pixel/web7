import { resolveAllowedUrl } from "./source-registry.mjs";

export function createFetcher({ fetchImpl, delayMs, maxAttempts = 3, maxBytes, sleep, timeoutMs = 10_000,
  userAgent = "SlowPaperCatalogCrawler/1.0", now = Date.now, onRequest = () => {} }) {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 3) {
    throw new RangeError("maxAttempts must be an integer from 1 to 3");
  }
  if (!Number.isInteger(maxBytes) || maxBytes < 1 || !Number.isFinite(maxBytes)) {
    throw new RangeError("maxBytes must be a finite positive integer");
  }
  if (!Number.isInteger(delayMs) || delayMs < 0 || delayMs > 60_000) {
    throw new RangeError("delayMs must be an integer from 0 to 60000");
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) {
    throw new RangeError("timeoutMs must be an integer from 1 to 60000");
  }
  let queue = Promise.resolve();
  let hasCompletedRequest = false;

  async function readLimited(response, fatalUtf8 = false) {
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > maxBytes) {
      await response.body?.cancel("Response is too large");
      throw new Error("Response is too large");
    }
    if (!response.body) return "";

    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel("Response is too large");
          throw new Error("Response is too large");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    try {
      return new TextDecoder("utf-8", { fatal: fatalUtf8 }).decode(bytes);
    } catch {
      throw new Error("Response body is not valid UTF-8");
    }
  }

  async function request(rawUrl, source, includeMetadata = false) {
    const url = resolveAllowedUrl(rawUrl, source);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const wait = attempt === 1
        ? (hasCompletedRequest ? delayMs : 0)
        : Math.min(delayMs * 2 ** (attempt - 2), 60_000);
      if (wait > 0) await sleep(wait);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);
      let response;
      try {
        response = await fetchImpl(url.href, { redirect: "manual", signal: controller.signal,
          headers: new Headers({ "user-agent": userAgent }) });
        onRequest({ timestamp: now(), path: `${url.pathname}${url.search}`, status: response.status, attempt });
        hasCompletedRequest = true;
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get("location");
          if (!location) throw new Error(`Redirect ${response.status} has no location`);
          resolveAllowedUrl(new URL(location, url).href, source);
          throw new Error(`Redirect ${response.status} is not followed`);
        }
        if (response.url) resolveAllowedUrl(response.url, source);
        if ((response.status === 429 || response.status === 503) && attempt < maxAttempts) {
          await response.body?.cancel("Retrying response");
          continue;
        }
        if (!response.ok) throw new Error(`Request failed with HTTP ${response.status}`);
        const text = await readLimited(response, includeMetadata);
        return includeMetadata ? { text, contentType: response.headers.get("content-type") } : text;
      } finally {
        clearTimeout(timer);
        hasCompletedRequest = true;
      }
    }
    throw new Error(`Request failed after ${maxAttempts} attempts`);
  }

  function enqueue(rawUrl, source, includeMetadata) {
    const result = queue.then(() => request(rawUrl, source, includeMetadata));
    queue = result.catch(() => {});
    return result;
  }

  const fetchQueued = (rawUrl, source) => enqueue(rawUrl, source, false);
  fetchQueued.withMetadata = (rawUrl, source) => enqueue(rawUrl, source, true);
  return fetchQueued;
}
