# Multi-source expansion Task 4 report

## Outcome

Implemented Atlas Stationers target-bounded discovery without running a live crawl or changing catalog/storefront outputs. The Task 4 CLI allowlist is exactly Ferris Wheel Press plus Atlas Stationers, Atlas dispatches through `shopify-retailer`, and candidate budgets derive only from immutable revisions returned by `readCurrentCandidate`.

## RED evidence

Command:

`node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs`

Result: 43 tests, 37 passed, 6 failed as expected. Failures showed Atlas was rejected as an unknown source, `verifiedCandidateCount` was absent, the exact Atlas/Ferris discovery records were absent, and malformed discovery policies were accepted.

## GREEN evidence

- `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/discover.test.mjs`: 64 passed, 0 failed.
- `npm run test:catalog-crawler`: 318 passed, 0 failed (fresh final run after scope cleanup).
- `git diff --check`: passed; only existing CRLF conversion warnings were emitted.

## Resumed-checkpoint accounting fix

- Review finding: resumed `checkpoint.productUrls` seeded discovery's product set and incorrectly consumed the verified-candidate remaining budget.
- RED: `node --test --test-name-pattern="resumed discovered-only" scripts/catalog/crawler/cli.test.mjs` failed 0/1 because page 2 was not requested for 150 verified candidates, 49 resumed-only URLs, and one new page-1 URL.
- GREEN: the same regression passed 1/1 after the CLI added the canonical deduplicated resumed-product baseline to the verified-only remaining threshold.
- Focused final: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/discover.test.mjs` passed 65/65.
- Full final: `npm run test:catalog-crawler` passed 319/319.
- The regression proves traversal completes page 2, deduplicates resumed/page overlaps, retains 49 resumed plus 50 newly discovered URLs, and stores validated page 3 as `nextPage`.

## Files

- `data/catalog/crawler-sources.json`
- `scripts/catalog/crawler/source-registry.mjs`
- `scripts/catalog/crawler/source-registry.test.mjs`
- `scripts/catalog/crawler/cli.mjs`
- `scripts/catalog/crawler/cli.test.mjs`

## Commit

`01e45ac1f73f1af07a31083e30cfa7b1a606d30b` — `feat: onboard Atlas catalog discovery`.

Focused accounting-fix commit: `0295addc66ace3b6826471e509a9e7e896e8f0fd` — `fix: preserve resumed Atlas discovery budget`.

## Review and concerns

- Reviewed exact Atlas hosts/media paths, Ferris discovery fields, source-type/delay/query/max-page bounds, robots checks, serial request budgeting, source-scoped checkpoints, validated `nextPage`, and verified-only candidate accounting.
- `discover.mjs` remains unchanged; Atlas page mode is mapped at the Task 4 CLI boundary onto the existing bounded sequential Shopify pagination engine.
- Existing unrelated tracked and untracked files were preserved and remain unstaged.
- No live crawl, Shopify operation, import, publish, deploy, GID generation, catalog write, or storefront write was performed.
- No open Critical or Important concern found in the scoped review.
- The resumed-checkpoint Important finding is fixed within Task 4's CLI files; `discover.mjs` remains unchanged.
