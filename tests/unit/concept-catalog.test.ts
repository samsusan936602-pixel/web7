import assert from "node:assert/strict";
import { test } from "node:test";

import {
  CONCEPT_CATALOG_STATUS,
  type ConceptProduct,
} from "../../src/data/concept-catalog.schema.ts";

test("concept schema exposes the local-only catalog status", () => {
  const concept = {
    catalogStatus: CONCEPT_CATALOG_STATUS,
    vendor: "SLOW PAPER",
  } satisfies Pick<ConceptProduct, "catalogStatus" | "vendor">;

  assert.deepEqual(concept, {
    catalogStatus: "local-concept",
    vendor: "SLOW PAPER",
  });
});
