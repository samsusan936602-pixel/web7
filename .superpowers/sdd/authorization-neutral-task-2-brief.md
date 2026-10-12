Plan: docs/superpowers/plans/2026-07-14-authorization-neutral-product-images.md
Base commit: 318171da8f9489d2b0cc76b2e027f6d86cedcc9e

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
