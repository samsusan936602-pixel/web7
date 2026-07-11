import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { join, resolve } from "node:path";

const markerName = ".catalog-layout-fixture-owner.json";
const schema = "slow-paper-catalog-fixture/v1";

export function fixturePaths({ workspaceRoot, sourceRoot, targetRoot, stateRoot }) {
  if (!workspaceRoot) throw new Error("workspaceRoot is required");
  return {
    source: resolve(workspaceRoot, sourceRoot),
    target: resolve(workspaceRoot, targetRoot),
    statePath: resolve(workspaceRoot, stateRoot)
  };
}

function sha256(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function sourceManifest(source) {
  return Object.fromEntries(readdirSync(source, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => [entry.name, sha256(join(source, entry.name))]));
}

/** @param {{source:string,target:string,statePath:string,runId?:string}} options */
export function mountFixture({ source, target, statePath, runId = randomUUID() }) {
  if (existsSync(target)) throw new Error(`Refusing to mount: target already exists: ${target}`);
  const files = sourceManifest(source);
  mkdirSync(target, { recursive: false });
  for (const name of Object.keys(files)) cpSync(join(source, name), join(target, name));
  const marker = { schema, runId, source: resolve(source), files };
  writeFileSync(join(target, markerName), JSON.stringify(marker, null, 2));
  mkdirSync(resolve(statePath, ".."), { recursive: true });
  writeFileSync(statePath, JSON.stringify({ schema, runId, target: resolve(target) }, null, 2));
  return marker;
}

/** @param {{target:string,statePath:string,expectedRunId?:string}} options */
export function cleanupOwnedFixture({ target, statePath, expectedRunId }) {
  if (!existsSync(target)) return { cleaned: false, reason: "target-absent" };
  if (!existsSync(statePath)) return { cleaned: false, reason: "state-absent" };
  let state;
  let marker;
  try {
    state = JSON.parse(readFileSync(statePath, "utf8"));
    marker = JSON.parse(readFileSync(join(target, markerName), "utf8"));
  } catch {
    return { cleaned: false, reason: "invalid-ownership-record" };
  }
  if (typeof expectedRunId !== "string" || !expectedRunId) return { cleaned: false, reason: "expected-run-id-required" };
  const runId = expectedRunId;
  if (state.schema !== schema || marker.schema !== schema || state.runId !== runId || marker.runId !== runId || resolve(state.target) !== resolve(target)) {
    return { cleaned: false, reason: "ownership-mismatch" };
  }
  const expectedNames = [...Object.keys(marker.files), markerName].sort();
  const actualNames = readdirSync(target, { withFileTypes: true }).map((entry) => entry.name).sort();
  if (actualNames.some((name, index) => name !== expectedNames[index]) || actualNames.length !== expectedNames.length) {
    return { cleaned: false, reason: "unexpected-files" };
  }
  for (const [name, hash] of Object.entries(marker.files)) {
    if (sha256(join(target, name)) !== hash) return { cleaned: false, reason: `hash-mismatch:${name}` };
  }
  rmSync(target, { recursive: true, force: false });
  rmSync(statePath, { force: true });
  return { cleaned: true, reason: "owned-fixture-verified" };
}

export const fixtureOwnership = { markerName, schema };
