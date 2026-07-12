# Multi-source Product Crawler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a controlled, resumable Ferris Wheel Press catalog crawler with a generic allowlisted-page fallback, revision-specific human approval, and transactional local storefront import.

**Architecture:** Node ESM modules under `scripts/catalog/crawler/` separate source policy, fetching, extraction, normalization, media inspection, candidate persistence, review, and import. Live crawl output stays under ignored `data/catalog/candidates/`; only an explicit approval artifact can feed the existing normalized catalog and storefront generator. Deterministic fixtures test all parsing and policy behavior without depending on a live merchant.

**Tech Stack:** Node.js built-in test runner and Fetch API, Cheerio for deterministic HTML parsing, Sharp for image inspection, existing Next.js/TypeScript catalog and Playwright suites.

## Global Constraints

- Crawl only explicitly allowlisted hosts and same-host paths; evaluate robots before discovery.
- First live source is Ferris Wheel Press own-brand products; exclude licensed collaborations and third-party IP.
- Never infer absent SKU, price, currency, inventory, specifications, variants, rights, or Shopify IDs.
- Never remove watermarks, upscale images, invoke Shopify APIs, deploy, or publish.
- Candidate data and media remain isolated until the user approves named candidate revisions.
- Production categories are `Fountain Pens`, `Inks`, `Ballpoint & Rollerball Pens`, `Paper`, `Desk Accessories`, `Leather Accessories`, `Refills & Converters`, and `Gift Sets`.
- Accept only source-evidenced non-negative prices with explicit currency; perform no implicit conversion.
- Every task uses RED → GREEN → REFACTOR and receives an independent requirements/code-quality review before the next task.
- Stage and commit only files named by the current task. Preserve all unrelated tracked and untracked user changes.

---

## File map

- `scripts/catalog/crawler/source-registry.mjs`: allowlist, source configuration, path and redirect policy.
- `scripts/catalog/crawler/robots.mjs`: deterministic robots parsing and path decisions.
- `scripts/catalog/crawler/fetcher.mjs`: throttled HTTP requests, bounded retries, and response limits.
- `scripts/catalog/crawler/discover.mjs`: collection pagination and canonical product URL discovery.
- `scripts/catalog/crawler/extract-generic.mjs`: JSON-LD, embedded JSON, and conservative DOM evidence extraction.
- `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`: source-specific discovery, normalization, category mapping, and licensing rules.
- `scripts/catalog/crawler/media.mjs`: safe image download, hashing, dimensions, format, and eligibility.
- `scripts/catalog/crawler/candidate-store.mjs`: deterministic revision records and checkpoints.
- `scripts/catalog/crawler/review.mjs`: review manifest and revision-specific approval validation.
- `scripts/catalog/crawler/import-local.mjs`: validated, transactional normalized-catalog/media import and rollback.
- `scripts/catalog/crawler/cli.mjs`: separate crawl, manifest, and import commands.
- `scripts/catalog/crawler/fixtures/`: saved HTML, JSON, robots, and image fixtures.
- `scripts/catalog/crawler/*.test.mjs`: colocated behavior tests.
- `data/catalog/crawler-sources.json`: versioned allowlist without credentials.
- `.gitignore`: candidate output, checkpoints, and approval working files.
- `src/data/catalog.schema.ts`, `scripts/catalog/validate-catalog.mjs`, `scripts/catalog/generate-storefront.mjs`: expanded taxonomy, currency, and price rules.
- `package.json`, `package-lock.json`: root scripts and Cheerio development dependency.

### Task 1: Source allowlist and robots gate

**Files:**
- Create: `data/catalog/crawler-sources.json`
- Create: `scripts/catalog/crawler/source-registry.mjs`
- Create: `scripts/catalog/crawler/robots.mjs`
- Test: `scripts/catalog/crawler/source-registry.test.mjs`
- Test: `scripts/catalog/crawler/robots.test.mjs`

**Interfaces:**
- Produces: `loadSourceRegistry(path)`, `resolveAllowedUrl(rawUrl, source)`, and `isRobotsAllowed(text, userAgent, pathname)`.
- Consumers: Tasks 2 and 9.

- [ ] **Step 1: Write failing allowlist tests** proving the Ferris collection is accepted, an unknown host is rejected, HTTP is normalized to HTTPS only for the configured host, credentials/fragments are rejected, and cross-host redirects are rejected.

