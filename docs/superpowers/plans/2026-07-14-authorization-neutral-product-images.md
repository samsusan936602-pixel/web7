# Authorization-neutral Product Images Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Allow source-backed product images with unverified reuse authorization to be crawled, manually quality-reviewed, and used in the local storefront without weakening product, provenance, image-quality, or Shopify isolation gates.

**Architecture:** Keep source extraction, image review, and rights status as independent decisions. The Ferris adapter preserves licensed/collaboration signals as informational metadata, the crawler downloads media whenever extraction is sufficiently trustworthy, and candidate review accepts `rightsBasis: "unverified"` only when exact image provenance plus an explicit high-resolution/no-watermark/exact-product review are present. Local catalog generation accepts that truthful rights value; approval artifacts and all existing Shopify prohibitions remain mandatory.

**Tech Stack:** Node.js ESM, `node:test`, Sharp, TypeScript, Next.js 16, Playwright.

---

## File map

- `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`: classify mapped products and preserve non-blocking licensed/collaboration observations.
- `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`: adapter RED/GREEN coverage.
- `scripts/catalog/crawler/cli.mjs`: decide media collection eligibility and build authorization-neutral candidate evidence.
- `scripts/catalog/crawler/cli.test.mjs`: orchestration and candidate-artifact RED/GREEN coverage.
- `scripts/catalog/crawler/review.mjs`: validate exact image provenance, visual-review evidence, and truthful rights states.
- `scripts/catalog/crawler/review.test.mjs`: review-manifest and approval regressions.
- `scripts/catalog/crawler/fixtures/approved-candidate.json`: canonical reviewed candidate with verified rights; retained as a backward-compatibility fixture.
- `scripts/catalog/crawler/import-local.test.mjs`: prove an approved unverified-rights candidate can enter local production while non-reviewable candidates stay excluded.
- `scripts/catalog/validate-catalog.mjs`: allow the explicit normalized catalog value `unverified`.
- `scripts/catalog/validate-catalog.test.mjs`: catalog schema RED/GREEN coverage.
- `scripts/catalog/validate-images.mjs`: keep decode, dimension, hash, distinctness, watermark, semantic-review, and provenance gates while making rights evidence conditional.
- `scripts/catalog/validate-images.test.mjs`: image-manifest RED/GREEN coverage.
- `src/data/catalog.schema.ts`: expose `unverified` truthfully in the storefront catalog type.
- `docs/catalog/product-crawler.md`: document the authorization-neutral crawler and unchanged approval/import boundary.
- `docs/qa/2026-07-14-authorization-neutral-product-images.md`: reproducible QA record created after implementation.

### Task 1: Make licensed and collaboration signals non-blocking

**Files:**
- Modify: `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`
- Modify: `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`

- [ ] **Step 1: Replace blocking expectations with informational-signal expectations**

Change the licensed fixture and named-signal tests to require a mapped category and `reviewable` extraction while retaining the observations:

```js
test('keeps licensed IP crawlable and records non-blocking observations', async () => {
  const result = parseFerrisWheelPressProduct({
    html: await fixture('fwp-licensed-product.html'),
    pageUrl: 'https://ferriswheelpress.com/products/warner-bros-harry-potter-set',
    retrievedAt: '2026-07-13T00:00:00.000Z'
  });
  assert.equal(result.status, 'reviewable');
  assert.equal(result.category, 'Gift Sets');
  assert.equal(result.decision.reason, null);
  assert.equal(result.decision.observations.some(({ field }) => field === 'title'), true);
  assert.equal(result.decision.observations.some(({ signal }) => signal === 'collaboration'), true);
});
```

Keep the conflicting-evidence test fail-closed by expecting `needs-input` even when its title also contains an IP signal.

- [ ] **Step 2: Run the focused adapter test and confirm RED**

Run: `node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`

Expected: FAIL because licensed/collaboration evidence still produces `blocked` and `exclusions`.

- [ ] **Step 3: Replace exclusion classification with non-blocking observations**

Rename `exclusionsFor` to `observationsFor`, keep the existing evidence scan, and replace `classifyFerrisProduct` with:

```js
export function classifyFerrisProduct(evidence = {}) {
  const sourceType = typeof evidence.productType === 'string' ? evidence.productType : null;
  const observations = observationsFor(evidence);
  const category = TYPE_MAP.get(sourceType) ?? null;
  if (!category) {
    return { status: 'needs-input', category: null, sourceType, reason: 'unmapped-source-type', observations };
  }
  return { status: 'reviewable', category, sourceType, reason: null, observations };
}
```

