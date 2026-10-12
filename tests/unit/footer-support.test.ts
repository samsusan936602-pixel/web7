import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

test("support email link has a touch-friendly target", async () => {
  const stylesheet = await readFile(path.join(process.cwd(), "src/app/globals.css"), "utf8");

  assert.match(stylesheet, /\.footer-support\s*\{[^}]*min-height:\s*44px;/);
});