```js
assert.equal(resolveAllowedUrl("https://ferriswheelpress.com/collections/all", source).hostname, "ferriswheelpress.com");
assert.throws(() => resolveAllowedUrl("https://example.com/products/a", source), /host is not allowlisted/);
assert.throws(() => resolveAllowedUrl("https://user:pass@ferriswheelpress.com/products/a", source), /credentials/);
```

- [ ] **Step 2: Run RED tests** with `node --test scripts/catalog/crawler/source-registry.test.mjs`; expect module-not-found failure.
- [ ] **Step 3: Implement the registry and exact initial configuration** with host `ferriswheelpress.com`, collection `/collections/all`, product prefix `/products/`, delay `750`, concurrency `1`, and generic fallback enabled.
- [ ] **Step 4: Run the allowlist tests** and expect all PASS.
- [ ] **Step 5: Write failing robots tests** for longest matching rule, `Allow` overriding a shorter `Disallow`, wildcard user-agent fallback, and `/products/` denial.
- [ ] **Step 6: Run RED robots tests**, implement the minimal robots parser, then rerun both test files and expect PASS.
- [ ] **Step 7: Independently review** exact-host enforcement, redirect handling, path boundaries, and absence of secrets; fix through a new failing test if behavior changes.
- [ ] **Step 8: Commit only Task 1 files** with `git commit -m "feat: gate crawler sources and robots"`.

### Task 2: Throttled fetcher, discovery, and resume checkpoint

**Files:**
- Create: `scripts/catalog/crawler/fetcher.mjs`
- Create: `scripts/catalog/crawler/discover.mjs`
- Create: `scripts/catalog/crawler/fetcher.test.mjs`
- Create: `scripts/catalog/crawler/discover.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/collection-page-1.html`
- Create: `scripts/catalog/crawler/fixtures/collection-page-2.html`

**Interfaces:**
- Consumes: `resolveAllowedUrl` and `isRobotsAllowed` from Task 1.
- Produces: `createFetcher({fetchImpl, delayMs, maxAttempts, maxBytes, sleep})` and `discoverProductUrls({source, fetchPage, checkpoint})`.

- [ ] **Step 1: Write failing fetcher tests** for one active request, minimum delay, retry of 429/503 using bounded backoff, no retry of 404, timeout abort, response-size limit, and disallowed redirect.
- [ ] **Step 2: Run `node --test scripts/catalog/crawler/fetcher.test.mjs`** and verify failure because `createFetcher` is absent.
- [ ] **Step 3: Implement the smallest queued fetcher** with three attempts, injected clock/sleep for deterministic tests, `AbortController`, and byte-limited body reading.
- [ ] **Step 4: Run fetcher tests** and expect PASS.
- [ ] **Step 5: Write failing discovery tests** using two fixtures to prove canonical deduplication, same-host filtering, next-page traversal, collection-loop termination, and checkpoint resume.
- [ ] **Step 6: Run RED discovery tests**, implement discovery, and rerun both files until PASS.
- [ ] **Step 7: Independently review** retry amplification, pagination loops, deterministic ordering, and checkpoint ownership.
- [ ] **Step 8: Commit Task 2 files** with `git commit -m "feat: add resumable catalog discovery"`.

### Task 3: Generic public-evidence extractor

**Files:**
- Create: `scripts/catalog/crawler/extract-generic.mjs`
- Create: `scripts/catalog/crawler/extract-generic.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/product-jsonld.html`
- Create: `scripts/catalog/crawler/fixtures/product-variants.html`
- Create: `scripts/catalog/crawler/fixtures/product-conflict.html`
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Produces: `extractGenericProduct(html, pageUrl)` returning `{fields, variants, images, evidence, warnings}` without defaults for missing facts.
- Consumers: Task 4.

- [ ] **Step 1: Install Cheerio as a development dependency** with `npm install --save-dev cheerio`; do not modify crawler behavior in this step.
- [ ] **Step 2: Write failing tests** proving JSON-LD Product/Offer extraction, embedded Shopify-style variant extraction, protocol-relative image normalization, highest-width source selection, and preservation of missing SKU as `null`.

```js
assert.equal(result.variants[0].supplierSku, null);
assert.equal(result.fields.currency.value, "USD");
assert.match(result.evidence.price.selector, /application\/ld\+json/);
```

