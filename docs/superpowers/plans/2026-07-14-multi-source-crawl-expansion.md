# Multi-source Crawl Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collect at least 200 distinct, source-backed stationery candidates by completing Ferris Wheel Press cursor pagination and onboarding Atlas Stationers and Truphae as bounded retail sources.

**Architecture:** Keep discovery, extraction, immutable candidate storage, media acquisition, duplicate grouping, and approval independent. Extend the allowlisted Shopify/JSON-LD crawler with source-owned pagination and checkpoints; reuse one source-neutral retail adapter; emit duplicate suggestions without merging facts.

**Tech Stack:** Node.js ESM, `node:test`, Shopify HTML/JSON-LD, existing content-addressed media downloader, PowerShell on Windows.

## Global Constraints

- Preserve every existing tracked and untracked user change; never clean/reset the worktree and stage only files named by the current task.
- Do not repeat the completed 160-concept image audit.
- At least 200 means distinct candidates, not approved or published products; never lower evidence standards to reach it.
- Images require exact product binding, original bytes, SHA-256, decoded dimensions, longest edge at least 1600px, and recorded human exact-product/no-watermark review before approval.
- Programmatic collection leaves unreviewed images at `visualReview: "pending"`, `semanticMatch: "pending"`, `watermark: null`; never upscale or generate replacements.
- Never merge on similar titles or images. Duplicate suggestions require exact normalized vendor plus exact SKU across at least two sources and never move facts between candidates.
- Respect robots on every discovery/product URL, concurrency `1`, delay at least `750ms`, and all existing DNS, redirect, SSRF, timeout, byte, decode, path, symlink, and atomic-write protections.
- Crawl/manifest is not approval. Do not import, publish, or deploy Shopify products; do not guess Shopify GIDs or fabricate identity, stock, specifications, variants, reviews, or logistics.
- Storefront generation stays unchanged and English-only.

## File Map

- `scripts/catalog/crawler/discover.mjs`: bounded numbered/cursor pagination.
- `scripts/catalog/crawler/checkpoint.mjs`: versioned source-scoped checkpoint migration and backup.
- `scripts/catalog/crawler/adapters/shopify-retailer.mjs`: generic source-neutral Shopify retail adapter.
- `scripts/catalog/crawler/duplicate-groups.mjs`: deterministic non-merging duplicate suggestions.
- `scripts/catalog/crawler/cli.mjs`: adapter dispatch, source-neutral candidates, bounded targets, source checkpoint wiring.
- `data/catalog/crawler-sources.json`: Ferris, Atlas, and Truphae policies.
- Matching `*.test.mjs` and sanitized fixtures: all RED/GREEN coverage.
- `docs/qa/2026-07-14-multi-source-crawl-expansion.md`: live evidence.

---

### Task 1: Traverse bounded Ferris cursor pagination

**Files:**
- Modify: `scripts/catalog/crawler/discover.mjs`
- Modify: `scripts/catalog/crawler/discover.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/ferris-cursor-page-1.html`
- Create: `scripts/catalog/crawler/fixtures/ferris-cursor-page-2.html`

**Interfaces:**
- Consumes `source.pagination = { mode, queryKeys, maxPages, requireCursorAfterPageOne }`.
- `discoverProductUrls(...)` keeps its return shape and adds `checkpoint.nextPage` only when target-bounded traversal stops early.

- [ ] **Step 1: Add sanitized current-shape fixtures**

```html
<!-- page 1 -->
<a href="/products/alpha">Alpha</a>
<a href="/collections/all?page=2&amp;phcursor=eyJhbGciOiJIUzI1NiJ9.page2.signature">2</a>
<a href="/collections/all?page=14&amp;phcursor=eyJhbGciOiJIUzI1NiJ9.page14.signature">14</a>
```

```html
<!-- page 2 -->
<a href="/products/bravo">Bravo</a>
<a href="/collections/all?page=3&amp;phcursor=eyJhbGciOiJIUzI1NiJ9.page3.signature">3</a>
```

- [ ] **Step 2: Write RED tests**

