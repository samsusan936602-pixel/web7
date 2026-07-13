const LICENSES = new Map([
  ["cc0", { id: "cc0-1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" }],
  ["cc0-1.0", { id: "cc0-1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/" }],
  ["cc-by-4.0", { id: "cc-by-4.0", url: "https://creativecommons.org/licenses/by/4.0/" }],
  ["cc-by-sa-4.0", { id: "cc-by-sa-4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/" }],
]);
const MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);

function cleanText(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function exactHttps(value, hostname, pathPrefix) {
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

export function parseCommonsCandidates(response) {
  const pages = Array.isArray(response?.query?.pages) ? response.query.pages : [];
  const seenSourceUrls = new Set();
  const candidates = [];

  for (const page of pages) {
    const image = page?.imageinfo?.[0];
    const metadata = image?.extmetadata;
    const licence = LICENSES.get(String(metadata?.License?.value ?? "").toLowerCase());
    const creator = cleanText(metadata?.Artist?.value);
    if (page?.ns !== 6 || !image || !licence || !creator) continue;
    if (!MIMES.has(image.mime) || Math.max(image.width ?? 0, image.height ?? 0) < 1600) continue;
    if (!exactHttps(image.url, "upload.wikimedia.org", "/wikipedia/commons/")) continue;
    if (!exactHttps(image.descriptionurl, "commons.wikimedia.org", "/wiki/File:")) continue;
    if (seenSourceUrls.has(image.url)) continue;
    seenSourceUrls.add(image.url);
    candidates.push({
      pageId: page.pageid,
      title: cleanText(metadata?.ObjectName?.value) || String(page.title ?? "").replace(/^File:/, ""),
      sourceUrl: image.url,
      sourcePageUrl: image.descriptionurl,
      reviewThumbnailUrl: exactHttps(image.thumburl, "upload.wikimedia.org", "/wikipedia/commons/")
        ? image.thumburl
        : image.url,
      width: image.width,
      height: image.height,
      mimeType: image.mime,
      licenseId: licence.id,
      licenseUrl: licence.url,
      creator,
    });
  }
  return candidates;
}

export function buildReviewedCommonsRecord(candidate, review) {
  if (!candidate || !exactHttps(candidate.sourceUrl, "upload.wikimedia.org", "/wikipedia/commons/")) {
    throw new Error("eligible Commons candidate is required");
  }
  if (review?.visualReview !== "passed" || review?.watermark !== false || review?.branded !== false) {
    throw new Error("visual review must pass without watermark or branding");
  }
  for (const field of ["id", "productHandle", "alt", "retrievedAt"]) {
    if (typeof review?.[field] !== "string" || !review[field].trim()) throw new Error(`review.${field} is required`);
  }
  return {
    id: review.id,
    productHandle: review.productHandle,
    sourceUrl: candidate.sourceUrl,
    sourcePageUrl: candidate.sourcePageUrl,
    licenseId: candidate.licenseId,
    licenseUrl: candidate.licenseUrl,
    creator: candidate.creator,
    licenseChecked: true,
    retrievedAt: review.retrievedAt,
    watermark: false,
    branded: false,
    alt: review.alt,
    visualReview: "passed",
  };
}
