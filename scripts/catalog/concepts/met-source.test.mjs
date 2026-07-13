import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildReviewedMetRecord,
  discoverMetObjects,
} from "./met-source.mjs";

function metObject(overrides = {}) {
  return {
    objectID: 123,
    isPublicDomain: true,
    primaryImage: "https://images.metmuseum.org/CRDImages/es/original/DP123.jpg",
    primaryImageSmall: "https://images.metmuseum.org/CRDImages/es/web-large/DP123.jpg",
    objectURL: "https://www.metmuseum.org/art/collection/search/123",
    title: "Writing case",
    objectName: "Writing Case",
    ...overrides,
  };
}

test("a visually reviewed Met Open Access object becomes a guarded CC0 record", () => {
  const record = buildReviewedMetRecord(metObject(), {
    id: "archive-writing-case-hero",
    productHandle: "archive-writing-case-gift-set",
    alt: "A fitted writing case with compartments on a neutral background.",
    watermark: false,
    branded: false,
    visualReview: "passed",
    retrievedAt: "2026-07-13",
  });

  assert.equal(record.sourceUrl, metObject().primaryImage);
  assert.equal(record.sourcePageUrl, metObject().objectURL);
  assert.equal(record.licenseId, "cc0-1.0");
  assert.equal(record.licenseUrl, "https://creativecommons.org/publicdomain/zero/1.0/");
  assert.equal(record.creator, "The Metropolitan Museum of Art");
  assert.equal(record.licenseChecked, true);
  assert.equal(record.visualReview, "passed");
});

test("non-public-domain, missing-image, and unreviewed records are rejected", () => {
  const review = {
    id: "archive-writing-case-hero",
    productHandle: "archive-writing-case-gift-set",
    alt: "A fitted writing case with compartments on a neutral background.",
    watermark: false,
    branded: false,
    visualReview: "passed",
    retrievedAt: "2026-07-13",
  };

  assert.throws(() => buildReviewedMetRecord(metObject({ isPublicDomain: false }), review), /public domain/i);
  assert.throws(() => buildReviewedMetRecord(metObject({ primaryImage: "" }), review), /image/i);
  assert.throws(() => buildReviewedMetRecord(metObject(), { ...review, visualReview: "pending" }), /visual review/i);
});

test("discovery fetches search IDs serially, removes duplicates, and keeps eligible objects", async () => {
  const calls = [];
  const responses = new Map([
    ["https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=writing+case", { total: 2, objectIDs: [123, 124] }],
    ["https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=desk+set", { total: 2, objectIDs: [124, 125] }],
    ["https://collectionapi.metmuseum.org/public/collection/v1/objects/123", metObject()],
    ["https://collectionapi.metmuseum.org/public/collection/v1/objects/124", metObject({ objectID: 124, isPublicDomain: false })],
    ["https://collectionapi.metmuseum.org/public/collection/v1/objects/125", metObject({ objectID: 125, primaryImage: "" })],
  ]);
  const fetchImpl = async (url) => {
    calls.push(String(url));
    return { ok: true, json: async () => responses.get(String(url)) };
  };

  const objects = await discoverMetObjects(["writing case", "desk set"], {
    fetchImpl,
    delayMs: 0,
    maximumObjects: 10,
  });

  assert.deepEqual(objects.map(({ objectID }) => objectID), [123]);
  assert.deepEqual(calls.slice(0, 2), [
    "https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=writing+case",
    "https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&q=desk+set",
  ]);
  assert.equal(calls.filter((url) => url.endsWith("/objects/124")).length, 1);
});

test("discovery skips inaccessible objects and retries transient detail responses", async () => {
  const attempts = new Map();
  const slept = [];
  const fetchImpl = async (url) => {
    const value = String(url);
    attempts.set(value, (attempts.get(value) ?? 0) + 1);
    if (value.includes("/search?")) {
      return { ok: true, status: 200, json: async () => ({ objectIDs: [201, 202, 203] }) };
    }
    if (value.endsWith("/201")) return { ok: false, status: 403 };
    if (value.endsWith("/202") && attempts.get(value) === 1) return { ok: false, status: 429 };
    return {
      ok: true,
      status: 200,
      json: async () => metObject({ objectID: Number(value.split("/").at(-1)) }),
    };
  };

  const objects = await discoverMetObjects(["writing case"], {
    fetchImpl,
    delayMs: 0,
    retryDelayMs: 25,
    maximumObjects: 3,
    sleep: async (milliseconds) => slept.push(milliseconds),
  });

  assert.deepEqual(objects.map(({ objectID }) => objectID), [202, 203]);
  assert.equal(attempts.get("https://collectionapi.metmuseum.org/public/collection/v1/objects/202"), 2);
  assert.deepEqual(slept, [25]);
});
