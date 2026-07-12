import { resolveAllowedUrl } from "./source-registry.mjs";

export function createFetcher({ fetchImpl, delayMs, maxAttempts = 3, maxBytes, sleep, timeoutMs = 10_000 }) {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 3) {
    throw new RangeError("maxAttempts must be an integer from 1 to 3");
  }
  if (!Number.isInteger(maxBytes) || maxBytes < 1 || !Number.isFinite(maxBytes)) {
    throw new RangeError("maxBytes must be a finite positive integer");
  }
  if (typeof delayMs !== "number" || !Number.isFinite(delayMs) || delayMs < 0) {
    throw new RangeError("delayMs must be a finite non-negative number");
  }
  let queue = Promise.resolve();
  let hasCompletedRequest = false;

  async function readLimited(response) {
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
    return new TextDecoder().decode(bytes);
  }

  async function request(rawUrl, source) {
    const url = resolveAllowedUrl(rawUrl, source);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const calculatedWait = attempt === 1
        ? (hasCompletedRequest ? delayMs : 0)
        : delayMs * 2 ** (attempt - 2);
      const wait = Math.min(calculatedWait, 60_000);
      if (wait > 0) await sleep(wait);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error("Request timed out")), timeoutMs);
      let response;
      try {
        response = await fetchImpl(url.href, { redirect: "manual", signal: controller.signal });
        hasCompletedRequest = true;
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get("location");
          if (!location) throw new Error(`Redirect ${response.status} has no location`);
          resolveAllowedUrl(new URL(location, url).href, source);
          throw new Error(`Redirect ${response.status} is not followed`);
        }
        if (response.url) resolveAllowedUrl(response.url, source);
        if ((response.status === 429 || response.status === 503) && attempt < maxAttempts) continue;
        if (!response.ok) throw new Error(`Request failed with HTTP ${response.status}`);
        return await readLimited(response);
      } finally {
        clearTimeout(timer);
        hasCompletedRequest = true;
      }
    }
    throw new Error(`Request failed after ${maxAttempts} attempts`);
  }

  return function fetchQueued(rawUrl, source) {
    const result = queue.then(() => request(rawUrl, source));
    queue = result.catch(() => {});
    return result;
  };
}
