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

test("matches wildcard rules within a path", () => {
  const robots = `
User-agent: *
Disallow: /products/*?variant=
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/products/blue-ink?variant=123"), false);
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/products/blue-ink"), true);
});

test("honors terminal anchors in rules", () => {
  const robots = `
User-agent: *
Disallow: /*.json$
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/products.json"), false);
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/products.json?view=public"), true);
});

test("ignores empty user-agent records and falls back to wildcard", () => {
  const robots = `
User-agent:
Disallow: /

User-agent: *
Disallow: /private/
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/collections/all"), true);
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/private/catalog"), false);
});

test("does not count a terminal anchor toward rule specificity", () => {
  const robots = `
User-agent: *
Allow: /foo
Disallow: /foo$
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/foo"), true);
});

test("does not count repeated wildcards toward rule specificity", () => {
  const robots = `
User-agent: *
Allow: /foo*
Disallow: /foo**
`;
  assert.equal(isRobotsAllowed(robots, "SlowPaperBot", "/foobar"), true);
});
