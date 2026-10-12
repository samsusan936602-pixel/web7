# Recovery Task 4 report — source-backed crawler evidence

## Status

Implemented and verified in `D:\codex-project\web7\.worktrees\slow-paper-crawler` only. No files were staged or committed. No live requests, crawls, media downloads, candidate imports, catalog/media mutations, Shopify actions, or UI changes were performed.

## RED evidence

Command:

```powershell
node --test scripts/catalog/crawler/extract-generic.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/review.test.mjs
```

Observed before production changes:

- `fails product facts and images closed when embedded canonical URL names another page` failed because the extractor returned title `Different Product` instead of `null`.
- `rejects product-page and exact-image evidence mismatches before network contact` failed with `Missing expected rejection`.
- `fails incomplete, mismatched, unsupported, rights-free, and archive reviewable evidence closed` failed with `Missing expected exception` on the first (`image-only`) mutation.
- `does not create product evidence from an image result alone` passed immediately. Existing extraction already ignored standalone `ImageObject` results, so no production change was made for that part.
- Existing option-matrix regressions already rejected undeclared option values and malformed/partial matrices. The new review regression adds the missing artifact-level exact option-evidence binding.

## GREEN evidence

Focused downstream regression:

```powershell
node --test --test-name-pattern="missing reuse rights" scripts/catalog/crawler/import-local.test.mjs
```

Result: 1/1 passed. A candidate explicitly blocked for missing reuse rights cannot be approved/imported, and the production snapshot remains byte-for-byte unchanged.

Required suite:

```powershell
npm run test:catalog-crawler
```

Initial result before independent-review fixes: 216/216 passed, 0 failed, 0 skipped.

## Independent-review fix waves

### Wave 1 — complete canonical extraction

RED command:

```powershell
node --test --test-name-pattern="JSON-LD Product|JSON-LD Offer" scripts/catalog/crawler/extract-generic.test.mjs
```

Result: 0/2 passed. A second JSON-LD Product retained images from another canonical page, and a mismatched Offer URL retained the requested product title.

Additional RED: `fails all facts closed when a Product or Offer declares a non-canonical URL` failed because `javascript:`/`file:` canonical declarations were ignored while product facts remained usable.

GREEN: `node --test scripts/catalog/crawler/extract-generic.test.mjs` passed 34/34. Every relevant JSON-LD Product URL, Offer URL, and embedded product URL is now retained as canonical identity evidence or fails all facts/images closed.

### Wave 2 — registry-bound policy snapshot

RED commands/results:

- Review policy tests: 0/2 passed; mismatched adapters, archive-as-retail policy, and changed approval policy were accepted.
- Registry snapshot test failed because `createSourcePolicySnapshot` was undefined.
- Valid import integration failed with `reviewed source policy snapshot is required`, proving the explicit policy had not yet been wired downstream.

GREEN design: a deterministic schema-v1 policy snapshot contains only reviewed `{id, adapter, sourceType, host}` entries. Manifest schema v2 hashes that snapshot. `buildReviewManifest`, `validateApproval`, default manifest generation, and import validation all receive the explicit snapshot; import reloads it from the local reviewed registry and rejects a manifest created under any different snapshot. Review performs no I/O.

Focused GREEN:

- Policy review tests: 2/2.
- Registry tests: 8/8 after adding source ID and snapshot creation.
- Import valid/different-policy tests: 2/2.

### Wave 3 — non-vacuous evidence and exact sets

RED command:

```powershell
node --test --test-name-pattern="nonempty exact|already be canonical|independent canonical rights|inherited candidate" scripts/catalog/crawler/review.test.mjs
```

Result: 0/4 passed. Empty variants/specifications, changed unproven variant fields, noncanonical persisted URLs, missing rights references, inherited properties, and duplicate/extra image evidence were not rejected.

GREEN:

- Reviewable products require nonempty variants with stable supplier variant IDs, exact complete variant evidence, exact option evidence, and nonempty exact specification evidence.
- Persisted product, image, and evidence URLs must already equal canonical `URL.href`; normalization is not silently accepted.
- Each image requires an independently reviewable canonical rights reference URL bound to the exact source image URL and rights basis.
- Candidate, product, evidence, variant, option, image, policy, and registry metadata use plain own data-property records. Accessor policy test proves getters are rejected without invocation.
- Candidate image, image-evidence, and rights-evidence URL sets must be duplicate-free and exactly equal; extras fail closed.

Focused GREEN: review and registry suites passed 27/27; policy-accessor and inherited-media tests each passed 1/1.

### Wave 4 — actual production candidate/media wiring

RED command:

```powershell
node --test --test-name-pattern="offline crawl runs|real candidate builder" scripts/catalog/crawler/cli.test.mjs
```

Result: 0/2 passed. The orchestrator omitted the product/image binding, causing the offline crawl record to fail, and the real candidate builder function was absent.

GREEN:

- The real crawler builder now retains registry-backed adapter/type, retrieval timestamp, canonical supplier product identity/page, source-backed title, normalized complete variants/options, specifications, media, rights, and their extraction provenance.
- Missing specification, media, or rights evidence remains absent and forces `needs-input` with explicit reasons; no rights/specifications are synthesized.
- Every media request receives the exact `{productUrl, imageEvidence: {productUrl, sourceUrl}}` contract before transport.
- Default manifest and import wiring load and pass the local deterministic source-policy snapshot.

