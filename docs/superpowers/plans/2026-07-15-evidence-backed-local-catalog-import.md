# Evidence-backed local catalog import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Import at most 20 source-backed, high-resolution, visually audited local products per existing storefront category without Shopify, publication, deployment, category guessing, or image-rights claims.

**Architecture:** Shared taxonomy and specification-extraction modules enrich immutable crawler revisions. An external owner-authorized audit marks image quality without calling the agent a human reviewer. A deterministic category-capped selector produces the only approval bundle accepted by the existing transactional local importer; the existing Next storefront consumes the regenerated catalog.

**Tech Stack:** Node.js ESM, Cheerio, Sharp, Node test runner, Next.js 16, TypeScript, Playwright CLI.

---

## File structure

- Create `scripts/catalog/crawler/taxonomy.mjs` and `taxonomy.test.mjs`: one closed source-type-to-storefront-category mapping.
- Create `scripts/catalog/crawler/extract-specifications.mjs` and `extract-specifications.test.mjs`: bounded source-HTML specification extraction.
- Modify `scripts/catalog/crawler/checkpoint.mjs`, `checkpoint.test.mjs`, `source-registry.mjs`, `source-registry.test.mjs`, and `data/catalog/crawler-sources.json`: version and reset product processing when parser evidence becomes richer.
- Create `scripts/catalog/crawler/local-import-audit.mjs` and `local-import-audit.test.mjs`: immutable owner-authorized visual-audit revisions.
- Create `scripts/catalog/crawler/select-local-catalog.mjs` and `select-local-catalog.test.mjs`: deterministic capped selection and approval bundle.
- Modify the two adapters, `cli.mjs`, review/image-policy/validator modules, and importer to consume those boundaries.
- Modify `docs/catalog/product-crawler.md`; create `docs/qa/2026-07-15-evidence-backed-local-catalog-import.md`.

### Task 1: Share the source taxonomy mapper

**Files:**
- Create: `scripts/catalog/crawler/taxonomy.mjs`
- Create: `scripts/catalog/crawler/taxonomy.test.mjs`
- Modify: `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`
- Modify: `scripts/catalog/crawler/adapters/shopify-retailer.mjs`
- Test: `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`
- Test: `scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

- [ ] **Step 1: Write the failing tests**

~~~js
test("maps only exact reviewed taxonomy strings", () => {
  assert.equal(categoryFromSourceType("Fountain Pen"), "Fountain Pens");
  assert.equal(categoryFromSourceType("Ink"), "Inks");
  assert.equal(categoryFromSourceType("fountain pen"), null);
  assert.equal(categoryFromSourceType("Luxury pen"), null);
});
~~~

- [ ] **Step 2: Run the test and verify RED**

Run: `node --test scripts/catalog/crawler/taxonomy.test.mjs`

Expected: FAIL because the module is absent.

- [ ] **Step 3: Implement the closed mapping**

~~~js
const TYPE_TO_CATEGORY = new Map([
  ["Fountain Pen", "Fountain Pens"], ["Fountain Pen Ink", "Inks"], ["Ink", "Inks"],
  ["Rollerball Pen", "Ballpoint & Rollerball Pens"], ["Ballpoint Pen", "Ballpoint & Rollerball Pens"],
  ["Notebook", "Paper"], ["Paper Goods", "Paper"], ["Inkwell", "Desk Accessories"],
  ["Leather Pen Case", "Leather Accessories"], ["Leather Product", "Leather Accessories"],
  ["Fountain Pen Converter", "Refills & Converters"], ["Refill", "Refills & Converters"],
  ["Pen and Ink Gift Set", "Gift Sets"], ["Gift Set", "Gift Sets"], ["Pen & Ink Set", "Gift Sets"],
]);
export const categoryFromSourceType = (value) =>
  typeof value === "string" ? TYPE_TO_CATEGORY.get(value) ?? null : null;
~~~

Replace both adapter-local map lookups. Unknown or conflicting source type stays `needs-input` with a null category.

- [ ] **Step 4: Run focused tests and commit**

Run: `node --test scripts/catalog/crawler/taxonomy.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

