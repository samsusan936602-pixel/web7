# Task 5 Report: Storefront and Shopify Draft Outputs

## Result

- Generated `src/data/catalog.generated.ts` from the validated normalized catalog.
- Card image is the first approved image; displayed price is the lowest available variant price; default variant is the first available variant.
- Shopify product GIDs remain `null`; the generated default variant ID is the local normalized variant ID, not a guessed Shopify GID.
- Generated `output/shopify-products.csv` with one row per variant and additional product-image rows.
- Every CSV row is `Published=FALSE` and `Status=draft`.
- Local image paths are retained only in review columns. `Image Src` and `Variant Image` remain empty because Shopify requires public URLs.
- Recorded that import blocker in `output/shopify-products.review-blockers.txt`; no public URL was invented.
- Replaced the manually maintained storefront catalog with re-exports from the generated module.

## Verification

- Deterministic two-pass SHA-256 comparison: PASS for generated TypeScript, CSV, and blocker report.
- `node --test scripts/catalog/generate-storefront.test.mjs scripts/catalog/generate-shopify-csv.test.mjs`: PASS (4/4).
- `node scripts/catalog/validate-catalog.mjs`: PASS (1 product, 2 variants, 5 images, 0 validation errors).
- `node scripts/catalog/validate-images.mjs`: PASS (5 images, no missing provenance, duplicate hashes, or images below 1600 px).
- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS.

## Review blocker

The CSV is structurally prepared as an unpublished draft, but product and variant images will not import until the approved local assets are hosted at stable public URLs and those URLs are written to Shopify's `Image Src` / `Variant Image` columns. The current CSV intentionally does not claim local filesystem paths are fetchable by Shopify.
