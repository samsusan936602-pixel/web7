import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

export default async function cleanupCatalogTestRoute(config) {
  const runId = config.metadata?.catalogFixtureRunId;
  if (typeof runId !== "string" || !runId) throw new Error("Current catalog fixture run ID is missing from Playwright metadata");
  execFileSync(process.execPath, [resolve("tests/fixtures/cleanup-catalog-test-route-cli.mjs"), runId], { stdio: "inherit" });
}