Expected: PASS.

~~~bash
git add scripts/catalog/crawler/taxonomy.mjs scripts/catalog/crawler/taxonomy.test.mjs scripts/catalog/crawler/adapters
git commit -m "feat: retain source-backed catalog taxonomy"
~~~

### Task 2: Extract only explicit source specifications

**Files:**
- Create: `scripts/catalog/crawler/extract-specifications.mjs`
- Create: `scripts/catalog/crawler/extract-specifications.test.mjs`
- Modify: `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`
- Modify: `scripts/catalog/crawler/adapters/shopify-retailer.mjs`
- Test: the two adapter test files
- Modify: `scripts/catalog/crawler/checkpoint.mjs`, `scripts/catalog/crawler/checkpoint.test.mjs`
- Modify: `scripts/catalog/crawler/source-registry.mjs`, `scripts/catalog/crawler/source-registry.test.mjs`
- Modify: `data/catalog/crawler-sources.json`

- [ ] **Step 1: Write failing extractor tests**

~~~js
test("extracts bounded labelled source pairs", () => {
  const html = "<table><tr><th>Nib</th><td>Fine steel</td></tr></table><dl><dt>Material</dt><dd>Resin</dd></dl>";
  assert.deepEqual(extractSpecifications(html).specifications, [
    { name: "Material", value: "Resin" }, { name: "Nib", value: "Fine steel" },
  ]);
});
test("rejects conflicting and unlabelled facts", () => {
  assert.deepEqual(extractSpecifications("<dl><dt>Material</dt><dd>Resin</dd><dt>Material</dt><dd>Metal</dd></dl>"), emptySpecifications());
  assert.deepEqual(extractSpecifications("<li>Fine steel</li>"), emptySpecifications());
});
~~~

- [ ] **Step 2: Run the test and verify RED**

Run: `node --test scripts/catalog/crawler/extract-specifications.test.mjs`

Expected: FAIL because the extractor is absent.

- [ ] **Step 3: Implement bounded extraction**

Use Cheerio to inspect at most 40 table rows, definition-list pairs, and exact `Label: Value` list items. Collapse whitespace. Reject the complete result if a label has two different values, a label exceeds 120 characters, a value exceeds 500 characters, or a traversal bound is exceeded. Return sorted specifications and exact `{ source, path, name, value }` provenance.

~~~js
const extracted = extractSpecifications(html);
return {
  status: decision.status,
  category: decision.category,
  supplier: { name: supplierName, productId },
  source: { url: pageUrl, retrievedAt },
  product: {
    title: genericEvidence.fields.title, description: genericEvidence.fields.description,
    sku: genericEvidence.fields.sku, price: genericEvidence.fields.price,
    priceScale: genericEvidence.fields.priceScale, currency: genericEvidence.fields.currency,
    variants, images: boundImages.map((image) => ({ ...image })),
    specifications: extracted.specifications,
  },
  specificationEvidence: extracted.provenance,
};
~~~

- [ ] **Step 4: Version richer product evidence so completed URLs are revisited**

Add a positive integer `evidenceVersion` to every reviewed source entry and include it in the source-policy snapshot. The checkpoint stores `crawl.evidenceVersion`. When the current source policy has a higher evidence version, retain validated discovery state but reset only product-processing state (`completed`, `failures`, and `mediaRequests`) so the already-discovered reviewed product URLs are parsed into new immutable revisions. Never lower a version or reuse a checkpoint with a higher unknown version.

~~~js
test("higher evidence version revisits completed products without losing validated discovery", async () => {
  const checkpoint = await loadCrawlerCheckpoint({ path, source: { id: "ferris-wheel-press", discoveryVersion: 3, evidenceVersion: 2 }, backupRoot });
  assert.deepEqual(checkpoint.crawl.completed, []);
  assert.deepEqual(checkpoint.crawl.failures, []);
  assert.equal(checkpoint.crawl.evidenceVersion, 2);
  assert.deepEqual(checkpoint.discovery.visitedPages, ["https://source.test/collections/all"]);
});
~~~

