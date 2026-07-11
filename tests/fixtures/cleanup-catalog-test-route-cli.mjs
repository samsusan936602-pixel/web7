import { resolve } from "node:path";
import { cleanupOwnedFixture } from "./catalog-fixture-lifecycle.mjs";

const result = cleanupOwnedFixture({
  target: resolve("src/app/catalog-layout-test-only"),
  statePath: resolve("test-results/catalog-layout-fixture-run.json"),
  expectedRunId: process.argv[2]
});
if (!result.cleaned && result.reason !== "target-absent") {
  console.error(`Fixture cleanup refused: ${result.reason}`);
  process.exit(1);
}
console.log(`Fixture cleanup: ${result.reason}`);
