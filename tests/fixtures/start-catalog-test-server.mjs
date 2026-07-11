import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { mountFixture, cleanupOwnedFixture, fixturePaths } from "./catalog-fixture-lifecycle.mjs";

const { source, target, statePath } = fixturePaths({
  workspaceRoot: process.cwd(),
  sourceRoot: "tests/fixtures/catalog-layout-test-only",
  targetRoot: "src/app/catalog-layout-test-only",
  stateRoot: "test-results/catalog-layout-fixture-run.json"
});
const runId = process.env.CATALOG_FIXTURE_RUN_ID;
if (!runId) throw new Error("CATALOG_FIXTURE_RUN_ID is required");
const marker = mountFixture({ source, target, statePath, runId });
const cleanup = () => {
  const result = cleanupOwnedFixture({ target, statePath, expectedRunId: marker.runId });
  if (!result.cleaned && result.reason !== "target-absent") console.error(`Fixture cleanup refused: ${result.reason}`);
  return result;
};

const child = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "dev", "-H", "127.0.0.1", "--port", "3008"], {
  stdio: "inherit",
  env: { ...process.env, NO_PROXY: "127.0.0.1,localhost" }
});

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => { const result = cleanup(); process.exit(result.cleaned || result.reason === "target-absent" ? (code ?? 0) : 1); });
