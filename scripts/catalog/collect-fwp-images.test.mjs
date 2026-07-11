import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { collectCandidateMetadata } from "./collect-fwp-images.mjs";

test("collector replaces only discovery output and preserves curated review data", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "fwp-collector-"));
  const outputPath = path.join(root, "candidates.json");
  const curatedPath = path.join(root, "reviewed.json");
  await writeFile(outputPath, "stale candidate data");
  await writeFile(curatedPath, "manual alt and passed review");
  const fetchImpl = async () => ({ ok: true, json: async () => ({ images: ["//cdn.example/a.jpg"] }) });
  await collectCandidateMetadata([{ handle: "sample", url: "https://supplier.example/p", assetFolder: "https://supplier.example/approved-assets" }], { fetchImpl, outputPath });
  assert.equal(await readFile(curatedPath, "utf8"), "manual alt and passed review");
  const discovery = JSON.parse(await readFile(outputPath, "utf8"));
  assert.equal(discovery.products[0].assets[0].rightsStatus, "unreviewed-not-approved");
  assert.doesNotMatch(await readFile(outputPath, "utf8"), /stale candidate data/);
});
