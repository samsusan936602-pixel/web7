# Task 5 Report: Storefront and Shopify Draft Outputs

## Result

- Generated `src/data/catalog.generated.ts` from the validated normalized catalog.
- Card image is the first approved image; displayed price is the lowest available variant price; default variant is the first available variant.
- Shopify product GIDs remain `null`; the generated default variant ID is the local normalized variant ID, not a guessed Shopify GID.
- Generated `output/shopify-products.csv` with one row per variant and additional product-image rows.
- Every CSV row is `Published=FALSE` and `Status=draft`.
- `Image Src` and `Variant Image` use the exact publicly fetchable supplier-authorized Drive source URLs recorded in the validated normalized catalog.
- The Shopify CSV contains only recognized import columns. Internal category `Desk Writing` is emitted as product `Type` and a tag; `Product Category` remains blank until a real Shopify taxonomy mapping is approved.
- Recorded the remaining merchant approval/import/publication gate in `output/shopify-products.review-blockers.txt`.
- Replaced the manually maintained storefront catalog with re-exports from the generated module.

## Verification

- Deterministic two-pass SHA-256 comparison: PASS. Before and after hashes were identical:
  - `src/data/catalog.generated.ts`: `6C93B5E29BE5BE9F8F36232833F8D00B39CCE9224DA17C63C1B184B23C251905`
  - `output/shopify-products.csv`: `7D60DAF50498CC98AE871DA50E8FB08879D82D87C7AB05A576B116A5876AB02B`
- Required `git diff --exit-code -- src/data/catalog.generated.ts output/shopify-products.csv`: PASS, exit `0`, no output after the second generation pass.
- `node --test scripts/catalog/generate-storefront.test.mjs scripts/catalog/generate-shopify-csv.test.mjs`: PASS (4/4).
- `node scripts/catalog/validate-catalog.mjs`: PASS (1 product, 2 variants, 5 images, 0 validation errors).
- `node scripts/catalog/validate-images.mjs`: PASS (5 images, no missing provenance, duplicate hashes, or images below 1600 px).
- `npx tsc --noEmit`: PASS.
- `npm run lint`: PASS.
- `npm run build`: production compilation completed successfully; standalone `npx tsc --noEmit` is the recorded type-check gate.
- The kit CTA now selects a matching kit, then any Gift Set, then the first generated product, and disables itself for an empty catalog; it no longer dereferences `products[6]`.

## Review gate

The CSV is structurally prepared as an unpublished draft and contains authorized public image source URLs. Merchant approval is still required before importing it into Shopify, and publication remains prohibited without explicit approval.
