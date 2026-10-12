# Task 1 Brief: Generated Products in Local Bag

## Global constraints

- Do not modify strict catalog import, crawler candidates, review manifest, or Shopify state.
- Use no Shopify IDs, payment provider, API, deploy, or external write.
- A generated record has exactly one internal default selection; do not claim supplier variants.
- Quantity limits are exactly: 3 for Fountain Pens, Leather Accessories, Gift Sets; 6 for Desk Accessories; 12 for Inks, Ballpoint & Rollerball Pens, Paper, Refills & Converters.
- New UI is English and contains no preview/test wording.
- Preserve unrelated user changes and stage only task-owned files.

## Files

- Modify: `scripts/catalog/generate-local-preview.mjs`
- Modify: `scripts/catalog/generate-local-preview.test.mjs`
- Modify: `src/data/catalog.preview.generated.ts`
- Modify: `src/commerce/catalog/queries.ts`
- Modify: `src/commerce/cart/domain.ts`
- Modify: `src/commerce/cart/domain.test.ts`
- Modify: `src/components/home-page.tsx`
- Modify: `tests/unit/home-page-preview.test.ts`

## Required behavior

1. Use TDD: first add a failing generator test that a Fountain Pen record emits one `localVariantId`, `inventoryLimit: 3`, and `stockStatus: "low-stock"`, and that Ink emits `inventoryLimit: 12`, `stockStatus: "in-stock"`. Run the focused generator test and capture RED.
2. The generated local product type must include one local default selection identifier, `inventoryLimit`, and `stockStatus`. Use a deterministic ID derived from source and product ID and no Shopify GID. Preserve the existing `priceKind: "estimated"`, fields, safe-copy checks, category cap, and non-strict-pipeline isolation. Regenerate and verify GREEN.
3. Write a failing cart domain test: resolve a generated local selection, add it exactly to its per-selection limit, then add one more and assert the result is non-ok and leaves state unchanged. Run it RED.
4. Extend only the cart resolver boundary in `src/commerce/catalog/queries.ts` to resolve either an audited `ProductVariant` or the local generated default selection. Do not change `findProductByHandle`, product-detail behavior, or coerce generated records into `Product`. Ensure the cart-resolved product provides the fields used by cart drawer (`id`, `title`, `image`) and its variant has `id`, `title`, empty options, price/currency, available, a local SKU label, and a max quantity.
5. Update cart domain's add, set-quantity, hydrate, and projection behavior to respect the resolved selection maximum. Existing catalog variants retain their previous 99 quantity maximum. Keep the existing mixed-currency behavior unless tests prove it regresses.
6. Write a failing home-page source test proving the generated product card includes its `stockStatus` chip and calls `addVariant(product.localVariantId, trigger)` from a normal `Add to bag` button. Run it RED.
7. Update only `LocalPreviewProductCard` with a standard stock chip and an enabled `Add to bag` button. It may retain the external source link but must not use local product-detail routing. Use the existing cart `addVariant` with the product's internal default selection. Do not show a supplier variant, fake SKU, or product inventory count in the card.
8. Focused tests GREEN. Then run `npm run catalog:preview-local`, `npm run test:unit`, `npm run lint`, `npx tsc --noEmit`. Self-review with a regression test before any correction. Stage and commit only listed task-owned files (including regenerated module) as `feat: add generated products to local bag`.

## Report contract

Write `.superpowers/sdd/local-bag-task-1-report.md` with status, files changed, RED evidence, GREEN commands/results, commit, self-review, concerns. Return only status, commit, test summary, concerns.
