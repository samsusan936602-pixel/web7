# Multi-source crawl expansion — Task 5 report

## Outcome

- Added the exact reviewed Truphae source record with target-bounded page discovery, concurrency `1`, a 1000 ms delay, and only the reviewed Shopify media paths.
- Expanded the CLI source allowlist exactly to Ferris Wheel Press, Atlas Stationers, and Truphae.
- Reused the existing `shopify-retailer` adapter, bounded discovery, candidate store, and source-scoped checkpoint implementation unchanged.
- No live crawl, catalog/storefront write, import, publish, deployment, or Shopify identity action was performed.

## TDD evidence

### RED

Command:

`node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs`

Result: exit `1`; 45 tests, 42 passed, 3 failed for the intended missing behavior:

- exact source registry record absent;
- reviewed source-policy snapshot absent;
- Truphae rejected by the CLI as `usage error: unknown source`.

### GREEN

Focused command:

`node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

Result: exit `0`; 59 tests passed, 0 failed.

After tightening the Atlas checkpoint snapshot timing, targeted verification:

`node --test --test-name-pattern="offline Atlas and Truphae|loads the configured|creates a minimal deterministic" scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs`

Result: exit `0`; 3 tests passed, 0 failed.

Full command:

`npm run test:catalog-crawler`

Result: exit `0`; 320 tests passed, 0 failed.

`git diff --check` also exited `0`.

## Isolation and evidence review

- Offline Atlas and Truphae runs use distinct temporary roots.
- The same positive Shopify product ID `910001` produces separately verified `atlas-stationers/910001` and `truphae/910001` candidates with different source product URLs.
- A Truphae per-product failure is recorded only in the Truphae checkpoint; Atlas checkpoint bytes are captured before the Truphae run and remain byte-for-byte unchanged afterward.
- Request assertions cover only each reviewed collection path and its expected product paths; an explicit trap proves review/rating/shipping copy does not trigger media acquisition.
- Review/rating/shipping prose outside the bound product JSON is absent from both stored candidate artifacts, so it cannot become product evidence.
- Candidate creation remains source-scoped; no facts move between Atlas and Truphae.

## Files

- `data/catalog/crawler-sources.json`
- `scripts/catalog/crawler/source-registry.test.mjs`
- `scripts/catalog/crawler/cli.test.mjs`
- `scripts/catalog/crawler/cli.mjs`

The plan's Task 5 file list and staging snippet omitted `scripts/catalog/crawler/cli.mjs`, while Step 3 explicitly required changing its exact source set. The task owner authorized this minimal fourth-file change; no other `cli.mjs` behavior changed.

## Commit

- Message: `feat: onboard Truphae catalog discovery`
- Hash: `4a388d80a13b0c326dc0ee4bcf083244a988d8a0`

## Important review fix

The first review found that the original isolation test supplied manual crawl dependencies and therefore did not prove Truphae through `createDefaultDependencies`.

Review-fix RED:

`node --test --test-name-pattern="default Truphae wiring" scripts/catalog/crawler/cli.test.mjs`

Result: exit `1`; 1 test failed at the intended containment guard because default crawl called `defaultManifest()` without the injected root. The guard failed before the offline crawl could write outside its temporary root.

Minimal fix: default crawl now calls the existing manifest implementation as `defaultManifest(root)`. The new integration test then exercises the real registry lookup, target-bounded discovery, Shopify-retailer adapter dispatch, candidate store, `checkpointPathFor`, source-scoped checkpoint persistence, and manifest generation through `createDefaultDependencies` with a fully trapped offline `fetchImpl`.

Review-fix GREEN:

- Targeted: 1/1 passed.
- Focused registry/CLI/adapter suite: 60/60 passed.
- Full `npm run test:catalog-crawler`: 321/321 passed.
- `git diff --check`: passed.

The integration proves exactly three requests (Truphae robots, collection, and product), saves the validated page-2 continuation without fetching it, creates Truphae product ID `930001` beside the same Atlas ID, preserves the Atlas revision and checkpoint bytes, excludes review/rating/shipping copy, and writes the review manifest only under the temporary root.

Review-fix commit:

- Message: `fix: keep crawler manifests root-scoped`
- Hash: `357c55ba07f108a036a9bbe53483e706ce0ca4d8`

## Concerns

- No open Critical or Important findings after the integration fix.
- The report remains intentionally untracked and unstaged.
