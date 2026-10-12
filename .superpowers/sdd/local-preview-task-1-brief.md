# Task 1 Brief: Isolated Local Catalog Preview

## Global constraints

- Do not modify `data/catalog/normalized/products.json`, `src/data/catalog.generated.ts`, the strict importer, crawler candidates, or the review manifest.
- Select only a title, canonical product URL, eligible local image with longest edge at least 1600px, non-negative price, and non-empty currency as already recorded in the manifest.
- Use a closed, deterministic title-keyword mapping for a preview-only category; unmatched records are omitted.
- Cap each existing storefront category at 20; do not pad categories.
- Every preview card displays exactly `Local preview — source facts may be incomplete.` and provides no add-to-bag, product-detail, stock, shipping, checkout, rights, or authorization claim.
- UI text is English. Do not import, publish, deploy, or interact with Shopify.
- Preserve existing user changes and stage only task-owned files.

## Files

- Create: `scripts/catalog/generate-local-preview.mjs`
- Create: `scripts/catalog/generate-local-preview.test.mjs`
- Create: `src/data/catalog.preview.generated.ts`
- Modify: `package.json`
- Modify: `src/components/home-page.tsx`
- Modify: `tests/unit/home-page-preview.test.ts`
- Generate: `public/products/local-preview/`

## Interfaces

The generator exports `generateLocalPreview({ root, manifestPath, outputPath, publicPath, cap })` and produces `LocalPreviewProduct` records with `id`, `category`, `title`, `vendor`, `price`, `currency`, `image`, `imageAlt`, and `sourceProductUrl`.

The home page consumes `previewProducts` and renders them only through a preview-specific card.

## Required steps

1. Use TDD. First write generator tests for a deterministic source-fact-complete selection and category cap, plus rejection of incomplete, low-resolution, or unmatched candidates. Run the focused test and capture genuine RED before implementation.
2. Implement a minimal generator. `PREVIEW_NOTICE` equals `Local preview — source facts may be incomplete.`. Closed ordered rules are: Fountain Pens `/\\bfountain pen\\b/i`; Inks `/\\bink\\b/i`; Ballpoint & Rollerball Pens `/\\b(ballpoint|rollerball)\\b/i`; Paper `/\\b(notebook|journal|paper)\\b/i`; Desk Accessories `/\\b(inkwell|pen stand|desk)\\b/i`; Leather Accessories `/\\bleather\\b/i`; Refills & Converters `/\\b(refill|converter)\\b/i`; Gift Sets `/\\b(gift set|pen set)\\b/i`.
3. Read only the current review manifest. Require exact recorded title, source URL, price, currency, and an `eligible` image with max(width,height) at least 1600. Resolve candidate media only below the revision directory; reject traversal, missing files, and non-regular files. Sort `[category, source, id]`, cap each category, copy one image to `public/products/local-preview/<source>/<id><extension>`, and generate `src/data/catalog.preview.generated.ts`. Add `catalog:preview-local` script.
4. Rerun focused generator tests and obtain GREEN.
5. Before home-page implementation, write a failing unit test proving the preview notice renders and preview data cannot receive an add-to-bag control. Follow the existing `tests/unit/*.test.ts` runner conventions; do not introduce a browser test framework.
6. Add `LocalPreviewProductCard` to `src/components/home-page.tsx`. It renders local image, title, recorded vendor/price, category, exact notice, and `View source` with `target="_blank" rel="noreferrer"`. It must not call cart code and must not call `ProductCard`. Active-category filtering and result count include audited and preview products.
7. Rerun focused tests. Then run `npm run catalog:preview-local`, `npm run test:unit`, `npm run lint`, and `npx tsc --noEmit`.
8. Self-review for source-fact gate completeness, safe local file copying, isolation from strict imports/products, cap determinism, exact notice, no transaction affordance, and preserving unrelated changes. Add a regression test before any self-review bug fix.
9. Stage and commit only the listed task-owned files plus generated preview media. Commit message: `feat: render local catalog preview`.

## Report contract

Write `.superpowers/sdd/local-preview-task-1-report.md` with status (`DONE`, `DONE_WITH_CONCERNS`, `NEEDS_CONTEXT`, or `BLOCKED`), files changed, RED evidence, GREEN commands/results, commit hash, self-review, and concerns. Return only status, commit, one-line test summary, and concerns.