- [ ] **Step 3: Run `node --test scripts/catalog/crawler/extract-generic.test.mjs`** and verify the expected missing-export failure.
- [ ] **Step 4: Implement JSON-LD and embedded JSON extraction** with evidence paths and no prose synthesis.
- [ ] **Step 5: Rerun tests** and expect PASS.
- [ ] **Step 6: Add failing conflict tests** proving disagreeing prices/currencies create warnings and no resolved price.
- [ ] **Step 7: Implement conflict resolution**, rerun tests, and run `npm audit`; expect tests PASS and zero high/critical vulnerabilities.
- [ ] **Step 8: Independently review** script-data parsing, unsafe URL schemes, fact provenance, and null handling.
- [ ] **Step 9: Commit Task 3 files** with `git commit -m "feat: extract public product evidence"`.

### Task 4: Ferris Wheel Press adapter, taxonomy, and IP exclusion

**Files:**
- Create: `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`
- Create: `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/fwp-own-brand-product.html`
- Create: `scripts/catalog/crawler/fixtures/fwp-licensed-product.html`
- Create: `scripts/catalog/crawler/fixtures/fwp-unmapped-product.html`

**Interfaces:**
- Consumes: `extractGenericProduct(html, pageUrl)`.
- Produces: `parseFerrisWheelPressProduct({html, pageUrl, retrievedAt})` and `classifyFerrisProduct(evidence)`.

- [ ] **Step 1: Write failing adapter tests** for all eight approved categories, variant option matrices, public SKU preservation, explicit currency, availability evidence, original images, and supplier product identity.
- [ ] **Step 2: Run the adapter test** and verify RED due to missing module.
- [ ] **Step 3: Implement the minimal adapter and deterministic type map**; unmapped types return `needs-input` rather than a guessed category.
- [ ] **Step 4: Rerun tests** and expect category/variant tests PASS.
- [ ] **Step 5: Add failing exclusion tests** for Harry Potter, Batman, Lord of the Rings, collaboration vendor/title/tag signals, and an own-brand control.
- [ ] **Step 6: Implement auditable exclusion reasons**, rerun tests, and expect licensed cases `blocked` while the control remains reviewable.
- [ ] **Step 7: Independently review** false-positive exclusion risk, exact evidence capture, taxonomy accuracy, and no invented specification text.
- [ ] **Step 8: Commit Task 4 files** with `git commit -m "feat: adapt Ferris Wheel Press products"`.

### Task 5: Candidate image acquisition and quality evidence

**Files:**
- Create: `scripts/catalog/crawler/media.mjs`
- Create: `scripts/catalog/crawler/media.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/media/clear-product.jpg`
- Create: `scripts/catalog/crawler/fixtures/media/tiny-product.jpg`
- Modify: `scripts/catalog/package.json`
- Modify: `scripts/catalog/package-lock.json`

**Interfaces:**
- Produces: `downloadCandidateImage({url, destination, fetchImpl, minWidth, minHeight})` returning MIME, bytes, dimensions, SHA-256, and warnings.
- Consumers: Tasks 6 and 9.

- [ ] **Step 1: Write failing image tests** for decode, MIME sniffing, 1600px longest-edge minimum, SHA-256 deduplication, maximum bytes, non-image rejection, partial-file cleanup, and no upscaling/transformation.
- [ ] **Step 2: Run `node --test scripts/catalog/crawler/media.test.mjs`** and verify RED due to the missing export.
- [ ] **Step 3: Implement streaming download to a temporary candidate file**, inspect with Sharp, hash original bytes, atomically rename valid files, and retain low-resolution files only as blocked evidence.
- [ ] **Step 4: Run image tests** and expect PASS with no leftover temporary files.
- [ ] **Step 5: Add a failing test** proving different URLs with the same hash share evidence but never overwrite an already reviewed production asset.
- [ ] **Step 6: Implement candidate-only deduplication**, rerun tests, and expect PASS.
- [ ] **Step 7: Independently review** path traversal, content-length trust, decompression/resource limits, watermark non-removal, and candidate/production separation.
- [ ] **Step 8: Commit Task 5 files** with `git commit -m "feat: inspect candidate product images"`.

### Task 6: Deterministic candidate store and review manifest

**Files:**
- Create: `scripts/catalog/crawler/candidate-store.mjs`
- Create: `scripts/catalog/crawler/review.mjs`
- Create: `scripts/catalog/crawler/candidate-store.test.mjs`
- Create: `scripts/catalog/crawler/review.test.mjs`
- Modify: `.gitignore`

**Interfaces:**
- Produces: `writeCandidateRevision(candidate, root)`, `buildReviewManifest(records)`, `validateApproval(manifest, approval)`.
- Consumers: Tasks 7 and 9.