Run: `node --test scripts/catalog/crawler/checkpoint.test.mjs scripts/catalog/crawler/source-registry.test.mjs`

Expected: PASS; an unchanged evidence version remains idempotent and an unsafe source-policy shape rejects.

- [ ] **Step 5: Add adapter integration assertions, verify, and commit**

Run: `node --test scripts/catalog/crawler/extract-specifications.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

Expected: PASS; a conflicting fixture stays `needs-input` after candidate construction.

~~~bash
git add scripts/catalog/crawler/extract-specifications.mjs scripts/catalog/crawler/extract-specifications.test.mjs scripts/catalog/crawler/adapters scripts/catalog/crawler/checkpoint.mjs scripts/catalog/crawler/checkpoint.test.mjs scripts/catalog/crawler/source-registry.mjs scripts/catalog/crawler/source-registry.test.mjs data/catalog/crawler-sources.json
git commit -m "feat: retain source-backed product specifications"
~~~

### Task 3: Require category evidence and owner-authorized image audit

**Files:**
- Modify: `scripts/catalog/crawler/cli.mjs`, `cli.test.mjs`
- Modify: `scripts/catalog/image-review-policy.mjs`, `image-review-policy.test.mjs`
- Modify: `scripts/catalog/crawler/review.mjs`, `review.test.mjs`
- Modify: `scripts/catalog/validate-images.mjs`, `validate-images.test.mjs`

- [ ] **Step 1: Write failing category and audit tests**

~~~js
test("candidate requires category provenance from product type", () => {
  const candidate = buildCandidateArtifact({ parsed: sourceBackedParsedProduct, media: reviewedImages, url, sourceName, sourcePolicy, reviewAuthority: AUTHORITY });
  assert.ok(candidate.evidence.some((item) => item.field === "category" && item.value === "Fountain Pens"));
  assert.equal(buildCandidateArtifact({ parsed: withoutProductType, media: reviewedImages, url, sourceName, sourcePolicy, reviewAuthority: AUTHORITY }).status, "needs-input");
});
test("does not call owner-authorized agent review human", () => {
  assert.equal(isOwnerAuthorizedAgentAudit({ reviewType: AUTHORITY, reviewAuthority: AUTHORITY, visualReview: "passed", semanticMatch: "exact-product", watermark: false }, AUTHORITY), true);
  assert.equal(isOwnerAuthorizedAgentAudit({ reviewType: "human", reviewAuthority: AUTHORITY, visualReview: "passed", semanticMatch: "exact-product", watermark: false }, AUTHORITY), false);
});
~~~

- [ ] **Step 2: Run targeted tests and verify RED**

Run: `node --test --test-name-pattern="category provenance|owner-authorized" scripts/catalog/crawler/cli.test.mjs scripts/catalog/image-review-policy.test.mjs`

Expected: FAIL.

- [ ] **Step 3: Implement exact gates**

~~~js
export const OWNER_AUTHORITY = "owner-authorized-agent-visual-audit";
export const parseReviewAuthority = (value) => value === OWNER_AUTHORITY ? value : null;
export function isOwnerAuthorizedAgentAudit(image, authority) {
  return authority === OWNER_AUTHORITY && image?.reviewType === OWNER_AUTHORITY &&
    image.reviewAuthority === authority && image.visualReview === "passed" &&
    image.semanticMatch === "exact-product" && image.watermark === false;
}
~~~

In `buildCandidateArtifact`, emit category evidence only when the complete product-type observations map to `parsed.category`; add category to required evidence. Thread one `SLOW_PAPER_REVIEW_AUTHORITY` snapshot through default crawl, manifest, approval validation, import, and image validation. Missing authority is null and fails closed. Keep `rightsBasis: "unverified"` valid, but retain the three distinct-hash, 1,600-pixel, exact-product, no-watermark, timestamp, closed-schema, and transport-audit gates.

- [ ] **Step 4: Verify and commit**

Run: `node --test scripts/catalog/image-review-policy.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/review.test.mjs scripts/catalog/validate-images.test.mjs`

Expected: PASS.

~~~bash
git add scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/image-review-policy.mjs scripts/catalog/image-review-policy.test.mjs scripts/catalog/crawler/review.mjs scripts/catalog/crawler/review.test.mjs scripts/catalog/validate-images.mjs scripts/catalog/validate-images.test.mjs
git commit -m "feat: require source category and owner audit authority"
~~~

### Task 4: Write immutable visual-audit revisions

**Files:**
- Create: `scripts/catalog/crawler/local-import-audit.mjs`
- Create: `scripts/catalog/crawler/local-import-audit.test.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write failing audit tests**

