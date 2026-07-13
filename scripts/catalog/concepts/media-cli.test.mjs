import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("validate-images concept mode reads only the isolated concept manifest", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "slow-paper-concept-cli-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "data", "catalog", "concepts"), { recursive: true });
  await writeFile(path.join(root, "data", "catalog", "concepts", "image-manifest.json"), "[]\n");
  const script = new URL("../validate-images.mjs", import.meta.url);

  const result = spawnSync(process.execPath, [script.pathname.replace(/^\/([A-Za-z]:)/, "$1"), "--concepts"], {
    cwd: root,
    encoding: "utf8",
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^PASS concept-images=0/m);
});
