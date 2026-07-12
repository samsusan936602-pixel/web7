import assert from "node:assert/strict";
import test from "node:test";

import { isRobotsAllowed } from "./robots.mjs";

test("uses the longest matching rule", () => {
  const robots = `
User-agent: SlowPaperBot
Allow: /products/public/
Disallow: /products/
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/products/public/blue-ink"), true);
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/products/private/blue-ink"), false);
});

test("Allow wins over a shorter Disallow", () => {
  const robots = `
User-agent: SlowPaperBot
Disallow: /
Allow: /collections/all
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/collections/all"), true);
});

test("uses the wildcard user-agent group as fallback", () => {
  const robots = `
User-agent: OtherBot
Allow: /

User-agent: *
Disallow: /private/
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/private/catalog"), false);
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/collections/all"), true);
});

test("denies product discovery when /products/ is disallowed", () => {
  const robots = `
User-agent: *
Disallow: /products/
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/products/blue-ink"), false);
});
