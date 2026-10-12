import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

test("server runtime configuration remains compatible with next start", async () => {
  const config = await readFile(path.join(process.cwd(), "next.config.ts"), "utf8");

  assert.doesNotMatch(config, /output:\s*["']export["']/);
});
