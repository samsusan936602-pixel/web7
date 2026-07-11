import { expect, test } from "playwright/test";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanupOwnedFixture, mountFixture } from "./fixtures/catalog-fixture-lifecycle.mjs";

function sandbox() {
  const root = mkdtempSync(join(tmpdir(), "slow-paper-fixture-"));
  const source = join(root, "source");
  const target = join(root, "target");
  const statePath = join(root, "state", "run.json");
  mkdirSync(source);
  writeFileSync(join(source, "page.tsx"), "fixture page");
  return { root, source, target, statePath };
}

test("pre-existing unowned target is preserved", () => {
  const box = sandbox();
  mkdirSync(box.target); writeFileSync(join(box.target, "user.txt"), "mine");
  expect(() => mountFixture(box)).toThrow(/target already exists/);
  expect(readFileSync(join(box.target, "user.txt"), "utf8")).toBe("mine");
  rmSync(box.root, { recursive: true, force: true });
});

test("verified owned fixture is cleaned", () => {
  const box = sandbox(); const marker = mountFixture(box);
  expect(cleanupOwnedFixture({ ...box, expectedRunId: marker.runId })).toEqual({ cleaned: true, reason: "owned-fixture-verified" });
  rmSync(box.root, { recursive: true, force: true });
});

for (const mode of ["tampered", "extra-file"] as const) test(`${mode} fixture is preserved`, () => {
  const box = sandbox(); mountFixture(box);
  writeFileSync(join(box.target, mode === "tampered" ? "page.tsx" : "user.txt"), mode);
  expect(cleanupOwnedFixture(box).cleaned).toBe(false);
  expect(readFileSync(join(box.target, mode === "tampered" ? "page.tsx" : "user.txt"), "utf8")).toBe(mode);
  rmSync(box.root, { recursive: true, force: true });
});

test("concurrent mount is refused without disturbing owner", () => {
  const box = sandbox(); const owner = mountFixture({ ...box, runId: "owner-run" });
  expect(() => mountFixture({ ...box, runId: "concurrent-run" })).toThrow(/target already exists/);
  expect(cleanupOwnedFixture({ ...box, expectedRunId: owner.runId }).cleaned).toBe(true);
  rmSync(box.root, { recursive: true, force: true });
});
