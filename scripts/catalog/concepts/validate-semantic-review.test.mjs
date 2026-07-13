import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";

import { validateSemanticReview } from "./validate-semantic-review.mjs";

function validProduct(overrides = {}) {
  return {
    handle: "midnight-fountain-pen",
    sourceProductUrl: "https://products.example/midnight-fountain-pen",
    variants: [{ id: "default", imageId: "concept-image-001" }],
    ...overrides,
  };
}

function validImage(overrides = {}) {
  return {
    id: "concept-image-001",
    productHandle: "midnight-fountain-pen",
    sourceUrl: "https://images.example/midnight-fountain-pen.jpg",
    ...overrides,
  };
}

function validReview(overrides = {}) {
  return {
    productHandle: "midnight-fountain-pen",
    imageId: "concept-image-001",
    decision: "approved",
    reviewer: "semantic-audit-test",
    reviewedAt: "2026-07-13",
    exactProductMatch: true,
    exactVariantMatch: true,
    sourceProductUrl: "https://products.example/midnight-fountain-pen",
    sourceImageUrl: "https://images.example/midnight-fountain-pen.jpg",
    observedSubject: "A dark blue fountain pen on cream paper.",
    rejectionReasons: [],
    ...overrides,
  };
}

test("an approval with exact source-linked evidence passes", () => {
  const result = validateSemanticReview([validReview()], [validProduct()], [validImage()]);

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.summary, { total: 1, approved: 1, rejected: 0 });
});

test("missing contract fields and conflicting approval evidence fail closed", () => {
  const review = validReview({
    reviewer: "",
    exactProductMatch: false,
    sourceProductUrl: "https://products.example/another-product",
    sourceImageUrl: "https://images.example/another-image.jpg",
    rejectionReasons: ["not-exact-product-match"],
  });

  const { errors } = validateSemanticReview([review], [validProduct()], [validImage()]);
  const message = errors.join("\n");

  assert.match(message, /reviewer is required/i);
  assert.match(message, /exactProductMatch must be true for an approval/i);
  assert.match(message, /sourceProductUrl must equal/i);
  assert.match(message, /sourceImageUrl must equal/i);
  assert.match(message, /rejectionReasons must be empty for an approval/i);
});

test("an approval for visually distinct variants requires an exact variant match", () => {
  const product = validProduct({
    variants: [
      { id: "fine", imageId: "concept-image-001" },
      { id: "medium", imageId: "concept-image-002" },
    ],
  });
  const images = [validImage(), validImage({ id: "concept-image-002", sourceUrl: "https://images.example/medium.jpg" })];

  const { errors } = validateSemanticReview(
    [validReview({ exactVariantMatch: false })],
    [product],
    images,
  );

  assert.match(errors.join("\n"), /exactVariantMatch must be true when variants differ visually/i);
});

test("a rejection preserves truthful negative evidence and reasons", () => {
  const review = validReview({
    decision: "rejected",
    exactProductMatch: false,
    exactVariantMatch: false,
    rejectionReasons: ["archive-or-generic-reference", "not-exact-product-match"],
  });

  const result = validateSemanticReview([review], [validProduct()], [validImage()]);

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.summary, { total: 1, approved: 0, rejected: 1 });
});

test("the CLI validates the repository semantic evidence", () => {
  const output = execFileSync(process.execPath, ["scripts/catalog/concepts/validate-semantic-review.mjs"], {
    cwd: process.cwd(),
    encoding: "utf8",
  });

  assert.match(output, /PASS reviews=160 approved=0 rejected=160/);
});
