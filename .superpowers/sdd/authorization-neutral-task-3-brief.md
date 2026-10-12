Plan: docs/superpowers/plans/2026-07-14-authorization-neutral-product-images.md
Base commit: c6597a2911b5600a44c67c4aa54e406e8932ed0f

### Task 3: Validate reviewed unverified images in manifests

**Files:**
- Modify: `scripts/catalog/crawler/review.test.mjs`
- Modify: `scripts/catalog/crawler/review.mjs`

- [ ] **Step 1: Add failing authorization-neutral manifest cases**

Create a clone of the valid review fixture, set each image to the reviewed-unverified shape from Task 2, and remove its `rights` evidence. Assert that `buildReviewManifest` accepts it as `reviewable`. Add table cases proving it rejects each missing or false field:

```js
const reviewedUnverifiedRecord = () => {
  const value = records()[0];
  Object.assign(value.candidate.product.images[0], {
    rightsBasis: 'unverified',
    visualReview: 'passed',
    semanticMatch: 'exact-product',
    watermark: false,
    reviewer: 'codex-image-review-2026-07-14',
    reviewedAt: '2026-07-14T00:00:00.000Z',
    reviewReason: 'Exact product image, high resolution, and no visible watermark.'
  });
  value.candidate.evidence = value.candidate.evidence.filter(({ field }) => field !== 'rights');
  value.evidence = value.candidate.evidence;
  value.revision = revision(value.candidate);
  return value;
};

for (const [label, mutate, pattern] of [
  ['missing semantic match', (image) => delete image.semanticMatch, /semantic/i],
  ['watermark not reviewed', (image) => delete image.watermark, /watermark/i],
  ['failed visual review', (image) => { image.visualReview = 'failed'; }, /visual review/i],
  ['missing reviewer', (image) => delete image.reviewer, /reviewer/i],
  ['missing reason', (image) => delete image.reviewReason, /reason/i],
  ['fake verified rights', (image) => { image.rightsBasis = 'supplier-authorized'; }, /rights|reference/i]
]) {
  const value = reviewedUnverifiedRecord();
  mutate(value.candidate.product.images[0]);
  value.revision = revision(value.candidate);
  assert.throws(() => buildReviewManifest([value], POLICY), pattern, label);
}
```

Retain the approval tests proving `needs-input`, `blocked`, stale, unknown, and cross-source revisions cannot be approved.

- [ ] **Step 2: Run focused review tests and confirm RED**

Run: `node --test scripts/catalog/crawler/review.test.mjs`

Expected: FAIL because the current validator requires one rights-evidence record per image and does not validate visual-review evidence.

- [ ] **Step 3: Implement conditional rights evidence and mandatory image review**

For every reviewable image, require canonical exact-product image evidence first. Then validate:

```js
const authorizedRights = new Set([
  'supplier-authorized',
  'manufacturer-authorized',
  'licensed-library',
  'merchant-owned'
]);
if (image.rightsBasis === 'unverified') {
  if (rightsEvidence.some((item) => item.url === sourceUrl)) {
    throw new Error('unverified image must not carry contradictory authorization evidence');
  }
} else if (!authorizedRights.has(image.rightsBasis) ||
  !exactEvidence(evidence, 'rights', (item) =>
    item.url === sourceUrl && item.basis === image.rightsBasis &&
    typeof item.referenceUrl === 'string' &&
    item.referenceUrl !== sourceUrl && item.referenceUrl !== productUrl)) {
  throw new Error('verified image reuse rights basis lacks explicit evidence');
}
if (image.visualReview !== 'passed' || image.semanticMatch !== 'exact-product' || image.watermark !== false) {
  throw new Error('image requires passed exact-product visual and watermark review');
}
if (typeof image.reviewer !== 'string' || !image.reviewer.trim() ||
    !Number.isFinite(Date.parse(image.reviewedAt)) ||
    typeof image.reviewReason !== 'string' || !image.reviewReason.trim()) {
  throw new Error('image review requires reviewer, exact date, and reason');
}
```

Compare rights-evidence URLs only against images claiming an authorized basis; do not require rights evidence for `unverified` images.

- [ ] **Step 4: Run review and candidate tests and confirm GREEN**

Run: `node --test scripts/catalog/crawler/review.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected: all tests PASS, including unchanged stale-approval and source-policy checks.

- [ ] **Step 5: Independently review and commit Task 3**

Check especially that `unverified` cannot bypass image provenance or visual review and that a non-unverified rights claim still requires a distinct rights reference.

```powershell
git diff --check -- scripts/catalog/crawler/review.mjs scripts/catalog/crawler/review.test.mjs
git add -- scripts/catalog/crawler/review.mjs scripts/catalog/crawler/review.test.mjs
git commit -m "feat: validate reviewed unverified product images"
```
