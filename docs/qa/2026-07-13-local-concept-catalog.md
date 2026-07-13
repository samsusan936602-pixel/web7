# Local Concept Catalog QA

**Date:** 2026-07-13

**Branch:** `codex/slow-paper-crawler`

**Scope:** Local-only SLOW PAPER concept catalog, licensed media, meaningful variants, responsive storefront, and preview shopping bag.

## Catalog evidence

- The isolated authoring dataset contains 160 concepts: exactly 20 in each of the eight storefront categories.
- The merged storefront contains 161 products: 160 local concepts plus the existing audited Malibu Blush fountain pen. Fountain Pens therefore shows 21 storefront cards; every other category shows 20.
- The concept generator emits 320 selectable variants with 320 unique `SP-LOCAL-*` internal SKUs.
- Titles, descriptions, specifications, variant labels, prices, and visible storefront copy are English-only SLOW PAPER concept content.
- Concept cards and product pages say `Local concept preview`; they do not claim inventory, supplier pricing, reviews, delivery, authorization, or checkout readiness.

## Media evidence

- 160 concept images fully decode and have a longest side of at least 1600 px.
- Every image has a source page, direct asset URL, retrieval date, creator where published, licence URL, SHA-256 digest, descriptive alt text, and passed visual-review record.
- Accepted licences are limited to CC0 1.0 and CC BY-SA 4.0 in this dataset.
- Duplicate hashes: 0. Missing licence records: 0. Below-resolution assets: 0.
- Source asset hosts are limited to `images.metmuseum.org` and `upload.wikimedia.org`.
- Audited-media orphan checks explicitly exclude only `public/products/local-concepts`; a regression test proves that orphan assets elsewhere under `public/products` are still rejected.

## Deterministic generation

Two consecutive concept and storefront generations produced no scoped Git diff.

- `data/catalog/concepts/generated-products.json`: `9167B798F13061E128D30290D2E5BA01DA48092248D29A647FFB94940ED410DB`
- `src/data/catalog.generated.ts`: `E971A594C676AF3AF236EC4A4118B699C71017C7F3741AA526D31EC3764EFE36`
- Added Shopify GIDs: 0.

## Browser and visual review

Playwright Chromium passed 70/70 tests. Coverage includes category counts, concept status, meaningful option selection, local bag persistence, disabled checkout, focus trapping and restoration, English policy copy, image loading, desktop/tablet/mobile reflow, and horizontal-overflow checks.

Manually inspected evidence:

- `output/playwright/local-concept-batch/desktop-gift-sets.png`
- `output/playwright/local-concept-batch/desktop-refill-pdp.png`
- `output/playwright/local-concept-batch/desktop-gift-pdp.png`
- `output/playwright/local-concept-batch/mobile-refill-pdp.png`
- `output/playwright/local-concept-batch/mobile-gift-pdp.png`

The inspected states have readable English labels, intact image crops, selectable variants, visible preview boundaries, and no horizontal clipping. A black full-page capture encountered while reusing a page was isolated as a capture artifact; fresh independent pages produced the inspected mobile screenshots above.

## Final gates

- Catalog, concept, and unit tests: 89/89 passed.
- Concept authoring CLI: 160 products; 20 per category.
- Audited catalog validator: 1 product, 2 variants, 5 images.
- Audited image validator: 1 product, 5 images, no provenance or resolution errors.
- Concept image validator: 160 images, no missing licences, duplicate hashes, or sub-1600 px assets.
- ESLint: passed.
- TypeScript: passed.
- Production build: passed; 173 static/SSG routes generated.
- Playwright Chromium: 70/70 passed.
- Production dependency audit: 0 vulnerabilities.

Known non-blocking environment notices are Next.js worktree root inference caused by multiple lockfiles and Node's existing typeless-package warnings for TypeScript unit tests. Storefront fonts are bundled locally under their OFL licences, so production builds do not depend on Google Fonts network access.

## Non-operation confirmation

No Shopify Admin or Storefront API call, import, publish, deployment, payment activation, checkout activation, inventory mutation, or guessed Shopify GID was used. The result remains a local preview catalog and local shopping bag only.
