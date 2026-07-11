import { defineConfig } from "playwright/test";
import { randomUUID } from "node:crypto";

process.env.NO_PROXY = "127.0.0.1,localhost";
const catalogFixtureRunId = randomUUID();

export default defineConfig({
  metadata: { catalogFixtureRunId },
  globalTeardown: "./tests/fixtures/cleanup-catalog-test-route.mjs",
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:3008",
    trace: "retain-on-failure"
  },
  webServer: {
    command: "node tests/fixtures/start-catalog-test-server.mjs",
    url: "http://127.0.0.1:3008",
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ...process.env, NO_PROXY: "127.0.0.1,localhost", CATALOG_FIXTURE_RUN_ID: catalogFixtureRunId }
  }
});
