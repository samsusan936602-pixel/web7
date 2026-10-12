# Task 2 Brief: Throttled fetcher, discovery, and resume checkpoint

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Global constraints

- Crawl only explicitly allowlisted hosts and same-host paths; evaluate robots before discovery.
- Never infer product facts or invoke Shopify/deploy/publish.
- Use concurrency 1, bounded retries/timeouts/bytes, and deterministic ordering.
- Every behavior follows RED → GREEN → REFACTOR.
- Commit only task files and preserve unrelated changes.

## Files

- Create: `scripts/catalog/crawler/fetcher.mjs`
- Create: `scripts/catalog/crawler/discover.mjs`
- Create: `scripts/catalog/crawler/fetcher.test.mjs`
- Create: `scripts/catalog/crawler/discover.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/collection-page-1.html`
- Create: `scripts/catalog/crawler/fixtures/collection-page-2.html`

## Interfaces

- Consume Task 1 `resolveAllowedUrl` and `isRobotsAllowed` where applicable.
- Produce `createFetcher({fetchImpl, delayMs, maxAttempts, maxBytes, sleep})`.
- Produce `discoverProductUrls({source, fetchPage, checkpoint})`.

## Required steps

1. Write failing fetcher tests for one active request, minimum delay, retry of 429/503 using bounded backoff, no retry of 404, timeout abort, response-size limit, and disallowed redirect.
2. Run `node --test scripts/catalog/crawler/fetcher.test.mjs` and verify the correct RED.
3. Implement the smallest queued fetcher with three attempts, injected sleep/clock suitable for deterministic tests, AbortController, and byte-limited body reading.
4. Run fetcher tests and obtain PASS.
5. Write failing discovery tests using the two fixtures for canonical deduplication, same-host filtering, next-page traversal, collection-loop termination, and checkpoint resume.
6. Run RED discovery tests, implement discovery, and rerun both test files until PASS.
7. Self-review retry amplification, robots-before-discovery integration boundary, pagination loops, deterministic ordering, checkpoint ownership, and cross-host redirect rejection. Add a failing regression test before correcting behavior.
8. Commit only Task 2 files with `git commit -m "feat: add resumable catalog discovery"`.

## Report contract

Write `.superpowers/sdd/task-2-report.md` with status, files, RED evidence, GREEN commands/results, commit hash, self-review, and concerns. Return only status, commit, one-line test summary, and concerns.