```js
test('follows only the next numbered Shopify cursor supplied by the page', async () => {
  const cursorSource = { ...source, pagination: { mode: 'shopify-cursor',
    queryKeys: ['page', 'phcursor'], maxPages: 14, requireCursorAfterPageOne: true } };
  const pages = new Map([
    ['https://example.com/collections/all', await fixture('ferris-cursor-page-1.html')],
    ['https://example.com/collections/all?page=2&phcursor=eyJhbGciOiJIUzI1NiJ9.page2.signature', await fixture('ferris-cursor-page-2.html')],
    ['https://example.com/collections/all?page=3&phcursor=eyJhbGciOiJIUzI1NiJ9.page3.signature', '<a href="/products/charlie">C</a>']
  ]);
  const result = await discover({ source: cursorSource, fetchPage: async (url) => pages.get(url) });
  assert.deepEqual(result.productUrls, ['https://example.com/products/alpha',
    'https://example.com/products/bravo', 'https://example.com/products/charlie']);
});
```

Add one table test rejecting an extra `sort_by`, duplicate `page`, a 2049-character cursor, page zero, page above `maxPages`, and a direct jump from page 1 to page 3. Assert no rejected target is fetched. Add a robots test for an allowed initial page and denied cursor target.

- [ ] **Step 3: Verify RED**

Run: `node --test scripts/catalog/crawler/discover.test.mjs`

Expected: FAIL because the non-`rel=next` cursor is not followed.

- [ ] **Step 4: Implement minimal strict pagination**

```js
function pageNumber(url) {
  if (!url.searchParams.has('page')) return 1;
  const values = url.searchParams.getAll('page');
  if (values.length !== 1 || !/^[1-9]\d{0,3}$/.test(values[0])) return null;
  return Number(values[0]);
}

function allowedCollectionPage(href, base, source, expectedPage) {
  try {
    const decodedHref = href.replace(/&(?:amp|#0*38|#x0*26);/gi, '&');
    const allowed = resolveAllowedUrl(new URL(decodedHref, base).href, source);
    if (allowed.pathname !== source.collection || allowed.username || allowed.password || allowed.hash) return null;
    const policy = source.pagination;
    if (!policy) return allowed.href;
    const keys = [...allowed.searchParams.keys()];
    if (new Set(keys).size !== keys.length || keys.some((key) => !policy.queryKeys.includes(key))) return null;
    const page = pageNumber(allowed);
    if (page !== expectedPage || page > policy.maxPages) return null;
    const cursors = allowed.searchParams.getAll('phcursor');
    if (policy.requireCursorAfterPageOne && page > 1 && cursors.length !== 1) return null;
    if (cursors.length && !/^[A-Za-z0-9._~-]{1,2048}$/.test(cursors[0])) return null;
    return allowed.href;
  } catch { return null; }
}
```

Keep legacy `rel=next`. In cursor/page mode choose only an anchor validating for `currentPage + 1`. Stop at `maxPages`, a visited URL, missing next page, or after the current page reaches optional `productLimit`; in the last case store the validated next URL in `checkpoint.nextPage`.

- [ ] **Step 5: Verify GREEN**

Run: `node --test scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/source-registry.test.mjs`

Expected: PASS, zero failures.

- [ ] **Step 6: Independently review and commit**

Review HTML entity decoding, exact host/path/query, robots, cursor loops, `maxPages`, and amplification. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/discover.mjs scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/fixtures/ferris-cursor-page-1.html scripts/catalog/crawler/fixtures/ferris-cursor-page-2.html
git commit -m "fix: traverse bounded Shopify cursor pages"
```

### Task 2: Version and safely migrate checkpoints

**Files:**
- Create: `scripts/catalog/crawler/checkpoint.mjs`
- Create: `scripts/catalog/crawler/checkpoint.test.mjs`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- `checkpointPathFor(root, sourceId)` returns `data/catalog/crawler-checkpoints/<sourceId>.json`.
- `loadCrawlerCheckpoint({ path, source, backupRoot, now })` returns `{ discovery, crawl, requests, migrated, backupPath }`.

- [ ] **Step 1: Write RED migration test**

```js
test('upgrading discovery resets traversal and preserves crawl state', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'checkpoint-upgrade-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'ferris-wheel-press.json');
  const old = { discovery: { visitedPages: ['https://ferriswheelpress.com/collections/all'],
    productUrls: ['https://ferriswheelpress.com/products/existing'] },
    crawl: { completed: ['https://ferriswheelpress.com/products/existing'], failures: [], mediaRequests: [] }, requests: [] };
  await writeFile(file, JSON.stringify(old));
  const loaded = await loadCrawlerCheckpoint({ path: file,
    source: { id: 'ferris-wheel-press', discoveryVersion: 2 }, backupRoot: path.join(root, 'backups'),
    now: () => new Date('2026-07-14T04:00:00.000Z') });
  assert.equal(loaded.migrated, true);
  assert.deepEqual(loaded.discovery, { version: 2, visitedPages: [], productUrls: old.discovery.productUrls });
  assert.deepEqual(loaded.crawl, old.crawl);
  assert.deepEqual(JSON.parse(await readFile(loaded.backupPath, 'utf8')), old);
});
```

Add tests rejecting malformed JSON, unsafe source IDs, checkpoint/backup symlinks, and backup collisions without changing original bytes. Add an idempotence test for an already-versioned checkpoint.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/checkpoint.test.mjs`

