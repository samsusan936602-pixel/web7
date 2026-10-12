Plan: docs/superpowers/plans/2026-07-14-authorization-neutral-product-images.md
Base commit: be5fd3fa2b0a08a9572cccb1b146642b31c307d7

### Task 4: Permit approved unverified images in the local storefront pipeline

**Files:**
- Modify: `scripts/catalog/validate-catalog.test.mjs`
- Modify: `scripts/catalog/validate-catalog.mjs`
- Modify: `scripts/catalog/validate-images.test.mjs`
- Modify: `scripts/catalog/validate-images.mjs`
- Modify: `scripts/catalog/crawler/import-local.test.mjs`
- Modify: `src/data/catalog.schema.ts`

- [ ] **Step 1: Add failing normalized-catalog tests**

Add a catalog test asserting `rightsBasis: "unverified"` passes while `rightsBasis: "public-web"` still fails. Add image-manifest tests with three distinct decoded images using:

```js
{
  rightsBasis: 'unverified',
  rightsScope: 'reuse authorization has not been verified',
  visualReview: 'passed exact-product review; no visible watermark',
  semanticMatch: 'exact-product',
  watermark: false,
  reviewer: 'codex-image-review-2026-07-14',
  reviewedAt: '2026-07-14T00:00:00.000Z',
  reviewReason: 'Exact source product view, high resolution, and no visible watermark.'
}
```

Omit `assetPortalUrl`, `portalAllowlistPath`, and `rightsEvidencePath` for that case. Assert decode, 1600-pixel longest-edge, hash, three-distinct-image, source-product URL, semantic-review, and watermark failures still fail.

- [ ] **Step 2: Run catalog/image tests and confirm RED**

Run: `node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs`

Expected: FAIL because both validators currently whitelist only authorized bases and require portal/rights fields unconditionally.

- [ ] **Step 3: Make rights-specific fields conditional without relaxing image checks**

Add `unverified` to `RIGHTS` in `validate-catalog.mjs` and to `CatalogImage['rightsBasis']` in `src/data/catalog.schema.ts`.

In `validate-images.mjs`, keep the existing required fields and validation path unchanged for the already-audited authorized images. Require the expanded review fields only when `rightsBasis === "unverified"`:

```js
const unverifiedReviewFields = [
  'localPath', 'width', 'height', 'mimeType', 'sha256', 'sourceUrl',
  'sourceProductUrl', 'rightsBasis', 'rightsScope', 'retrievedAt', 'alt',
  'visualReview', 'semanticMatch', 'watermark', 'reviewer', 'reviewedAt', 'reviewReason'
];
```

Require `assetPortalUrl`, `portalAllowlistPath`, and `rightsEvidencePath` only when `rightsBasis !== "unverified"`. For an unverified image require `semanticMatch === "exact-product"`, `watermark === false`, a passed visual review, a valid review timestamp, and non-empty reviewer/reason. Existing authorized images continue through their current `visualReview`, portal, and rights-evidence checks without data migration or re-review. Preserve all existing decode, MIME, dimensions, 1600-pixel, hash, duplicate, and three-distinct-image checks unchanged for both paths.

- [ ] **Step 4: Add a failing local-import acceptance test**

Clone the approved-candidate import test, set all image rights values to `unverified`, remove rights evidence and rights reference URLs, retain review evidence, and assert `importApprovedCandidates({ dryRun: true })` reports one added product without writing production bytes. Retain the existing test that a `blocked` or `needs-input` candidate cannot be approved.

- [ ] **Step 5: Run the import test and confirm RED, then make only fixture-shape corrections**

Run: `node --test scripts/catalog/crawler/import-local.test.mjs`

Expected before the Task 3/4 implementation is complete: FAIL on rights validation. After the validators accept the truthful reviewed shape, no import-local transaction logic should need weakening.

If the new test exposes copied fields that still falsely claim authorization, remove those copied fields in the test fixture and candidate normalization. Do not bypass `validateApproval`, revision hashes, source policy, media hashes, dry-run isolation, or transactional writes.

- [ ] **Step 6: Run Task 4 tests and confirm GREEN**

Run: `node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/crawler/review.test.mjs scripts/catalog/crawler/import-local.test.mjs`

Expected: all tests PASS. Unverified reviewed images pass local dry-run import; unsupported rights strings and all incomplete image evidence fail.

- [ ] **Step 7: Independently review and commit Task 4**

Review the diff for any reduced resolution, watermark, semantic, distinctness, approval, hash, path-containment, or transaction requirements.

```powershell
git diff --check -- scripts/catalog/validate-catalog.mjs scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/crawler/import-local.test.mjs src/data/catalog.schema.ts
git add -- scripts/catalog/validate-catalog.mjs scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/crawler/import-local.test.mjs src/data/catalog.schema.ts
git commit -m "feat: allow reviewed unverified images locally"
```
