import assert from "node:assert/strict";
import test from "node:test";

import * as policy from "./image-review-policy.mjs";

const REVIEWER_A = "human:550e8400-e29b-41d4-a716-446655440000";
const REVIEWER_B = "human:123e4567-e89b-42d3-a456-426614174000";

test("strictly parses the external trusted human reviewer environment value", () => {
  assert.equal(typeof policy.parseTrustedHumanReviewers, "function");
  assert.deepEqual([...policy.parseTrustedHumanReviewers(REVIEWER_A)], [REVIEWER_A]);
  assert.deepEqual([...policy.parseTrustedHumanReviewers(`${REVIEWER_A},${REVIEWER_B}`)], [REVIEWER_A, REVIEWER_B]);
  for (const invalid of [undefined, "", ` ${REVIEWER_A}`, `${REVIEWER_A} `, `${REVIEWER_A},`,
    `${REVIEWER_A},${REVIEWER_A}`, "human:catalog-reviewer", REVIEWER_A.toUpperCase()]) {
    assert.deepEqual([...policy.parseTrustedHumanReviewers(invalid)], [], String(invalid));
  }
});

test("candidate and normalized catalog unverified images use separate closed schemas", () => {
  const candidateImage = {
    bytes: 2048,
    warnings: [],
    localPath: "public/products/source-backed/01-view.jpg",
    width: 1600,
    height: 100,
    mimeType: "image/jpeg",
    sha256: "a".repeat(64),
    sourceUrl: "https://supplier.example/media/01.jpg",
    sourceProductUrl: "https://supplier.example/products/source-backed",
    rightsBasis: "unverified",
    rightsScope: "reuse authorization has not been verified",
    retrievedAt: "2026-07-14",
    alt: "Exact source product view.",
    status: "eligible",
    visualReview: "passed",
    semanticMatch: "exact-product",
    watermark: false,
    reviewType: "human",
    reviewer: REVIEWER_A,
    reviewedAt: "2026-07-14T00:00:00.000Z",
    reviewReason: "Exact product view with no visible watermark.",
  };
  const catalogBase = { ...candidateImage };
  delete catalogBase.bytes;
  delete catalogBase.warnings;
  const catalogImage = {
    ...catalogBase,
    id: "sp-local-0123456789ab-i-01",
    src: "products/source-backed/01-view.jpg",
    shopifyImageId: null,
  };
  assert.equal(policy.hasOnlyUnverifiedCandidateImageFields(candidateImage), true);
  assert.equal(policy.hasOnlyUnverifiedCandidateImageFields({ ...candidateImage, bytes: 0 }), false);
  assert.equal(policy.hasOnlyUnverifiedCandidateImageFields({ ...candidateImage, warnings: "none" }), false);
  assert.equal(policy.hasOnlyUnverifiedCandidateImageFields({ ...candidateImage,
    warnings: ["Authorization verified by supplier"] }), false);
  assert.equal(policy.hasOnlyUnverifiedCandidateImageFields({ ...candidateImage,
    warnings: ["Longest edge is below 1600px"] }), false, "eligible images require an empty warning audit");
  assert.equal(policy.hasOnlyUnverifiedCandidateImageFields({ ...candidateImage, status: "blocked", width: 100, height: 100,
    warnings: ["Longest edge is below 1600px"] }), true);
  assert.equal(policy.hasOnlyUnverifiedCandidateImageFields(catalogImage), false);
  assert.equal(policy.hasOnlyUnverifiedCatalogImageFields(catalogImage), true);
  for (const extra of [{ authorizationEvidence: "self-declared" }, { guessedGid: "gid://shopify/ProductImage/1" }]) {
    assert.equal(policy.hasOnlyUnverifiedCandidateImageFields({ ...candidateImage, ...extra }), false);
    assert.equal(policy.hasOnlyUnverifiedCatalogImageFields({ ...catalogImage, ...extra }), false);
  }
});
