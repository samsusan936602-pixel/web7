# Authorization-neutral Product Images — Task 4 Report

## Outcome

Task 4 permits approved, manually reviewed images whose reuse authorization is truthfully recorded as `unverified` in the normalized local catalog and image-manifest pipeline. Existing authorized image records retain their original portal, allowlist, rights-evidence, and `visualReview` validation path without migration or expanded review fields.

## TDD evidence

### RED — catalog and image manifest

Command:

```powershell
node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs
```

Observed before production edits:

- Exit code: 1
- 36 tests, 31 passed, 5 failed.
- The normalized catalog rejected `rightsBasis: "unverified"` as unsupported.
- The image-manifest acceptance case failed because `assetPortalUrl`, `portalAllowlistPath`, and `rightsEvidencePath` were required unconditionally and `unverified` was unsupported.
- The semantic-review and watermark regression cases failed because those unverified-only checks did not yet exist.
- Decode, 1599-pixel longest-edge, hash, three-distinct-image, and source-product provenance negative cases already failed as required.

### RED — local dry-run import

Command:

```powershell
node --test scripts/catalog/crawler/import-local.test.mjs
```

Observed before production edits:

- Exit code: 1
- 96 tests, 95 passed, 1 failed.
- Only the new approved reviewed-unverified dry-run case failed, on `product[1].images[0].rightsBasis unsupported rightsBasis: unverified`.
- The test used temporary directories and asserted byte-for-byte production isolation.

### RED — timestamp type self-review regression

Command:

```powershell
node --test --test-name-pattern="reviewed unverified images retain" scripts/catalog/validate-images.test.mjs
```

Observed during self-review:

- Exit code: 1
- Numeric `reviewedAt: 0` incorrectly passed JavaScript `Date.parse` coercion, so the new timestamp regression failed with no validation error.
- Production validation was then tightened to require a string with a finite parsed timestamp.

### GREEN — complete Task 4 verification

Command:

```powershell
node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/crawler/review.test.mjs scripts/catalog/crawler/import-local.test.mjs
```

Observed after implementation and self-review correction:

- Exit code: 0
- 164 tests, 164 passed, 0 failed, 0 skipped.
- Reviewed unverified images pass normalized-catalog, image-manifest, approval, and dry-run local-import checks.
- Unsupported `public-web` rights still fail.
- Decode, MIME/extension agreement, exact dimensions, minimum 1600-pixel longest edge, SHA-256, duplicate/distinctness, source-product provenance, minimum image count, semantic match, watermark, reviewer, timestamp, reason, and visual-review failures remain fail-closed.
- Existing approval revision, source-policy, path-containment, journal recovery, transactional write, and dry-run isolation tests remain green.

## Files changed

- `scripts/catalog/validate-catalog.test.mjs`
- `scripts/catalog/validate-catalog.mjs`
- `scripts/catalog/validate-images.test.mjs`
- `scripts/catalog/validate-images.mjs`
- `scripts/catalog/crawler/import-local.test.mjs`
- `src/data/catalog.schema.ts`

## Implementation notes

- Added `unverified` to the normalized catalog validator and `CatalogImage` rights union.
- Split image-manifest required fields by rights basis.
- Authorized images continue to require asset portal, portal allowlist, and rights-evidence paths and continue through the approved-portal membership check.
- Unverified images omit authorization evidence but must have passed visual review, exact-product semantic match, `watermark: false`, non-empty reviewer and reason, and a valid string timestamp.
- All decoded-file, provenance, resolution, hashing, duplicate, distinctness, and count checks remain shared and unchanged.
- Import transaction logic was not modified.

## Self-review

- Reviewed the scoped diff for resolution, watermark, semantic, distinctness, approval, hash, path-containment, and transaction weakening; none found.
- `git diff --check` and `git diff --cached --check` completed without whitespace errors. Git emitted only the repository's line-ending conversion warnings.
- Exact staged paths were inspected before commit; no dirty/untracked user file was staged.
- No live crawl, Shopify call, real import, publication, deployment, guessed ID, or invented product fact was used. Import coverage was dry-run only in test-created temporary directories.

## Commit

`acf8c2b` — `feat: allow reviewed unverified images locally`

## Concerns

None identified within Task 4 scope. The requested report remains untracked by design because the exact commit staging list contained only the six implementation files.

## Review fix: canonical image review timestamps

Review identified that the local image validator accepted any string coercible by `Date.parse`, including date-only and offset timestamp forms. The validator now matches the crawler review boundary: parsing must be finite and `new Date(parsed).toISOString()` must exactly equal the recorded `reviewedAt` value.

### Fix RED

Command:

```powershell
node --test --test-name-pattern="reviewed unverified images retain" scripts/catalog/validate-images.test.mjs
```

Observed before the fix:

- Exit code: 1.
- The numeric timestamp rejection remained green.
- New date-only `2026-07-14` and offset `2026-07-14T08:00:00.000+08:00` cases both failed because the validator returned no `reviewedAt` error.

### Fix GREEN

Commands:

```powershell
node --test scripts/catalog/validate-images.test.mjs
node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/crawler/review.test.mjs scripts/catalog/crawler/import-local.test.mjs
```

Observed after the fix:

- Focused image validator: exit code 0; 24/24 tests passed.
- Task 4 compatibility suite: exit code 0; 166/166 tests passed, 0 failed, 0 skipped.
- Canonical timestamp, numeric coercion, date-only, and offset regressions all pass.
- Authorized legacy validation and all shared decode, MIME, dimensions, minimum resolution, hash, duplicate/distinctness, source-product provenance, minimum-count, approval, path-containment, transaction, and dry-run isolation coverage remains green.

### Fix commit

`8b0e5a47ba1e1c228f8f1a580176a72886b011f7` — `fix: require canonical image review timestamps`

No additional concerns were identified. The report remains untracked and was not included in the exact two-file fix commit.
