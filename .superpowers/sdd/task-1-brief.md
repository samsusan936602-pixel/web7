# Task 1 Brief: Source allowlist and robots gate

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Global constraints

- Crawl only explicitly allowlisted hosts and same-host paths; evaluate robots before discovery.
- First live source is Ferris Wheel Press own-brand products; exclude licensed collaborations and third-party IP.
- Never infer absent SKU, price, currency, inventory, specifications, variants, rights, or Shopify IDs.
- Never remove watermarks, upscale images, invoke Shopify APIs, deploy, or publish.
- Candidate data and media remain isolated until the user approves named candidate revisions.
- Every production behavior follows RED → GREEN → REFACTOR.
- Stage and commit only files named by this task. Preserve unrelated changes.

## Files

- Create: `data/catalog/crawler-sources.json`
- Create: `scripts/catalog/crawler/source-registry.mjs`
- Create: `scripts/catalog/crawler/robots.mjs`
- Test: `scripts/catalog/crawler/source-registry.test.mjs`
- Test: `scripts/catalog/crawler/robots.test.mjs`

## Interfaces

- Produce `loadSourceRegistry(path)`.
- Produce `resolveAllowedUrl(rawUrl, source)`.
- Produce `isRobotsAllowed(text, userAgent, pathname)`.

## Required steps

1. Write failing allowlist tests proving the Ferris collection is accepted, an unknown host is rejected, HTTP is normalized to HTTPS only for the configured host, credentials/fragments are rejected, and cross-host redirects are rejected.
2. Run `node --test scripts/catalog/crawler/source-registry.test.mjs`; verify failure is caused by the missing behavior.
3. Implement the registry and exact initial configuration: host `ferriswheelpress.com`, collection `/collections/all`, product prefix `/products/`, delay `750`, concurrency `1`, generic fallback enabled.
4. Run the allowlist tests and obtain PASS.
5. Write failing robots tests for longest matching rule, `Allow` overriding a shorter `Disallow`, wildcard user-agent fallback, and `/products/` denial.
6. Run the robots test RED, implement the minimal parser, then rerun both test files and obtain PASS.
7. Self-review exact-host enforcement, redirect handling, path boundaries, deterministic behavior, and absence of secrets. Add a failing regression test before any behavioral correction.
8. Commit only Task 1 files with message `feat: gate crawler sources and robots`.

## Report contract

Write `.superpowers/sdd/task-1-report.md` with: status (`DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, or `BLOCKED`), files changed, RED evidence, GREEN commands/results, commit hash, self-review, and concerns. Return only status, commit, one-line test summary, and concerns.
