import assert from "node:assert/strict";
import test from "node:test";
import { policies } from "../../src/data/policies.ts";

test("customer policy copy avoids preview, test, and demo wording", () => {
  const customerCopy = policies
    .flatMap((policy) => [
      policy.title,
      policy.summary,
      policy.status,
      ...policy.sections.flatMap((section) => [section.heading, section.body]),
    ])
    .join("\n");

  assert.doesNotMatch(customerCopy, /\b(?:preview|test|demo)\b/i);
});
