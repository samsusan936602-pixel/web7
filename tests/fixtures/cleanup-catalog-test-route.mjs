import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

export default async function cleanupCatalogTestRoute() {
  execFileSync(process.execPath, [resolve("tests/fixtures/cleanup-catalog-test-route-cli.mjs")], { stdio: "inherit" });
}