Focused GREEN: production builder/orchestrator 2/2; default import wiring 2/2; downstream deterministic identity regression 1/1.

### Final verification after review fixes

```powershell
npm run test:catalog-crawler
```

Final result: 231/231 passed, 0 failed, 0 skipped.

Additional check:

```powershell
git diff --check
```

Result: no whitespace errors. Git emitted only existing Windows line-ending warnings.

## Behavior implemented

- Standalone image results remain non-products.
- Embedded product facts and images fail closed when their canonical product URL names a different page.
- Candidate media requests require evidence matching both the canonical product page and exact source image URL before any network contact.
- Every reviewable/importable candidate now requires canonical supplier product ID/page, title evidence, exact image evidence, exact option and specification evidence, explicit per-image rights basis/evidence, exact ISO retrieval timestamp, retail source classification, and source adapter.
- Archive/non-retail candidates cannot be marked reviewable as retail products.
- Import rechecks the source-backed candidate contract after approval validation.
- The existing Ferris Wheel Press registry entry is explicitly labeled `retail` and bound to the `ferris-wheel-press` adapter. No source was added and robots, delay, concurrency, checkpoint, and source path policy were unchanged.
- Review evidence order is preserved because it is part of the immutable candidate revision; this avoids separating normalized display evidence from the hashed artifact it must match.

## Files changed

- `data/catalog/crawler-sources.json`
- `scripts/catalog/crawler/extract-generic.mjs`
- `scripts/catalog/crawler/extract-generic.test.mjs`
- `scripts/catalog/crawler/media.mjs`
- `scripts/catalog/crawler/media.test.mjs`
- `scripts/catalog/crawler/review.mjs`
- `scripts/catalog/crawler/review.test.mjs`
- `scripts/catalog/crawler/import-local.mjs`
- `scripts/catalog/crawler/import-local.test.mjs`
- `scripts/catalog/crawler/cli.mjs`
- `scripts/catalog/crawler/source-registry.test.mjs`
- `scripts/catalog/crawler/source-registry.mjs`
- `scripts/catalog/crawler/cli.test.mjs`
- `scripts/catalog/crawler/fixtures/approved-candidate.json`

## Security and data concerns

- Evidence validation proves internal consistency and fail-closed presence; it does not independently grant or discover reuse rights. Rights must still be supplied from reviewed source evidence and must never be inferred.
- Source type and adapter are retained in the immutable candidate and backed by the conservative registry entry. Adding or reclassifying a source still requires separate terms/use review.
- Rights reference validation establishes exact, canonical, reviewable linkage; it does not itself prove permission. Human review of the referenced public evidence/authorization remains mandatory before approval.
- URLs are required to be canonical absolute HTTP(S) URLs without credentials or fragments. Exact URL equality is intentional; non-canonical aliases require review rather than silent normalization across identities.
- No absent SKU, price, currency, inventory, specification, option, identity, or authorization was inferred.
- Unrelated pre-existing dirty and untracked files were preserved.

## Second security re-review recovery

### Wave 5 — immutable-input validation before recovery mutation

RED: a recoverable applying journal was installed before four invalid import attempts (`missing`, `malformed`, `stale-policy`, and `rights-invalid`). Three cases recovered the production catalog and removed journal artifacts before rejecting the immutable input.

GREEN: approval parsing, policy validation, immutable candidate revision verification, and exact media verification now complete before journal recovery or orphan-temp cleanup. Recovery still runs before any valid operation reads the production catalog.

Focused result: 8/8 passed across invalid-input non-mutation, interrupted replacement recovery, committed cleanup, and partial-pair restoration.

### Wave 6 — recursive accessor-safe plain-data preflight

RED: a top-level candidate `source` getter and top-level registry `sources` getter were invoked before rejection.

GREEN: a shared recursive preflight now validates review records, candidates, reviewed policies, and registries before property reads, hashing, cloning, or hook-sensitive processing. It accepts only finite JSON primitives, plain records, and dense arrays containing enumerable own data properties. It rejects symbols, accessors, functions (including `toJSON`), exotic prototypes, cycles, sparse arrays, and traversal beyond 32 levels or 4096 nodes.

Adversarial tests cover top-level candidate and registry getters, nested specification and provenance getters, and a nested `toJSON` function. Every invocation counter remains zero. Focused result: 4/4 passed.

### Wave 7 — exact canonical Product/Offer href binding

RED: Product and Offer URLs with different queries, embedded credentials, or fragments were accepted when origin and pathname matched.

GREEN: extracted Product and Offer canonical URLs reject credentials and fragments, and every declared URL must equal the requested page's complete normalized `href`, including query. The sanitized Ferris fixture now uses one internally consistent Product/Offer canonical URL; distinct-query behavior is covered by explicit fail-closed tests.

Focused result: 5/5 passed.

### Final verification after second re-review

```powershell
npm run test:catalog-crawler
```

Final result: 240/240 passed, 0 failed, 0 skipped (exit 0).

Additional file introduced:

- `scripts/catalog/crawler/plain-data.mjs`

Additional fixture updated:

- `scripts/catalog/crawler/fixtures/fwp-current-public-html.html`