Expected: FAIL because the module is absent.

- [ ] **Step 3: Implement source-scoped migration**

Use `lstat`, `realpath`, `copyFile(..., COPYFILE_EXCL)`, and the existing canonical atomic-write approach. Backup name:

```js
const oldVersion = Number.isSafeInteger(value.discovery?.version) ? value.discovery.version : 0;
const backupName = `${source.id}-discovery-v${oldVersion}-to-v${source.discoveryVersion}-${now().toISOString().replaceAll(':', '')}.json`;
```

On version change preserve product URLs, the full crawl object and request audit, reset only `visitedPages`, remove `nextPage`, and set the new version. A missing checkpoint returns empty versioned state without backup.

- [ ] **Step 4: Wire source-specific paths**

Replace the hard-coded Ferris checkpoint path. Save discovery state before product processing so a discovery-only result is resumable. Never delete/rewrite candidates or media during migration.

- [ ] **Step 5: Verify GREEN and regression**

Run: `node --test scripts/catalog/crawler/checkpoint.test.mjs scripts/catalog/crawler/cli.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 6: Independently review and commit**

Review backup containment, reparse points, collision behavior, partial writes, state preservation and idempotence. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/checkpoint.mjs scripts/catalog/crawler/checkpoint.test.mjs scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: version crawler discovery checkpoints"
```

### Task 3: Add a source-neutral Shopify retail adapter

**Files:**
- Create: `scripts/catalog/crawler/adapters/shopify-retailer.mjs`
- Create: `scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/atlas-product.html`
- Create: `scripts/catalog/crawler/fixtures/truphae-product.html`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- `parseShopifyRetailProduct({ html, pageUrl, retrievedAt })` returns the shape consumed by `buildCandidateArtifact`.
- CLI maps adapter names to parser functions; candidates use `parsed.supplier.name` as vendor.

- [ ] **Step 1: Add sanitized fixtures and RED tests**

Fixtures use explicit `TEST-` SKUs and invented positive IDs. Each has canonical product URL, vendor, type, one variant, and two same-product `/cdn/shop/files/` images. Atlas fixture vendor/type: `Imperfect Concepts`/`Notebook`; Truphae: `LAMY`/`Fountain Pen`.

```js
test('parses stable retail identity without approving images', async () => {
  const result = parseShopifyRetailProduct({ html: await fixture('atlas-product.html'),
    pageUrl: 'https://www.atlasstationers.com/products/test-notebook', retrievedAt: '2026-07-14T04:00:00.000Z' });
  assert.equal(result.supplier.name, 'Imperfect Concepts');
  assert.equal(result.category, 'Paper');
  assert.equal(result.mediaEligible, true);
  assert.equal(result.product.images.length, 2);
});
```

Add tests for conflicting roots, noncanonical identity, missing vendor, unknown product type, malformed variants, and unrelated Product-node images.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

Expected: FAIL because the adapter is absent.

- [ ] **Step 3: Implement the adapter**

Use `extractGenericProduct`, positive canonical supplier IDs, the existing unresolved-evidence rules, and per-image identity binding. Use this map only:

