import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const homePagePath = path.join(process.cwd(), "src/components/home-page.tsx");
const stylesPath = path.join(process.cwd(), "src/app/globals.css");

test("mobile headers keep search and account actions available", async () => {
  const [homePage, styles] = await Promise.all([
    readFile(homePagePath, "utf8"),
    readFile(stylesPath, "utf8"),
  ]);
  const mobileStyles = styles.slice(styles.indexOf("@media (max-width: 640px)"));

  assert.match(homePage, /<Link className="icon-button" href="\/search" aria-label="Search">/);
  assert.match(homePage, /<Link className="icon-button" href="\/account" aria-label="Account">/);
  assert.doesNotMatch(mobileStyles, /\.header-actions \.icon-button\s*\{\s*display:\s*none;/);
});
