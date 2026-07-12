import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { firefox } from "playwright";
import config from "../../playwright.config.ts";

test("default Playwright projects include Chromium and only an installed Firefox", () => {
  const projectNames = (config.projects ?? []).map((project) => project.name);
  assert.ok(projectNames.includes("chromium"));
  assert.equal(projectNames.includes("firefox"), existsSync(firefox.executablePath()));
});