```js
const TYPE_MAP = new Map([
  ['Fountain Pen', 'Fountain Pens'], ['Rollerball Pen', 'Ballpoint & Rollerball Pens'],
  ['Ballpoint Pen', 'Ballpoint & Rollerball Pens'], ['Fountain Pen Ink', 'Inks'], ['Ink', 'Inks'],
  ['Notebook', 'Paper'], ['Paper Goods', 'Paper'], ['Inkwell', 'Desk Accessories'],
  ['Leather Pen Case', 'Leather Accessories'], ['Leather Product', 'Leather Accessories'],
  ['Fountain Pen Converter', 'Refills & Converters'], ['Refill', 'Refills & Converters'],
  ['Pen and Ink Gift Set', 'Gift Sets'], ['Gift Set', 'Gift Sets'], ['Pen & Ink Set', 'Gift Sets']
]);
```

Unknown types remain `needs-input`; missing/conflicting identity or zero bound images disables media. Preserve variants and generic evidence; leave specifications empty.

- [ ] **Step 4: Make candidate vendor source-neutral**

Replace the hard-coded vendor with `parsed.supplier.name`. Reject missing/non-string supplier name before writing. Do not use the retail-site name as product brand.

- [ ] **Step 5: Verify GREEN**

Run: `node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected: PASS.

- [ ] **Step 6: Independently review and commit**

Review identity conflicts, per-image binding, vendor truthfulness, unknown categories, source-local IDs, and no invented specs. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/adapters/shopify-retailer.mjs scripts/catalog/crawler/adapters/shopify-retailer.test.mjs scripts/catalog/crawler/fixtures/atlas-product.html scripts/catalog/crawler/fixtures/truphae-product.html scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: add source-neutral Shopify retail parsing"
```

### Task 4: Onboard Atlas with target-bounded discovery

**Files:**
- Modify: `data/catalog/crawler-sources.json`
- Modify: `scripts/catalog/crawler/source-registry.mjs`
- Modify: `scripts/catalog/crawler/source-registry.test.mjs`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- Adds `completionPolicy: 'complete-catalog' | 'target-bounded'`.
- Target-bounded sources use `productLimit = Math.max(0, 200 - existingCandidateCount)` and always fetch their first collection page.

- [ ] **Step 1: Write RED registry and budget tests**

Assert the exact Atlas record below. In CLI tests, with 205 verified existing candidates assert one Atlas collection page is fetched, every product on it is returned, a validated `nextPage` is stored, and no second page is contacted. With 150 candidates, assert traversal stops after the first completed page that makes aggregate discovered candidates at least 200. Discovered URLs alone must not count as verified candidates.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected: FAIL because Atlas/policies are absent.

- [ ] **Step 3: Add exact Atlas record**

```json
{
  "id": "atlas-stationers",
  "host": "www.atlasstationers.com",
  "sourceType": "retail",
  "adapter": "shopify-retailer",
  "robots": "/robots.txt",
  "collection": "/collections/all",
  "productPrefix": "/products/",
  "delay": 1000,
  "concurrency": 1,
  "genericFallback": true,
  "discoveryVersion": 1,
  "completionPolicy": "target-bounded",
  "pagination": { "mode": "page", "queryKeys": ["page"], "maxPages": 276, "requireCursorAfterPageOne": false },
  "media": [
    { "host": "cdn.shopify.com", "pathPrefix": "/s/files/" },
    { "host": "www.atlasstationers.com", "pathPrefix": "/cdn/shop/files/" },
    { "host": "www.atlasstationers.com", "pathPrefix": "/cdn/shop/products/" }
  ]
}
```

Add these exact Ferris fields:

```json
"discoveryVersion": 2,
"completionPolicy": "complete-catalog",
"pagination": { "mode": "shopify-cursor", "queryKeys": ["page", "phcursor"], "maxPages": 14, "requireCursorAfterPageOne": true }
```

Validate plain closed discovery records, unique query keys, `maxPages` from 1 through 1000, `delay >= 750`, and source types `official`, `retail`, `aggregator`, plus legacy `archive`.

- [ ] **Step 4: Implement verified candidate counting and adapter dispatch**

Count only candidates returned by `readCurrentCandidate`; skip only the existing exact `no verified candidate revisions for <source>/<id>` case after `readCurrentCandidate` has verified that the revisions directory is empty or contains only its real `media` directory. Set the Task 4 CLI source set exactly to `new Set(['ferris-wheel-press', 'atlas-stationers'])`; map `shopify-retailer` to the Task 3 parser. For target-bounded sources pass remaining target to discovery; always process one page and retain `nextPage` when stopping.