~~~js
test("writes a new revision for three exact approved image hashes", async () => {
  const result = await applyLocalImportAudit({ candidate, source, id, revision, authority: AUTHORITY, hashes: candidate.product.images.map((image) => image.sha256) });
  assert.equal(result.candidate.status, "reviewable");
  assert.notEqual(result.revision, revision);
  assert.equal(original.product.images[0].visualReview, "pending");
});
test("rejects missing, duplicate, low-resolution, and watermark-uncertain hashes", async () => {
  await assert.rejects(() => applyLocalImportAudit({ candidate, authority: AUTHORITY, hashes: invalidHashes }), /audit/i);
});
~~~

- [ ] **Step 2: Verify RED, implement, and verify GREEN**

Run: `node --test scripts/catalog/crawler/local-import-audit.test.mjs`

Expected before implementation: FAIL.

Read the exact immutable revision, require at least three distinct eligible hashes, and write a new revision with `writeCandidateRevision`. Set only audited images to `visualReview: "passed"`, `semanticMatch: "exact-product"`, `watermark: false`, `reviewType: OWNER_AUTHORITY`, `reviewAuthority: process.env.SLOW_PAPER_REVIEW_AUTHORITY`, a canonical timestamp, and a nonempty audit reason. Preserve `rightsBasis: "unverified"`; never edit the original revision.

Add `catalog:audit-local-import` requiring `--input <runtime-json>` and rejecting absent authority, duplicate input, source/id/revision mismatch, and shell-like flags.

Run after implementation: `node --test scripts/catalog/crawler/local-import-audit.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected after implementation: PASS.

- [ ] **Step 3: Commit**

~~~bash
git add scripts/catalog/crawler/local-import-audit.mjs scripts/catalog/crawler/local-import-audit.test.mjs package.json scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: add immutable local image audit revisions"
~~~

### Task 5: Select a deterministic, category-capped local catalog

**Files:**
- Create: `scripts/catalog/crawler/select-local-catalog.mjs`
- Create: `scripts/catalog/crawler/select-local-catalog.test.mjs`
- Modify: `scripts/catalog/crawler/review.mjs`
- Modify: `scripts/catalog/crawler/import-local.mjs`, `import-local.test.mjs`
- Modify: `package.json`

- [ ] **Step 1: Write failing selector tests**

~~~js
test("caps each category at 20 in code-unit order", () => {
  const report = selectLocalCatalog(records, { cap: 20, authority: AUTHORITY });
  assert.equal(report.categories["Fountain Pens"].included.length, 20);
  assert.equal(report.categories["Fountain Pens"].omitted[0].reason, "category-cap-reached");
});
test("does not pad underfilled categories", () => {
  const report = selectLocalCatalog(records, { cap: 20, authority: AUTHORITY });
  assert.equal(report.categories["Leather Accessories"].included.length, 0);
  assert.equal(report.categories["Leather Accessories"].reason, "insufficient-evidence-complete-candidates");
});
~~~

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/select-local-catalog.test.mjs`

Expected: FAIL because the selector is absent.

- [ ] **Step 3: Implement selection and bundle binding**

Select only reviewable records with one exact storefront category and a valid owner audit. Sort by `[category, source, String(id), revision]`; include the first 20 in each category. Report `not-reviewable`, `unknown-category`, `invalid-audit`, `category-cap-reached`, and `insufficient-evidence-complete-candidates`. Add `catalog:select-local-import -- --output <runtime-json>` to emit the report and approval bundle. Extend approval validation so any revision outside deterministic selection is rejected.

