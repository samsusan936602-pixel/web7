const HUMAN_REVIEWER_ID = /^human:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const UNVERIFIED_CANDIDATE_IMAGE_FIELDS = new Set([
  "alt",
  "bytes",
  "candidatePath",
  "height",
  "localPath",
  "mimeType",
  "reviewedAt",
  "reviewer",
  "reviewReason",
  "reviewType",
  "retrievedAt",
  "rightsBasis",
  "rightsScope",
  "semanticMatch",
  "sha256",
  "sourceProductUrl",
  "sourceUrl",
  "status",
  "visualReview",
  "warnings",
  "watermark",
  "width",
]);

const UNVERIFIED_CATALOG_IMAGE_FIELDS = new Set([
  ...[...UNVERIFIED_CANDIDATE_IMAGE_FIELDS].filter((field) => !["bytes", "candidatePath", "warnings"].includes(field)),
  "id",
  "shopifyImageId",
  "src",
]);

export function parseTrustedHumanReviewers(value) {
  if (typeof value !== "string" || value.length === 0) return new Set();
  const reviewers = value.split(",");
  if (reviewers.some((reviewer) => !HUMAN_REVIEWER_ID.test(reviewer)) || new Set(reviewers).size !== reviewers.length) {
    return new Set();
  }
  return new Set(reviewers);
}

export function isTrustedHumanReviewer(reviewer, trustedHumanReviewers) {
  return typeof reviewer === "string" && HUMAN_REVIEWER_ID.test(reviewer) &&
    trustedHumanReviewers !== null && typeof trustedHumanReviewers === "object" &&
    Object.getPrototypeOf(trustedHumanReviewers) === Set.prototype &&
    Set.prototype.has.call(trustedHumanReviewers, reviewer);
}

export function hasEligibleImageDimensions(image) {
  return Number.isInteger(image?.width) && image.width > 0 &&
    Number.isInteger(image?.height) && image.height > 0 &&
    Math.max(image.width, image.height) >= 1600;
}

function hasOnlyFields(image, fields) {
  try {
    if (!image || typeof image !== "object" || Array.isArray(image)) return false;
    const prototype = Object.getPrototypeOf(image);
    if (prototype !== Object.prototype && prototype !== null) return false;
    return Reflect.ownKeys(image).every((field) => typeof field === "string" && fields.has(field));
  } catch {
    return false;
  }
}

export function hasValidCandidateImageTransportAudit(image) {
  try {
    const hasBytes = Object.hasOwn(image, "bytes");
    const hasWarnings = Object.hasOwn(image, "warnings");
    if (hasBytes !== hasWarnings) return false;
    if (!hasBytes) return true;
    if (!Number.isSafeInteger(image.bytes) || image.bytes <= 0 || !Array.isArray(image.warnings) ||
        Object.getPrototypeOf(image.warnings) !== Array.prototype || image.warnings.length > 1) return false;
    const keys = Object.keys(image.warnings);
    if (keys.length !== image.warnings.length || keys.some((key, index) => key !== String(index))) return false;
    if (image.status === "eligible") return image.warnings.length === 0;
    return image.status === "blocked" && image.warnings.length === 1 &&
      image.warnings[0] === "Longest edge is below 1600px" &&
      Number.isInteger(image.width) && Number.isInteger(image.height) && Math.max(image.width, image.height) < 1600;
  } catch {
    return false;
  }
}

export function hasOnlyUnverifiedCandidateImageFields(image) {
  return hasOnlyFields(image, UNVERIFIED_CANDIDATE_IMAGE_FIELDS) && hasValidCandidateImageTransportAudit(image);
}

export function hasOnlyUnverifiedCatalogImageFields(image) {
  return hasOnlyFields(image, UNVERIFIED_CATALOG_IMAGE_FIELDS);
}