- [ ] **Step 5: Verify GREEN and full suite**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/discover.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 6: Independently review and commit**

Review target accounting, exact host/media paths, checkpoint resume, request budgets, robots, namespace isolation, and zero Shopify/storefront writes. Fix every Critical/Important finding and re-review.

```powershell
git add -- data/catalog/crawler-sources.json scripts/catalog/crawler/source-registry.mjs scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: onboard Atlas catalog discovery"
```

### Task 5: Onboard Truphae independently

**Files:**
- Modify: `data/catalog/crawler-sources.json`
- Modify: `scripts/catalog/crawler/source-registry.test.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:** Reuses `shopify-retailer`, target-bounded discovery, and source-scoped checkpoints unchanged.

- [ ] **Step 1: Write RED policy and isolation tests**

Assert the exact record below. Run offline Atlas and Truphae crawls with distinct temporary roots; the same numeric Shopify product ID must create distinct source-scoped candidates, and a Truphae failure must leave Atlas checkpoint bytes unchanged.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected: FAIL because Truphae is absent.

- [ ] **Step 3: Add exact Truphae record**

```json
{
  "id": "truphae",
  "host": "www.truphaeinc.com",
  "sourceType": "retail",
  "adapter": "shopify-retailer",
  "robots": "/robots.txt",
  "collection": "/collections/all",
  "productPrefix": "/products/",
  "delay": 1000,
  "concurrency": 1,
  "genericFallback": true,
  "discoveryVersion": 1,
  "completionPolicy": "target-bounded",
  "pagination": { "mode": "page", "queryKeys": ["page"], "maxPages": 108, "requireCursorAfterPageOne": false },
  "media": [
    { "host": "cdn.shopify.com", "pathPrefix": "/s/files/" },
    { "host": "www.truphaeinc.com", "pathPrefix": "/cdn/shop/files/" },
    { "host": "www.truphaeinc.com", "pathPrefix": "/cdn/shop/products/" }
  ]
}
```

Expand the exact CLI source set to `new Set(['ferris-wheel-press', 'atlas-stationers', 'truphae'])`.

- [ ] **Step 4: Verify GREEN and full suite**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 5: Independently review and commit**

Review paths, isolation, request budget, adapter reuse, and exclusion of review/rating/shipping copy from product evidence. Fix every Critical/Important finding and re-review.

```powershell
git add -- data/catalog/crawler-sources.json scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: onboard Truphae catalog discovery"
```

### Task 6: Emit deterministic duplicate suggestions

**Files:**
- Create: `scripts/catalog/crawler/duplicate-groups.mjs`
- Create: `scripts/catalog/crawler/duplicate-groups.test.mjs`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- `buildDuplicateGroups(records)` returns `{ schemaVersion: 1, groups }`.
- Manifest command writes `data/catalog/duplicate-groups.json` without changing review-manifest schema.

- [ ] **Step 1: Write RED grouping tests**

```js
test('groups only exact normalized vendor and SKU across sources', () => {
  const records = [record('atlas-stationers', 'a', 'LAMY', 'L17EF'),
    record('truphae', 'b', ' lamy ', 'l17ef'), record('atlas-stationers', 'c', 'LAMY', 'OTHER')];
  assert.deepEqual(buildDuplicateGroups(records).groups, [{ key: 'lamy\u0000L17EF', members: [
    { source: 'atlas-stationers', id: 'a', revision: 'a'.repeat(64) },
    { source: 'truphae', id: 'b', revision: 'b'.repeat(64) }
  ] }]);
  assert.equal(records[0].candidate.product.title, 'Original a');
});
```

Add tests excluding empty/generic SKUs, same-source-only matches, vendor mismatches, inherited/accessor data, and grouping exact variant `supplierSku` values. Assert code-unit ordering and no mutation.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/duplicate-groups.test.mjs`

Expected: FAIL because the module is absent.

- [ ] **Step 3: Implement minimal non-merging groups**