Always apply unresolved generic-evidence fail-closed handling, rather than bypassing it for formerly blocked items.

- [ ] **Step 4: Run focused tests and confirm GREEN**

Run: `node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`

Expected: all adapter tests PASS; mapped licensed products are reviewable, unmapped or contradictory products remain `needs-input`.

- [ ] **Step 5: Independently review and commit Task 1**

Review only the two Task 1 files for accidental category widening or loss of generic-evidence failure handling.

```powershell
git diff --check -- scripts/catalog/crawler/adapters/ferris-wheel-press.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
git add -- scripts/catalog/crawler/adapters/ferris-wheel-press.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
git commit -m "feat: keep licensed products crawlable"
```

### Task 2: Collect unverified media without treating rights as a crawl gate

**Files:**
- Modify: `scripts/catalog/crawler/cli.test.mjs`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`

- [ ] **Step 1: Write failing orchestration and artifact tests**

Update the offline crawl fixture so both own-brand and licensed mapped products set `mediaEligible: true`; require `downloadMedia` to receive both exact product/image bindings. Add a candidate-artifact case with reviewed media shaped as:

```js
const reviewedUnverifiedImage = {
  candidatePath: 'media/unverified.jpg',
  sourceUrl: 'https://cdn.shopify.com/s/files/1/0001/unverified.jpg',
  mimeType: 'image/jpeg',
  width: 2400,
  height: 1800,
  sha256: 'a'.repeat(64),
  rightsBasis: 'unverified',
  visualReview: 'passed',
  semanticMatch: 'exact-product',
  watermark: false,
  reviewer: 'codex-image-review-2026-07-14',
  reviewedAt: '2026-07-14T00:00:00.000Z',
  reviewReason: 'Exact product hero image; sharp 2400 x 1800 original with no visible watermark.'
};
```

Require `buildCandidateArtifact` to emit exact `image` evidence, no fabricated `rights` evidence, no missing-rights reason, and `rightsBasis: "unverified"`. Add a pending-review media case and require `needs-input` with `missing-source-image-review-evidence`.

- [ ] **Step 2: Run focused CLI tests and confirm RED**

Run: `node --test scripts/catalog/crawler/cli.test.mjs`

Expected: FAIL because orchestration downloads only `status === "reviewable"` records and candidate building treats absent rights evidence as missing.

- [ ] **Step 3: Separate media eligibility from final candidate status**

In `orchestrateCrawl`, replace the status check with:

```js
if (parsed.mediaEligible === true) {
  for (const image of parsed.images ?? []) {
    const sourceUrl = typeof image === 'string' ? image : image?.url;
    media.push(await deps.downloadMedia(image, parsed.id, {
      productUrl: url,
      imageEvidence: { productUrl: url, sourceUrl }
    }));
  }
}
```

Set `mediaEligible` in the adapter output only when the category is mapped, generic evidence is resolved, product identity exists, and source images exist. Licensed/collaboration observations must not change it.

- [ ] **Step 4: Make candidate rights and visual-review checks explicit**

In `buildCandidateArtifact`, keep `image` evidence for each exact source URL. Emit `rights` evidence only when `rightsBasis !== "unverified"` and `rightsReferenceUrl` is a distinct canonical URL. Use these checks:

```js
const reviewed = images.every((image) =>
  image.status === 'eligible' &&
  image.visualReview === 'passed' &&
  image.semanticMatch === 'exact-product' &&
  image.watermark === false &&
  typeof image.reviewer === 'string' && image.reviewer.trim() &&
  Number.isFinite(Date.parse(image.reviewedAt)) &&
  typeof image.reviewReason === 'string' && image.reviewReason.trim()
);
if (images.length === 0) missing.push('media');
else if (!reviewed) missing.push('image-review');
const invalidRights = images.some((image) =>
  !['unverified', 'supplier-authorized', 'manufacturer-authorized', 'licensed-library', 'merchant-owned'].includes(image.rightsBasis) ||
  (image.rightsBasis !== 'unverified' && !image.rightsReferenceUrl)
);
if (invalidRights) missing.push('rights');
```

This permits truthful unverified rights but still fails unsupported or falsely verified claims closed.

- [ ] **Step 5: Wire the bounded default media downloader**

Import `downloadCandidateImage` from `./media.mjs`. In `defaultCrawl`, replace the deliberately unavailable media transport with a sequential downloader that waits `source.delay` before every image request, binds the exact product/image URLs, stores bytes below the candidate's `revisions/media` directory, converts the absolute result to a safe forward-slash relative path, and records an honest pending review:

```js
downloadMedia: async (image, id, binding) => {
  await new Promise((resolve) => setTimeout(resolve, source.delay));
  const sourceUrl = typeof image === 'string' ? image : image.url;
  const revisionRoot = path.join(candidateRoot, sourceName, String(id), 'revisions');
  const downloaded = await downloadCandidateImage({
    url: sourceUrl,
    productUrl: binding.productUrl,
    imageEvidence: binding.imageEvidence,
    candidateRoot: revisionRoot,
    destination: 'media'
  });
  return {
    ...downloaded,
    mimeType: downloaded.mime,
    candidatePath: path.relative(revisionRoot, downloaded.candidatePath).replaceAll('\\', '/'),
    sourceUrl,
    sourceProductUrl: binding.productUrl,
    rightsBasis: 'unverified',
    visualReview: 'pending',
    semanticMatch: 'pending',
    watermark: null
  };
},
```

Delete `mime` from the normalized returned record after assigning `mimeType`. Keep low-resolution downloads as evidence with `status: "blocked"`; they must not become reviewable even if later metadata claims a passed review. Do not perform a live crawl during this implementation task.

- [ ] **Step 6: Run Task 2 tests and confirm GREEN**

Run: `node --test scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`

Expected: all tests PASS; both mapped products produce media calls, while unreviewed media stays `needs-input`.

- [ ] **Step 7: Independently review and commit Task 2**

Confirm no network request, Shopify call, or live data mutation was added in this task.

```powershell
git diff --check -- scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.mjs
git add -- scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.mjs
git commit -m "feat: collect authorization neutral image evidence"
```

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

### Task 5: Document, regress, and audit the policy change

**Files:**
- Modify: `docs/catalog/product-crawler.md`
- Create: `docs/qa/2026-07-14-authorization-neutral-product-images.md`

- [ ] **Step 1: Update the operator documentation**

Replace the licensed-product blocking paragraph with an English-only explanation that licensed/collaboration signals are informational; `unverified` rights do not prevent collection or local storefront use; image approval still requires exact product identity, at least 1600 pixels on the longest edge, no visible watermark, distinct decoded files, provenance, and recorded human review. State that a crawl/manifest is not approval and that Shopify import/publication remains prohibited without separate explicit approval.

- [ ] **Step 2: Run the complete crawler suite**

Run: `npm run test:catalog-crawler`

Expected: all crawler tests PASS with zero failures.

- [ ] **Step 3: Run complete catalog and concept regressions without repeating the 160-image audit**

```powershell
node --test scripts/catalog/*.test.mjs scripts/catalog/concepts/*.test.mjs
node scripts/catalog/concepts/validate-semantic-review.mjs
node scripts/catalog/concepts/validate-concepts.mjs --allow-empty
```

Expected: all tests PASS; semantic validation reports the existing 160 decisions without regenerating or manually re-auditing them; generated concept products remain empty.

- [ ] **Step 4: Run application verification**

```powershell
npm run test:unit
npm run lint
npx tsc --noEmit
npm run build
npx playwright test
```

Expected: unit tests, lint, typecheck, build, and Playwright all complete with zero failures. The storefront remains English-only and preserves truthful empty categories.

- [ ] **Step 5: Record reproducible QA evidence**

Create `docs/qa/2026-07-14-authorization-neutral-product-images.md` containing the exact commands, exit codes, pass counts, policy assertions, unchanged 160-review counts, Git commit range, and confirmation that no live crawl, Shopify call, import, publication, or deployment occurred.

- [ ] **Step 6: Independently review documentation and commit Task 5**

```powershell
git diff --check -- docs/catalog/product-crawler.md docs/qa/2026-07-14-authorization-neutral-product-images.md
git add -- docs/catalog/product-crawler.md docs/qa/2026-07-14-authorization-neutral-product-images.md
git commit -m "docs: audit authorization neutral image workflow"
```

## Completion conditions

- Licensed-IP and collaboration signals never block a mapped, reliably extracted product by themselves.
- Unverified authorization never blocks media collection or a fully evidenced, manually reviewed local storefront candidate.
- Every storefront-eligible image is exact-product, high-resolution, fully decoded, hash-verified, provenance-bound, distinct as required, and explicitly reviewed as watermark-free.
- Verified rights claims still require exact independent rights evidence; unverified rights are never misrepresented.
- Missing product identity, variants, specifications, media provenance, or review evidence remains fail-closed.
- The completed 160-image semantic audit is validated but not repeated.
- No Shopify mutation, guessed GID, import, publication, or deployment occurs.
- Each task is independently reviewed and committed without staging unrelated dirty or untracked files.
