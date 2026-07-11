import { cpSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const source = resolve("tests/fixtures/catalog-layout-test-only");
const target = resolve("src/app/catalog-layout-test-only");
const cleanup = () => rmSync(target, { recursive: true, force: true });

cleanup();
cpSync(source, target, { recursive: true });

const child = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "dev", "-H", "127.0.0.1", "--port", "3008"], {
  stdio: "inherit",
  env: { ...process.env, NO_PROXY: "127.0.0.1,localhost" }
});

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code) => { cleanup(); process.exit(code ?? 0); });
process.on("exit", cleanup);
