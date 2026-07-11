import { defineConfig } from "playwright/test";

process.env.NO_PROXY = "127.0.0.1,localhost";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:3008",
    trace: "retain-on-failure"
  },
  webServer: {
    command: "npm run dev -- --port 3008",
    url: "http://127.0.0.1:3008",
    reuseExistingServer: false,
    timeout: 120_000,
    env: { ...process.env, CATALOG_LAYOUT_TEST: "1", NO_PROXY: "127.0.0.1,localhost" }
  }
});
