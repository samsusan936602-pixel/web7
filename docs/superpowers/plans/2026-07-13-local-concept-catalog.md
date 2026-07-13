# Local Concept Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (\`- [ ]\`) syntax for tracking.

**Goal:** Add an isolated, local-only concept catalog with at least 20 validated products in each of the eight existing categories, using only images with recorded commercial-reuse permission.

**Architecture:** Keep the audited normalized catalog and strict approved-candidate importer unchanged. Add a separate concept source register, media manifest, product dataset, validator, and deterministic generator; merge the generated concept products into the storefront only with an explicit \`local-concept\` status. The browser remains a preview with a local bag and no checkout.

**Tech Stack:** Node.js ESM scripts, JSON manifests, existing catalog validators/generator, TypeScript domain types, Next.js/React, Node test runner, Playwright, ESLint, TypeScript compiler.

## Global Constraints

- Public copy is English-only.
- The catalog contains at least 20 products in each existing category: Fountain Pens, Inks, Ballpoint & Rollerball Pens, Paper, Desk Accessories, Leather Accessories, Refills & Converters, and Gift Sets.
- Concept records use internal \`SP-LOCAL-...\` SKUs and store-set USD prices; no field may claim supplier pricing, supplier SKU, inventory, reviews, delivery, or checkout readiness.
- Use only images with an explicit commercial-reuse licence recorded beside the asset; reject ambiguous, watermarked, branded, duplicate, or undersized images.
- Existing audited data, approved candidates, importer journals, Shopify CSV, Shopify IDs, and Shopify APIs are out of scope and must remain untouched.
- Do not add a decorative variant picker. A product has one default selection unless its concept has a meaningful customer-facing choice.
- Every implementation task follows RED test, expected failure, minimal GREEN implementation, full relevant test run, and an intentional commit.

---

### Task 1: Isolated concept schema and validation contract

**Files:**
- Create: \`src/data/concept-catalog.schema.ts\`
- Create: \`scripts/catalog/concepts/validate-concepts.mjs\`
- Create: \`scripts/catalog/concepts/validate-concepts.test.mjs\`
- Create: \`data/catalog/concepts/sources.json\`
- Modify: \`src/commerce/domain/types.ts\`
- Test: \`tests/unit/concept-catalog.test.ts\`

**Interfaces:**
- \`validateConceptCatalog(catalog, imageManifest, { minimumPerCategory = 20 })\` returns \`{ errors, summary }\` and never mutates either input.
- \`ConceptProduct\` contains \`catalogStatus: "local-concept"\`, \`id\`, \`handle\`, \`title\`, \`category\`, \`vendor: "SLOW PAPER"\`, \`sourceProductUrl\`, \`sourceRetrievedAt\`, \`rightsNote\`, \`description\`, \`materials\`, \`safetyNotes\`, \`specifications\`, \`tags\`, \`images\`, and \`variants\`.
- \`ConceptImage\` contains \`sourceUrl\`, \`sourcePageUrl\`, \`licenseId\`, \`licenseUrl\`, optional \`creator\`, \`localPath\`, \`src\`, \`width\`, \`height\`, \`mimeType\`, \`sha256\`, \`alt\`, and \`visualReview: "passed"\`.

- [ ] **Step 1: Write failing tests.** Assert that a valid single concept record passes; a non-\`SP-LOCAL-\` SKU, missing licence URL, unsupported category, missing price, duplicate image hash, and fewer than 20 products in a category each produce a named validation error.
- [ ] **Step 2: Run the focused tests.** Run \`node --test scripts/catalog/concepts/validate-concepts.test.mjs tests/unit/concept-catalog.test.ts\`. Expect failure because the concept schema and validator do not exist.
- [ ] **Step 3: Implement the smallest contract.** Add the types and validator with the eight fixed categories, USD price requirement, safe handle/SKU rules, meaningful-option checks, image-manifest joins, and per-category count summary. Keep \`scripts/catalog/validate-catalog.mjs\` unchanged.
- [ ] **Step 4: Run focused and existing catalog tests.** Run \`node --test scripts/catalog/concepts/validate-concepts.test.mjs scripts/catalog/validate-catalog.test.mjs\`. Expect all tests to pass and the existing catalog validator to continue enforcing the audited catalog.
- [ ] **Step 5: Commit.** Run \`git add src/data/concept-catalog.schema.ts scripts/catalog/concepts/validate-concepts.mjs scripts/catalog/concepts/validate-concepts.test.mjs data/catalog/concepts/sources.json src/commerce/domain/types.ts tests/unit/concept-catalog.test.ts; git commit -m "feat: add isolated concept catalog validation"\`.

### Task 2: Licence-aware local media manifest

**Files:**
- Create: \`scripts/catalog/concepts/media.mjs\`
- Create: \`scripts/catalog/concepts/media.test.mjs\`
- Create: \`data/catalog/concepts/image-manifest.json\`
- Create: \`data/catalog/concepts/media/.gitkeep\`
- Modify: \`scripts/catalog/validate-images.mjs\`

**Interfaces:**
- \`isCommercialReuseLicense(record)\` returns a boolean and accepts only the explicit licence identifiers in \`data/catalog/concepts/sources.json\`.
- \`validateConceptMedia(manifest, { rootDir })\` returns \`{ errors, records }\` after checking local bytes, MIME, dimensions, SHA-256, source page, direct asset URL, licence URL, and visual-review status.
- \`downloadLicensedMedia(records, { fetchImpl, rootDir, delayMs })\` downloads only records already marked \`licenceChecked: true\`, writes under \`public/products/local-concepts/\`, and returns a manifest with computed hashes; it never writes to existing product folders.

- [ ] **Step 1: Write failing tests.** Cover a valid CC/explicit commercial-reuse record, an absent licence URL, ambiguous rights, a watermark flag, a duplicate hash, a too-small image, and an attempted destination outside \`public/products/local-concepts\`.
- [ ] **Step 2: Run the focused media tests.** Run \`node --test scripts/catalog/concepts/media.test.mjs\`. Expect failure because the media module does not exist.
- [ ] **Step 3: Implement the guarded media pipeline.** Add licence allowlist checks, verified byte reads, image metadata checks using the existing image utility, duplicate detection, safe path resolution, and serial fetching with a user agent and delay. Require a source-page URL and licence URL for every record.
- [ ] **Step 4: Run media and image validation.** Run \`node --test scripts/catalog/concepts/media.test.mjs scripts/catalog/validate-images.test.mjs\` and \`node scripts/catalog/validate-images.mjs --concepts\`. Expect both suites to pass without changing audited media.
- [ ] **Step 5: Commit.** Run \`git add scripts/catalog/concepts/media.mjs scripts/catalog/concepts/media.test.mjs data/catalog/concepts/image-manifest.json data/catalog/concepts/media/.gitkeep scripts/catalog/validate-images.mjs; git commit -m "feat: validate licensed concept media"\`.

### Task 3: Deterministic concept data generator

**Files:**
- Create: \`scripts/catalog/concepts/generate.mjs\`
- Create: \`scripts/catalog/concepts/generate.test.mjs\`
- Create: \`data/catalog/concepts/products.json\`
- Modify: \`scripts/catalog/generate-storefront.mjs\`
- Modify: \`package.json\`

**Interfaces:**
- \`buildConceptProducts(rawProducts, imageManifest)\` returns sorted, validated \`ConceptProduct[]\` with deterministic IDs, handles, internal SKUs, one default variant, and category-specific meaningful options.
- \`buildMergedStorefrontProducts(auditedProducts, conceptProducts)\` returns audited products followed by concepts and does not mutate either array.
- \`renderStorefrontModule(products)\` keeps the existing generated-module contract while emitting \`catalogStatus\` for concepts.

- [ ] **Step 1: Write failing tests.** Assert deterministic output across repeated runs, stable \`SP-LOCAL-\` SKU formatting, one default variant for single-option products, meaningful option axes for products with choices, and unchanged audited records in a merged output.
- [ ] **Step 2: Run the generator tests.** Run \`node --test scripts/catalog/concepts/generate.test.mjs scripts/catalog/generate-storefront.test.mjs\`. Expect failure because concept generation and merge support are absent.
- [ ] **Step 3: Implement the generator.** Read only \`data/catalog/concepts/products.json\` and the concept image manifest for concept input; preserve source evidence URLs as internal metadata; compute price and default variant from local records; sort by category then handle; merge with the existing normalized catalog without changing its values.
- [ ] **Step 4: Add the build command and run it.** Add \`catalog:generate-concepts\` and update the existing storefront generator to read both datasets. Run \`npm run catalog:generate-concepts\` and \`node scripts/catalog/generate-storefront.mjs\`; confirm the generated module is reproducible with \`git diff --exit-code\` after a second generation.
- [ ] **Step 5: Commit.** Run \`git add scripts/catalog/concepts/generate.mjs scripts/catalog/concepts/generate.test.mjs data/catalog/concepts/products.json scripts/catalog/generate-storefront.mjs package.json src/data/catalog.generated.ts; git commit -m "feat: generate local concept storefront catalog"\`.

### Task 4: Preview status and customer-facing selection copy

**Files:**
- Modify: \`src/commerce/domain/types.ts\`
- Modify: \`src/components/home-page.tsx\`
- Modify: \`src/components/product-detail.tsx\`
- Modify: \`src/components/cart-drawer.tsx\`
- Modify: \`src/app/globals.css\`
- Create: \`tests/unit/concept-preview-copy.test.ts\`
- Modify: \`tests/p0-purchase-path.spec.ts\`

**Interfaces:**
- \`Product.catalogStatus\` is \`"audited"\` or \`"local-concept"\`; audited data defaults to \`"audited"\` at generation time.
- Concept cards and detail pages show \`Local concept preview\`; they never show \`In stock\`, \`Few left\`, \`Preorder\`, or \`Sold out\` for concept records.
- The local bag continues to add and remove variants, but the visible checkout affordance remains disabled and says \`Preview only — checkout is not active\`.

- [ ] **Step 1: Write failing unit and browser assertions.** Assert status-specific copy, no stock language for concepts, category counts, variant labels, and disabled preview checkout. Run \`node --test --experimental-strip-types tests/unit/concept-preview-copy.test.ts\` and \`npx playwright test tests/p0-purchase-path.spec.ts\`; expect the new assertions to fail.
- [ ] **Step 2: Implement status-aware copy.** Add the discriminated status to generated products, update card/detail/bag labels and accessible names, preserve existing audited product behavior, and keep all UI text in English.
- [ ] **Step 3: Run focused UI checks.** Re-run the unit test and the purchase-path Playwright spec; expect all focused assertions to pass.
- [ ] **Step 4: Commit.** Run \`git add src/commerce/domain/types.ts src/components/home-page.tsx src/components/product-detail.tsx src/components/cart-drawer.tsx src/app/globals.css tests/unit/concept-preview-copy.test.ts tests/p0-purchase-path.spec.ts; git commit -m "feat: label concept catalog preview state"\`.

### Task 5: Curate and validate the first licensed source batch

**Files:**
- Modify: \`data/catalog/concepts/sources.json\`
- Modify: \`data/catalog/concepts/image-manifest.json\`
- Add only verified assets under: \`public/products/local-concepts/\`
- Create: \`docs/catalog/concept-media-review.md\`

**Interfaces:**
- Every source entry names its provider, licence identifier, licence URL, retrieval date, allowed host/path, and whether direct downloads are permitted.
- Every media record maps to exactly one concept handle and has a unique local filename and SHA-256.

- [ ] **Step 1: Select only sources whose published licence expressly permits commercial reuse.** Record source-page and licence-page URLs before downloading; do not use a product retailer, manufacturer, brand campaign, character, or collaboration image.
- [ ] **Step 2: Download a small batch for Fountain Pens and Inks.** Use the guarded downloader from Task 2, keeping one serial request per source host and rejecting any asset below 1600 px on its longest side, with a watermark, or without an explicit licence record.
- [ ] **Step 3: Visually review each asset.** Record reviewer decision, crop suitability, alt text, and any rejection reason in \`docs/catalog/concept-media-review.md\`.
- [ ] **Step 4: Run the media validator and inspect the diff.** Run \`node scripts/catalog/validate-images.mjs --concepts\`; confirm only the dedicated concept-media folder changed.
- [ ] **Step 5: Commit the verified batch.** Run \`git add data/catalog/concepts/sources.json data/catalog/concepts/image-manifest.json docs/catalog/concept-media-review.md public/products/local-concepts; git commit -m "data: add verified concept media batch"\`.

### Task 6: Build 20 valid products per category

**Files:**
- Modify: \`data/catalog/concepts/products.json\`
- Modify: \`data/catalog/concepts/image-manifest.json\`
- Add verified assets only under: \`public/products/local-concepts/\`
- Modify: \`docs/catalog/concept-media-review.md\`

**Interfaces:**
- The concept dataset contains at least 160 unique handles, exactly 20 or more records in every fixed category, and one manifest-backed image per record.
- Product titles, descriptions, specs, prices, and variants are original SLOW PAPER concept content and do not quote external source copy.

- [ ] **Step 1: Write the category-count fixture test.** Add a test that reads the concept dataset and image manifest, invokes \`validateConceptCatalog\`, and asserts every category count is at least 20 and every handle/image/SKU is unique. Run it before adding the records and observe the expected count failures.
- [ ] **Step 2: Add records in category batches.** Add 20 Fountain Pens and 20 Inks, then 20 Ballpoint & Rollerball Pens and 20 Paper, then 20 Desk Accessories and 20 Leather Accessories, then 20 Refills & Converters and 20 Gift Sets. Use meaningful options only where the record defines them; otherwise create one \`Default\` variant.
- [ ] **Step 3: Attach and review each licensed image.** Do not reuse an image hash across product records; preserve source page, licence URL, dimensions, hash, and alt text for each asset.
- [ ] **Step 4: Validate after each batch.** Run \`node scripts/catalog/concepts/validate-concepts.mjs data/catalog/concepts/products.json\` after each pair of categories; stop and fix the dataset when any record, image, price, SKU, option, or count error appears.
- [ ] **Step 5: Commit each category batch separately.** Use one intentional commit per batch with messages \`data: add fountain pen and ink concepts\`, \`data: add pen and paper concepts\`, \`data: add desk and leather concepts\`, and \`data: add refill and gift concepts\`.

### Task 7: Full generation, browser QA, and visual review

**Files:**
- Modify: \`docs/qa/2026-07-13-product-crawler.md\`
- Create: \`docs/qa/2026-07-13-local-concept-catalog.md\`
- Modify: generated files only through the generator

**Interfaces:**
- The final QA record reports category counts, concept image count, media licence checks, generated diff reproducibility, browser viewport results, and explicit non-deployment/non-Shopify checks.

- [ ] **Step 1: Run all catalog tests.** Run \`node --test scripts/catalog/concepts/*.test.mjs scripts/catalog/*.test.mjs tests/unit/*.test.ts\`; record the exact pass count.
- [ ] **Step 2: Run data and build gates.** Run \`node scripts/catalog/concepts/validate-concepts.mjs data/catalog/concepts/products.json\`, \`node scripts/catalog/validate-catalog.mjs\`, \`node scripts/catalog/validate-images.mjs\`, \`npm run lint\`, \`npx tsc --noEmit\`, and \`npm run build\`.
- [ ] **Step 3: Run deterministic and no-Shopify checks.** Generate twice and run \`git diff --exit-code\`; verify no Shopify command, API call, import, publish, or deployment command was run and no Shopify GID was added.
- [ ] **Step 4: Run Chromium browser tests.** Cover category counts, concept card status, product detail image/variant selection, local bag persistence, disabled checkout, English-only copy, desktop layout, tablet layout, and mobile reflow.
- [ ] **Step 5: Inspect screenshots and record findings.** Capture desktop and mobile home/category/detail/bag states, inspect for clipped labels, misleading stock language, broken image crops, and focus regressions, then write \`docs/qa/2026-07-13-local-concept-catalog.md\`.
- [ ] **Step 6: Commit QA evidence.** Run \`git add docs/qa/2026-07-13-local-concept-catalog.md docs/qa/2026-07-13-product-crawler.md src/data/catalog.generated.ts; git commit -m "test: verify local concept catalog preview"\`.

## Final verification command set

\`\`\`powershell
node --test scripts/catalog/concepts/*.test.mjs scripts/catalog/*.test.mjs tests/unit/*.test.ts
node scripts/catalog/concepts/validate-concepts.mjs data/catalog/concepts/products.json
node scripts/catalog/validate-catalog.mjs
node scripts/catalog/validate-images.mjs
npm run lint
npx tsc --noEmit
npm run build
npx playwright test
npm audit --omit=dev
\`\`\`

Completion requires all commands to pass, the category summary to show at
least 20 products in every category, concept media to have valid licence
evidence, and the working tree to show no Shopify import, deployment, or
unrelated user-file changes.