Vendor normalization: `normalize('NFKC').trim().toLowerCase()`. SKU normalization: `normalize('NFKC').trim().toUpperCase()`. Accept only `^[A-Z0-9][A-Z0-9._/-]{1,127}$`. Collect product `sku` and variant `supplierSku`; emit groups only when at least two source IDs participate. Output only source/id/revision references.

- [ ] **Step 4: Wire manifest output**

Build groups from the same verified records passed to `buildReviewManifest`, write with `canonicalJson`, and prove `manifest` performs no crawl, approval, import, storefront generation, or Shopify call.

- [ ] **Step 5: Verify GREEN and full suite**

Run: `node --test scripts/catalog/crawler/duplicate-groups.test.mjs scripts/catalog/crawler/cli.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 6: Independently review and commit**

Review false merges, Unicode/SKU validation, source diversity, deterministic order, accessor safety, and non-mutation. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/duplicate-groups.mjs scripts/catalog/crawler/duplicate-groups.test.mjs scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: report cross-source duplicate suggestions"
```

### Task 7: Run live expanded crawl and record QA

**Files:**
- Modify: `docs/catalog/product-crawler.md`
- Create: `docs/qa/2026-07-14-multi-source-crawl-expansion.md`
- Runtime only, never stage: `data/catalog/crawler-checkpoints/**`, `data/catalog/candidates/**`, `data/catalog/review-manifest.*`, `data/catalog/duplicate-groups.json`

**Success:** Ferris collection completes; Atlas and Truphae each produce at least one candidate; verified current records total at least 200; normalized catalog and generated storefront hashes do not change.

- [ ] **Step 1: Capture baseline**

```powershell
git status --short --branch
Get-FileHash data/catalog/normalized/products.json,src/data/catalog.generated.ts -Algorithm SHA256
npm run test:catalog-crawler
```

Expected: tests PASS; unrelated dirty files stay untouched.

- [ ] **Step 2: Crawl complete Ferris collection**

```powershell
npm run catalog:crawl -- --source ferris-wheel-press
```

Retry only checkpoint failures. If a structural failure repeats, use systematic debugging and TDD; never reset candidate data or broaden policy ad hoc.

- [ ] **Step 3: Crawl both bounded retail sources**

```powershell
npm run catalog:crawl -- --source atlas-stationers
npm run catalog:crawl -- --source truphae
npm run catalog:manifest
```

Retry transient failures reasonably. Do not import, generate, publish, or deploy.

- [ ] **Step 4: Audit runtime evidence**

Record per-source discovered/completed/failures/candidates, image references, unique hashes, longest-edge pass/fail, candidate statuses, and duplicate-group count. Confirm every newly collected unverified image remains visual/semantic pending and is not described as watermark-free.

- [ ] **Step 5: Verify production isolation**

```powershell
npm run test:catalog-crawler
npm run test:unit
npm run build
Get-FileHash data/catalog/normalized/products.json,src/data/catalog.generated.ts -Algorithm SHA256
git status --short --branch
```

Expected: tests/build PASS; at least 200 candidates; hashes equal Step 1; runtime files unstaged; no Shopify or deployment action.

- [ ] **Step 6: Document QA and operating procedure**

QA must contain exact commands, exit codes, test totals, per-source counts, remaining failures, technical image eligibility versus pending human review, duplicate count, production hashes, and explicit no-import/no-publication confirmation. Operating docs list all three source IDs and explain complete-catalog versus target-bounded behavior.

- [ ] **Step 7: Final independent review and docs commit**

Review the whole branch and live evidence. Fix all Critical/Important findings with TDD and re-review. Never stage candidates, checkpoints, manifests, media, backups, `.superpowers/sdd`, `test-results`, or `tsconfig.tsbuildinfo`.

```powershell
git add -- docs/catalog/product-crawler.md docs/qa/2026-07-14-multi-source-crawl-expansion.md
git commit -m "docs: verify expanded multi-source crawl"
```

## Final Verification

Run from `D:\codex-project\web7\.worktrees\slow-paper-crawler`:

```powershell
npm run test:catalog-crawler
npm run test:unit
npm run lint
npx tsc --noEmit
npm run build
npm run catalog:manifest
git diff --check
git status --short --branch
```

Expected: every command succeeds; review manifest has at least 200 records; no unapproved candidate enters storefront generation; existing user changes remain unstaged; final review has zero open Critical/Important findings.