- [ ] **Step 1: Write failing store tests** for canonical identity, stable revision hashes, idempotent reruns, changed-source revisions, atomic writes, and resume after interruption.
- [ ] **Step 2: Run RED store tests**, implement candidate persistence under `data/catalog/candidates/`, ignore generated candidates/checkpoints, and rerun until PASS.
- [ ] **Step 3: Write failing manifest tests** for `reviewable`, `needs-input`, and `blocked`, with source evidence and change summaries.
- [ ] **Step 4: Implement deterministic JSON and Markdown manifests**, rerun tests, and expect PASS.
- [ ] **Step 5: Write failing approval tests** proving missing, stale, blocked, unknown, and modified revisions cannot import.

```js
assert.throws(() => validateApproval(manifestV2, approvalForV1), /stale candidate revision/);
```

- [ ] **Step 6: Implement revision-specific approval validation** and rerun all Task 6 tests.
- [ ] **Step 7: Independently review** approval replay, canonicalization stability, accidental Git inclusion, and preservation of evidence.
- [ ] **Step 8: Commit Task 6 files** with `git commit -m "feat: gate candidate product approval"`.

### Task 7: Expanded storefront taxonomy and truthful pricing

**Files:**
- Modify: `src/data/catalog.schema.ts`
- Modify: `src/commerce/domain/types.ts`
- Modify: `scripts/catalog/validate-catalog.mjs`
- Modify: `scripts/catalog/validate-catalog.test.mjs`
- Modify: `scripts/catalog/generate-storefront.mjs`
- Modify: `scripts/catalog/generate-storefront.test.mjs`
- Modify: `src/data/catalog.generated.ts`
- Modify: `tests/p0-purchase-path.spec.ts`
- Modify: `tests/catalog-layout.spec.ts`
- Modify: `tests/ui-refinement.spec.ts`

**Interfaces:**
- Produces: the eight-category `ProductCategory`, explicit product/variant currency, and non-negative source-evidenced price validation.
- Consumers: Task 8 and the storefront.

- [ ] **Step 1: Write failing validator tests** accepting USD 180, rejecting negative/NaN prices, requiring ISO currency, and rejecting obsolete/unmapped categories.
- [ ] **Step 2: Run `node --test scripts/catalog/validate-catalog.test.mjs`** and verify RED against the existing USD 59.99 ceiling/category set.
- [ ] **Step 3: Update schema and validator minimally**, preserving the current product as `Fountain Pens` and its USD price.
- [ ] **Step 4: Run validator tests** and expect PASS.
- [ ] **Step 5: Write failing generator/UI tests** proving currency reaches storefront data and every empty category remains truthful.
- [ ] **Step 6: Update generator, types, generated fixture, and category copy**, then rerun catalog unit/browser tests.
- [ ] **Step 7: Independently review** money formatting, cart subtotal currency, category navigation/reflow, and backward compatibility of stored cart lines.
- [ ] **Step 8: Commit Task 7 files** with `git commit -m "feat: expand truthful catalog taxonomy"`.

### Task 8: Transactional approved local importer

**Files:**
- Create: `scripts/catalog/crawler/import-local.mjs`
- Create: `scripts/catalog/crawler/import-local.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/approved-candidate.json`

**Interfaces:**
- Consumes: `validateApproval`, approved candidate revisions, existing `validateCatalog`, and `buildStorefrontProducts`.
- Produces: `importApprovedCandidates({approvalPath, candidateRoot, catalogPath, publicRoot, runValidation})`.

- [ ] **Step 1: Write failing importer tests** proving only named revisions import, local IDs never masquerade as supplier SKU/GID, original candidate media is copied without transformation, and duplicate identities are rejected.
- [ ] **Step 2: Run RED importer tests**, implement import into a temporary transaction tree, and rerun until the happy path passes.
- [ ] **Step 3: Add failing rollback tests** for catalog validation failure, missing media, generator failure, and interrupted replacement.
- [ ] **Step 4: Implement backup/atomic replacement/restore**, rerun tests, and prove byte-for-byte preservation of the prior catalog/assets after failure.
- [ ] **Step 5: Add a dry-run test** proving it emits a change summary without writing production files.
- [ ] **Step 6: Implement dry-run and rerun the full importer suite**.
- [ ] **Step 7: Independently review** transaction boundaries, Windows rename behavior, path traversal, approval scope, and absence of Shopify calls.
- [ ] **Step 8: Commit Task 8 files** with `git commit -m "feat: import approved candidates locally"`.

