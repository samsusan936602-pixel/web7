import { rmSync } from "node:fs";
import { resolve } from "node:path";

export default async function cleanupCatalogTestRoute() {
  rmSync(resolve("src/app/catalog-layout-test-only"), { recursive: true, force: true });
}
