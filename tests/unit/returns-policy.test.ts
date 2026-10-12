import assert from "node:assert/strict";
import test from "node:test";
import { policies } from "../../src/data/policies.ts";

test("returns policy defines a seven-day, condition-based return rule without invented operations", () => {
  const returnsPolicy = policies.find((policy) => policy.slug === "returns");
  assert.ok(returnsPolicy);
  const copy = [returnsPolicy.summary, ...returnsPolicy.sections.map((section) => section.body)].join(" ");

  assert.match(copy, /7 days/i);
  assert.match(copy, /unused/i);
  assert.match(copy, /original condition/i);
  assert.match(copy, /contact the store/i);
  assert.match(copy, /support@cobrfortex\.com/);
  assert.match(copy, /original payment method/);
  assert.doesNotMatch(copy, /refund within|return shipping is free|taxes|duties/i);
});