### Task 9: CLI orchestration and first controlled draft crawl

**Files:**
- Create: `scripts/catalog/crawler/cli.mjs`
- Create: `scripts/catalog/crawler/cli.test.mjs`
- Modify: `package.json`
- Create: `docs/catalog/product-crawler.md`

**Interfaces:**
- Consumes: Tasks 1–8.
- Produces: `npm run catalog:crawl -- --source ferris-wheel-press`, `npm run catalog:manifest`, and `npm run catalog:import -- --approval <path> [--dry-run]`.

- [ ] **Step 1: Write failing CLI tests** proving commands are separate, crawl cannot import, import requires an approval path, unknown sources fail closed, and `--dry-run` writes no production data.
- [ ] **Step 2: Run RED CLI tests**, implement argument parsing/orchestration without shell interpolation, and rerun until PASS.
- [ ] **Step 3: Document exact commands, output locations, rate limits, review fields, failure recovery, and explicit Shopify non-operation**.
- [ ] **Step 4: Run deterministic crawler tests** with `node --test scripts/catalog/crawler/*.test.mjs scripts/catalog/crawler/adapters/*.test.mjs`; expect all PASS.
- [ ] **Step 5: Run the live robots and one-product smoke check** against Ferris Wheel Press, record request count/status only, and stop if robots or source policy denies access.
- [ ] **Step 6: Run the first full draft crawl** at concurrency 1 and 750ms minimum delay; generate candidate output and review manifest only.
- [ ] **Step 7: Audit the manifest** for licensed exclusions, missing facts, duplicate IDs/SKUs, currencies, image sizes, and suspicious volume. Do not create an approval artifact.
- [ ] **Step 8: Independently review** CLI safety, live request behavior, manifest truthfulness, and proof that normalized catalog/production media/Shopify were unchanged.
- [ ] **Step 9: Commit code and documentation only** with `git commit -m "feat: orchestrate controlled product crawl"`; do not commit generated candidates, downloaded images, checkpoints, or approvals.

### Task 10: Full regression and user review handoff

**Files:**
- Create: `docs/qa/2026-07-13-product-crawler.md`
- Modify only if a failing regression first receives a focused test and fix.

**Interfaces:**
- Produces: reproducible QA evidence and the candidate review manifest location; no approval or import.

- [ ] **Step 1: Run crawler and catalog tests**: `node --test scripts/catalog/*.test.mjs scripts/catalog/crawler/*.test.mjs scripts/catalog/crawler/adapters/*.test.mjs`.
- [ ] **Step 2: Run catalog generation and validation in check-safe order** using the existing project commands; confirm the current one-product production catalog remains unchanged before approval.
- [ ] **Step 3: Run `npm run test:unit`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, and `npm audit`**; record exact exit codes.
- [ ] **Step 4: Run `npx playwright test --project=chromium`** and record pass/fail counts; do not claim Firefox/WebKit coverage when unavailable.
- [ ] **Step 5: Perform browser and visual checks** for current homepage, empty categories, real PDP, bag, and responsive breakpoints to prove the crawler work caused no storefront regression.
- [ ] **Step 6: Write the QA record** including live crawl date, source, request controls, candidate counts by status, blocked licensed count, missing-data warnings, and unchanged Shopify/publication state.
- [ ] **Step 7: Request final independent review** of spec compliance and code quality; address every valid issue through TDD and rerun affected gates.
- [ ] **Step 8: Commit only the QA record and any reviewed fixes** with `git commit -m "test: verify product crawler pipeline"`.
- [ ] **Step 9: Present the generated review manifest to the user** and wait. No local product import occurs until the user approves named candidate revisions.

## Final verification checklist

- [ ] Every production behavior was preceded by a failing focused test.
- [ ] All deterministic crawler tests pass without live-network dependency.
- [ ] Live requests stayed within the configured host, paths, concurrency, delay, retry, timeout, and robots policy.
- [ ] Licensed/third-party-IP products are blocked with recorded reasons.
- [ ] Missing fields remain empty; no facts, rights, IDs, or image quality were invented.
- [ ] Candidate and approval working files remain untracked/ignored.
- [ ] The existing production catalog and Shopify state are unchanged before user approval.
- [ ] Full catalog, unit, lint, type, build, audit, Chromium, and visual gates pass.
- [ ] The user receives the candidate review manifest before any local import.
