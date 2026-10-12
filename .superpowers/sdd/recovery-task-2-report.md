# Recovery Task 2 Report

## Status

DONE_WITH_CONCERNS

## Files changed

- `src/data/concept-catalog.schema.ts`
- `scripts/catalog/concepts/validate-semantic-review.mjs`
- `scripts/catalog/concepts/validate-semantic-review.test.mjs`
- `scripts/catalog/concepts/validate-concepts.mjs`
- `scripts/catalog/concepts/validate-concepts.test.mjs`
- `scripts/catalog/concepts/dataset.test.mjs` (authorized broader-regression fix)
- `data/catalog/concepts/semantic-review.json`
- `.superpowers/sdd/recovery-task-2-report.md` (handoff report only)

No files were staged or committed.

## RED evidence

1. Initial contract RED:
   - Command: `node --test scripts/catalog/concepts/validate-semantic-review.test.mjs scripts/catalog/concepts/validate-concepts.test.mjs`
   - First run: 7 tests, 5 passed, 2 failed. The semantic validator module was missing and catalog validation did not reject a rejected semantic review.
   - After adding only the callable validator skeleton so RED was behavioral rather than an import error: 10 tests, 6 passed, 4 failed.
   - Intended failures proved missing contract-field/conflict validation, missing visual-variant approval enforcement, incorrect rejection summary behavior, and missing catalog fail-closed approval gating.

2. CLI repository-validation regression RED:
   - Command: `node --test --test-name-pattern="CLI validates" scripts/catalog/concepts/validate-semantic-review.test.mjs`
   - Result: 1 test, 0 passed, 1 failed with `semanticReviews must be an array` because the CLI called the generator without its required semantic-review input.

3. Raw-product catalog CLI regression RED found during self-review:
   - Command: `node --test --test-name-pattern="CLI supplies semantic" scripts/catalog/concepts/validate-concepts.test.mjs`
   - Result: 1 test, 0 passed, 1 failed because stderr contained `semanticReviews must be an array` instead of reaching the intended fail-closed catalog/category validation.

## GREEN evidence

- Exact required focused command: `node --test scripts/catalog/concepts/validate-semantic-review.test.mjs scripts/catalog/concepts/validate-concepts.test.mjs`
  - Final result: 12 passed, 0 failed.
- Exact required CLI command: `node scripts/catalog/concepts/validate-semantic-review.mjs`
  - Final result: `PASS reviews=160 approved=0 rejected=160`.
- `git diff --check`
  - Exit code 0; only existing Windows line-ending warnings were emitted.
- Independent data-integrity script comparing the migrated review data with `HEAD`, the existing audit results, and the existing image manifest:
  - 160 records, 160 rejected, 0 approved, 160 unique handles, 0 linkage/data failures.
  - Every `rejectionReasons` array equals the prior record's `reasonCodes` array.
  - Every `observedSubject` equals the existing audit's `recordedAlt`.
  - Every `imageId` equals the existing audit's image ID.
  - Every source image URL equals the matching image manifest `sourceUrl`.
  - Every source product URL equals the existing concept product source convention, the first referenced manifest image's recorded `sourcePageUrl`.

## Implementation summary

- Added the exact `ProductImageMatchReview` TypeScript contract.
- Added fail-closed semantic-review validation for required fields, decision values, booleans, URLs, product/image linkage, duplicate review keys, source equality, approval exact-product evidence, visually distinct variant evidence, and rejection-reason conflicts.
- Kept `visualReview` unchanged as technical image-quality evidence.
- Integrated semantic evidence into catalog validation; referenced catalog images require an approved exact-product review when semantic review data is supplied.
- Updated both CLIs to load semantic-review data correctly.
- Migrated all 160 existing decisions to the new evidence shape without approving any record or repeating the audit.

## Self-review