- [ ] **Step 4: Verify and commit**

Run: `node --test scripts/catalog/crawler/select-local-catalog.test.mjs scripts/catalog/crawler/review.test.mjs scripts/catalog/crawler/import-local.test.mjs`

Expected: PASS; a hand-built approval with an extra record is rejected.

~~~bash
git add scripts/catalog/crawler/select-local-catalog.mjs scripts/catalog/crawler/select-local-catalog.test.mjs scripts/catalog/crawler/review.mjs scripts/catalog/crawler/import-local.mjs scripts/catalog/crawler/import-local.test.mjs package.json
git commit -m "feat: select capped evidence-backed local catalog"
~~~

### Task 6: Enrich, audit, import locally, and verify storefront rendering

**Files:**
- Modify: `docs/catalog/product-crawler.md`
- Create: `docs/qa/2026-07-15-evidence-backed-local-catalog-import.md`
- Test: `tests/unit/catalog-queries.test.ts`
- Test: `scripts/catalog/generate-storefront.test.mjs`

- [ ] **Step 1: Write failing storefront assertions**

~~~ts
test("returns only imported source-backed products for a populated category", () => {
  expect(products.filter((product) => product.category === "Inks").every((product) => product.catalogStatus === "audited")).toBe(true);
  expect(products.every((product) => product.shopifyProductId === null)).toBe(true);
});
~~~

Add a generator test that preserves an underfilled category without synthetic entries or Shopify IDs.

- [ ] **Step 2: Verify RED before local import**

Run: `npm run test:unit`

Expected: FAIL until selected local products are imported.

- [ ] **Step 3: Run source-scoped enrichment crawls and manifest**

~~~bash
npm run catalog:crawl -- --source ferris-wheel-press
npm run catalog:crawl -- --source atlas-stationers
npm run catalog:crawl -- --source truphae
npm run catalog:manifest
~~~

Issue no more than one checkpoint-safe retry for a transient source failure. Never edit checkpoint or immutable candidate files manually.

- [ ] **Step 4: Audit, select, dry-run, and perform local import**

~~~powershell
$env:SLOW_PAPER_REVIEW_AUTHORITY="owner-authorized-agent-visual-audit"
npm run catalog:audit-local-import -- --input data/catalog/local-import-audits.json
npm run catalog:manifest
npm run catalog:select-local-import -- --output data/catalog/local-import-selection.json
npm run catalog:import -- --approval data/catalog/local-import-selection.json --dry-run
npm run catalog:import -- --approval data/catalog/local-import-selection.json
~~~

Record the pre-import SHA-256 values. Verify no category is above 20 and no category substitution exists. Confirm every imported product and variant has a null Shopify ID.

- [ ] **Step 5: Run full verification and browser render**

Run: `npm run test:catalog-crawler && npm run test:unit && npm run lint && npx tsc --noEmit && npm run build && npm run catalog:manifest && git diff --check`

Use Playwright to render `/`, activate each category tab, and open one product page per populated category. Save screenshots under `output/playwright/`. Confirm UI text is English and makes no unsupported authorization, shipping, checkout, review, stock, or Shopify claim.

- [ ] **Step 6: Document and commit task-owned outputs**

Document source counts, selection omissions, image audits, import result, final hashes, screenshots, and no-Shopify/no-deploy result. Stage task-owned scripts/tests/docs plus intentionally changed `data/catalog/normalized/products.json`, `src/data/catalog.generated.ts`, and `public/products/`. Never stage checkpoints, candidates, audit input, selection report, `.superpowers/sdd`, `test-results`, `tsconfig.tsbuildinfo`, or user changes.

~~~bash
git add scripts/catalog src/data/catalog.generated.ts data/catalog/normalized/products.json public/products docs/catalog/product-crawler.md docs/qa/2026-07-15-evidence-backed-local-catalog-import.md tests/unit/catalog-queries.test.ts
git commit -m "feat: import evidence-backed local catalog"
~~~
