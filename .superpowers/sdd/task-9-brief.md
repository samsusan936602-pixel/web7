# Task 9 Brief: CLI orchestration and first controlled draft crawl

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Constraints

- Commands are separate: crawl cannot import; manifest cannot approve; import requires explicit approval path.
- Unknown sources/hosts fail closed. No shell interpolation, credentials, Shopify APIs, deploy, or publish.
- Live crawl only after current robots evaluation permits exact paths.
- Ferris crawl concurrency 1, minimum delay 750ms, bounded retries/timeouts/bytes, same-host only.
- Crawl Ferris Wheel Press own-brand products only; licensed/third-party IP candidates are blocked, never silently dropped.
- Candidate/checkpoint/media/manifest output remains ignored/untracked. Do not create an approval artifact and do not call local importer after crawl.
- Production catalog/media/generated storefront must remain byte-identical and contain one product.
- Strict TDD.

## Files

- Create `scripts/catalog/crawler/cli.mjs`
- Create `scripts/catalog/crawler/cli.test.mjs`
- Modify `package.json`/lock only for exact scripts/dependencies needed.
- Create `docs/catalog/product-crawler.md`

## Interfaces/commands

- `npm run catalog:crawl -- --source ferris-wheel-press`
- `npm run catalog:manifest`
- `npm run catalog:import -- --approval <path> [--dry-run]`

## Required behavior

1. RED CLI tests: commands separate, crawl cannot import, import requires approval, unknown source/flags reject, dry-run zero production writes, deterministic exit codes and summaries, no shell interpolation.
2. Orchestrate Tasks 1-8 with dependency injection for offline tests. Crawl: load source, fetch robots, fail closed, discover, fetch/parse adapter, download candidate media, write candidate revisions/checkpoint. Manifest: read verified revisions and write deterministic JSON+Markdown. Import: delegate only after approval validation.
3. Documentation: exact commands/output paths, rate limits, robots behavior, review statuses, approval/recovery process, source addition, Shopify non-operation.
4. Run deterministic full crawler tests.
5. Live smoke: fetch robots and at most one collection + one product, record request counts/status; stop on denial or unexpected structure.
6. If smoke passes, run first full Ferris draft crawl with concurrency 1 and 750ms minimum delay, resumable checkpoint. Do not bypass rate limits. Generate review manifest only.
7. Audit manifest: counts by reviewable/needs-input/blocked; licensed exclusions; missing facts; duplicate IDs/SKUs; currencies; image dimensions; suspicious volume. No approval artifact.
8. Prove production catalog/media/generated/Shopify state unchanged before/after via byte snapshot and Git diff.
9. Commit only CLI/tests/docs/package script changes with `git commit -m "feat: orchestrate controlled product crawl"`; never commit generated crawl output.

## Report

Write untracked `.superpowers/sdd/crawler-task-9-report.md` with RED/GREEN, live robots/source/date/request counts, candidate status counts/warnings, output manifest paths, production snapshots, commit, concerns. Return status, commit, tests/live summary, concerns.