- Approval invariants fail closed: exact product match is mandatory; exact variant match is mandatory when variants reference more than one distinct image; source URLs must equal existing product/image evidence; reviewer, timestamp, and observed subject must be present; approval rejection reasons must be empty.
- Rejected reviews remain valid evidence records only when rejection reasons are present.
- The catalog gate cannot accept a rejected record as approval evidence.
- The migration uses only existing handle/image joins and audit/manifest values; it introduces no product facts, human identity, or new audit verdict.
- All 160 original reason-code arrays retain their ordering and values.
- No Shopify, network, publication, deployment, archive migration, image re-audit, staging, or commit action was performed.
- Unrelated tracked and untracked worktree changes were preserved.

## Concerns

- Raw concept records store `imageIds` but no literal `sourceProductUrl`. The established concept-product generator defines `sourceProductUrl` as the first referenced manifest image's existing `sourcePageUrl`; the migration and CLI use that same recorded convention. No URL was guessed, but a future schema cleanup may want to persist the product-source field directly.
- Visual variant differentiation is detectable only when variants reference distinct image IDs. The current rejected dataset is unaffected; future approvals need distinct variant image assignments for this invariant to be machine-detectable.

## Broader regression fix (2026-07-13)

### Authorized additional file

- `scripts/catalog/concepts/dataset.test.mjs`

### RED evidence

- Controller command: `node --test scripts/catalog/concepts/*.test.mjs scripts/catalog/*.test.mjs`
  - Result before the fix: 69 tests, 67 passed, 2 failed.
  - `dataset.test.mjs` failed with `semanticReviews must be an array` because it retained the obsolete two-argument generator call and 20-per-category/160-generated-product assertion.
  - The dataset CLI test failed because 160 authoring semantic reviews were validated against the zero approved generated products, producing 160 missing-product errors plus eight obsolete minimum-20 errors.
- Focused test-first command after updating the expectations but before implementation: `node --test scripts/catalog/concepts/dataset.test.mjs scripts/catalog/concepts/validate-concepts.test.mjs`
  - Result: 9 tests, 7 passed, 2 failed.
  - Both intended CLI tests failed because the command exited 1 instead of truthfully accepting zero sellable products.

### GREEN evidence

- Focused command: `node --test scripts/catalog/concepts/dataset.test.mjs scripts/catalog/concepts/validate-semantic-review.test.mjs scripts/catalog/concepts/validate-concepts.test.mjs`
  - Result: 14 passed, 0 failed.
- Full controller command: `node --test scripts/catalog/concepts/*.test.mjs scripts/catalog/*.test.mjs`
  - Result: 69 passed, 0 failed.
- Raw authoring CLI: `node scripts/catalog/concepts/validate-concepts.mjs data/catalog/concepts/products.json`
  - Result: `PASS products=0 categories={"Fountain Pens":0,"Inks":0,"Ballpoint & Rollerball Pens":0,"Paper":0,"Desk Accessories":0,"Leather Accessories":0,"Refills & Converters":0,"Gift Sets":0}`.
- Semantic evidence CLI: `node scripts/catalog/concepts/validate-semantic-review.mjs`
  - Result: `PASS reviews=160 approved=0 rejected=160`.
- `git diff --check`
  - Exit code 0; only existing Windows line-ending warnings were emitted.

### Fix summary and self-review

- Replaced the stale sellable-160 dataset assertion with archive-preservation checks for all 160 raw products, 160 manifest records, 160 rejected semantic reviews, unique handles/image IDs/hashes, and product-to-manifest image ownership.
- The dataset now asserts that the 160 rejected authoring records generate exactly zero sellable concepts and zero products in every category.
- Exported and reused `buildSemanticProductEvidence` so both semantic and catalog CLIs derive authoring product evidence from the same existing raw-record/image-manifest linkage.
- Raw catalog CLI validation now checks all authoring semantic evidence against all raw product/image records before generation.
- Generated catalog validation receives only semantic reviews relevant to generated products, preventing rejected archive records from appearing as missing generated products.
- Generated catalog validation uses `minimumPerCategory: 0`; zero remains a valid category count.
- The catalog's per-image gate remains fail closed: any future generated product without an approved exact-product review still produces `requires an approved exact-product semantic review`.
- No other files were changed for this regression fix; no staging or commit was performed.
