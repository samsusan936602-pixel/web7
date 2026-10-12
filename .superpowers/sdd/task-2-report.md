# Task 2 Report

## Status

DONE_WITH_CONCERNS

## Files

- `scripts/catalog/crawler/fetcher.mjs`
- `scripts/catalog/crawler/discover.mjs`
- `scripts/catalog/crawler/fetcher.test.mjs`
- `scripts/catalog/crawler/discover.test.mjs`
- `scripts/catalog/crawler/fixtures/collection-page-1.html`
- `scripts/catalog/crawler/fixtures/collection-page-2.html`

## RED evidence

- `node --test scripts/catalog/crawler/fetcher.test.mjs`: failed with `ERR_MODULE_NOT_FOUND` for the missing fetcher.
- `node --test scripts/catalog/crawler/discover.test.mjs`: failed with `ERR_MODULE_NOT_FOUND` for the missing discovery module.
- Initial combined discovery GREEN attempt exposed collection links incorrectly classified as products (3 expected assertion failures), then passed after the minimal prefix check.
- Cross-host final-response regression test failed with `Missing expected rejection`, then passed after final URL validation.

## GREEN commands/results

- `node --test scripts/catalog/crawler/fetcher.test.mjs`: 8 passed, 0 failed after regression correction.
- `node --test scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/fetcher.test.mjs`: 11 passed, 0 failed.
- Final: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/robots.test.mjs scripts/catalog/crawler/fetcher.test.mjs scripts/catalog/crawler/discover.test.mjs`: 26 passed, 0 failed.
- `git diff --check`: clean.

## Commit

`2033335ac5eb65b7962bc94b8da2367b16e73f11`

## Self-review

- Retry amplification is capped by `maxAttempts`; only 429/503 retry, with bounded exponential waits.
- Fetch operations are serialized through one queue and retain deterministic submission order.
- Pagination stops on visited pages; outputs and checkpoint arrays are deterministically sorted.
- Caller checkpoints are copied rather than mutated; the returned checkpoint owns updated state.
- Manual redirects and reported final response URLs are checked through the Task 1 allowlist.
- Responses are bounded by declared and streamed byte counts; requests are aborted on timeout.
- Robots evaluation remains an explicit pre-discovery integration boundary because the required discovery interface supplies neither robots text nor a robots decision.

## Concerns

- `discoverProductUrls` must only be invoked after the caller has applied `isRobotsAllowed`; this interface cannot independently evaluate robots without robots content/user-agent input.
- HTML extraction is intentionally minimal and fixture-oriented; malformed markup or script-generated pagination is not supported.

## Review-fix evidence (2026-07-13)

### Status

DONE

### RED evidence

- `node --test scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/fetcher.test.mjs` produced 6 focused failures: missing robots inputs were not rejected, collection/pagination robots rules were not enforced, malicious checkpoint URLs reached discovery, body timeout ended at headers, numeric bounds were not validated, and oversized streams were not cancelled.
- The stalled-body RED was bounded with a 30 ms diagnostic fallback and failed with `Body remained stalled`, proving the request timeout was inactive during body reads.

### GREEN evidence

- Focused discovery: `node --test scripts/catalog/crawler/discover.test.mjs` — 6 passed, 0 failed.
- Focused fetcher: `node --test scripts/catalog/crawler/fetcher.test.mjs` — 11 passed, 0 failed.
- Exact final command: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/robots.test.mjs scripts/catalog/crawler/fetcher.test.mjs scripts/catalog/crawler/discover.test.mjs` — 32 passed, 0 failed.
- `git diff --check` — clean.

### Fix commit

`3a0ffc7b8f660f2c6acaf38962148c9d17340126`

### Self-review

- Discovery now requires non-missing `robotsText` and `userAgent`, checks the initial collection and every pagination target before `fetchPage`, and fails closed on denial.
- The initial collection, checkpoint next/visited/product URLs, discovered pagination targets, and discovered products all pass through Task 1 `resolveAllowedUrl` before fetch or state acceptance.
- Both `checkpoint.productUrls` and legacy/reviewer-named `checkpoint.products` are validated before state is constructed; caller checkpoint data remains unmodified.
- Cross-host and non-collection checkpoint pages reject before `fetchPage`; tests assert zero fetches.
- The fetch timeout remains armed until streamed body consumption completes or fails.
- `maxAttempts` is restricted to integers 1–3; `maxBytes` is a finite positive integer; retry waits are capped at 60 seconds so multiplication overflow cannot create `Infinity` sleeps.
- The body reader is explicitly cancelled on streamed byte-limit overflow; declared oversize bodies are cancelled before reading.
- The promise queue remains serialized and existing ordering, delay, retry, redirect, status, and size behaviors remain covered.

### Concerns

- HTML discovery remains intentionally static and minimal; it does not execute scripts or repair malformed markup.

## Second review-fix evidence (2026-07-13)

### Status

DONE

### RED evidence

- `node --test scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/fetcher.test.mjs` — 17 passed and 3 failed for the intended missing behaviors: completed checkpoint state bypassed current robots policy, unsafe delay/timeout values were accepted, and retryable response bodies were not cancelled.
- Query-sensitive regression: `node --test --test-name-pattern="checkpoint product query" scripts/catalog/crawler/discover.test.mjs` — 0 passed and 1 failed because product query canonicalization occurred before robots evaluation.

### GREEN evidence

- Focused Task 2 command: `node --test scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/fetcher.test.mjs` — 20 passed, 0 failed before the query-sensitive regression cycle.
- Exact final command: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/robots.test.mjs scripts/catalog/crawler/fetcher.test.mjs scripts/catalog/crawler/discover.test.mjs` — 36 passed, 0 failed.
- `git diff --check` — clean.

### Fix commit

`b73d6749096b1928ade82eafd2bff988cb83668c`

### Self-review

- `delayMs` is now an integer in `0..60000`; the configured base delay is used exactly between queued requests. Only exponential retry amplification is capped at 60 seconds.
- `timeoutMs` is now a positive integer in `1..60000`, preventing unbounded or disabled request/body timeouts.
- Retryable 429/503 response bodies are cancelled before the next attempt, avoiding connection/resource retention.
- All checkpoint visited pages and product URLs are rechecked under the current `robotsText` and `userAgent` before state acceptance, including fully completed checkpoints that perform no fetch.
- Checkpoint product queries are evaluated by robots before query removal during canonicalization.
- Existing serialization, redirect gating, bounded attempts/bytes, streaming timeout, byte-limit cancellation, deterministic ordering, and caller checkpoint immutability remain covered.

### Concerns

- HTML discovery remains intentionally static and minimal; it does not execute scripts or repair malformed markup.
