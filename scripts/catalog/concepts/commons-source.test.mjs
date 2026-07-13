import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildReviewedCommonsRecord,
  parseCommonsCandidates,
} from "./commons-source.mjs";

function page(overrides = {}) {
  return {
    pageid: 42,
    ns: 6,
    title: "File:Generic fountain pen.jpg",
    imageinfo: [{
      width: 2400,
      height: 1800,
      mime: "image/jpeg",
      url: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Generic_fountain_pen.jpg",
      thumburl: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Generic_fountain_pen.jpg/500px-Generic_fountain_pen.jpg",
      descriptionurl: "https://commons.wikimedia.org/wiki/File:Generic_fountain_pen.jpg",
      extmetadata: {
        License: { value: "cc-by-sa-4.0" },
        LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0" },
        Artist: { value: '<a href="/wiki/User:Example">Example Creator</a>' },
      },
    }],
    ...overrides,
  };
}

test("Commons candidates keep only strict licences, formats, dimensions, and unique originals", () => {
  const duplicateAlias = page({ pageid: 43, title: "File:Alias.jpg" });
  const tooSmall = page({
    pageid: 44,
    imageinfo: [{ ...page().imageinfo[0], url: "https://upload.wikimedia.org/wikipedia/commons/b/bb/small.jpg", width: 1200, height: 900 }],
  });
  const oldLicence = page({
    pageid: 45,
    imageinfo: [{
      ...page().imageinfo[0],
      url: "https://upload.wikimedia.org/wikipedia/commons/c/cc/old.jpg",
      extmetadata: { ...page().imageinfo[0].extmetadata, License: { value: "cc-by-2.0" } },
    }],
  });

  const candidates = parseCommonsCandidates({ query: { pages: [page(), duplicateAlias, tooSmall, oldLicence] } });

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].creator, "Example Creator");
  assert.equal(candidates[0].licenseId, "cc-by-sa-4.0");
  assert.equal(candidates[0].licenseUrl, "https://creativecommons.org/licenses/by-sa/4.0/");
  assert.equal(candidates[0].sourceUrl, page().imageinfo[0].url);
});

test("a passed visual review is required before a Commons candidate becomes downloadable", () => {
  const [candidate] = parseCommonsCandidates({ query: { pages: [page()] } });
  const review = {
    id: "generic-fountain-pen-hero",
    productHandle: "generic-fountain-pen",
    alt: "A dark fountain pen resting diagonally on plain paper.",
    watermark: false,
    branded: false,
    visualReview: "passed",
    retrievedAt: "2026-07-13",
  };

  const record = buildReviewedCommonsRecord(candidate, review);

  assert.equal(record.sourcePageUrl, candidate.sourcePageUrl);
  assert.equal(record.creator, "Example Creator");
  assert.equal(record.licenseChecked, true);
  assert.equal(record.visualReview, "passed");
  assert.throws(
    () => buildReviewedCommonsRecord(candidate, { ...review, branded: true }),
    /visual review/i,
  );
});
