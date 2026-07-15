# Local Bag and Order Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add generated catalog products to the browser-local bag and provide a local order-confirmation route.

**Architecture:** Generated local catalog records include a deterministic default cart selection. A shared cart-product query accepts catalog and local records, while the existing local cart enforces selection-specific limits. A client checkout route validates an order form and shows a browser-only confirmation.

**Tech Stack:** Next.js 16, React 19, TypeScript, Node test runner.

## Global Constraints

- Do not modify strict catalog import, crawler candidates, review manifest, or Shopify state.
- Use no Shopify IDs, payment provider, API, deploy, or external write.
- A generated record has exactly one internal default selection; do not claim supplier variants.
- Quantity limits are 3: Fountain Pens/Leather Accessories/Gift Sets; 6: Desk Accessories; 12: Inks/Ballpoint & Rollerball Pens/Paper/Refills & Converters.
- New UI is English and contains no preview/test wording.
- Order confirmation is browser-local only and cannot claim payment authorization, fulfillment, tax, shipping promise, or external order creation.
- Preserve unrelated user changes and stage only task-owned files.

---

### Task 1: Make generated products cart-selectable

**Files:**
- Modify: `scripts/catalog/generate-local-preview.mjs`
- Modify: `scripts/catalog/generate-local-preview.test.mjs`
- Modify: `src/data/catalog.preview.generated.ts`
- Modify: `src/commerce/catalog/queries.ts`
- Modify: `src/commerce/cart/domain.ts`
- Modify: `src/commerce/cart/domain.test.ts`
- Modify: `src/components/home-page.tsx`
- Modify: `tests/unit/home-page-preview.test.ts`

- [ ] Write a failing generator test proving a Fountain Pen emits one default local selection with a limit of 3 and an Ink emits a limit of 12. Run it RED.
- [ ] Add generated fields `localVariantId`, `inventoryLimit`, and `stockStatus`; map the closed categories to the exact limits in Global Constraints and derive `stockStatus` from the limit. Regenerate the local module and run the focused generator tests GREEN.
- [ ] Write a failing cart-domain test adding a generated selection at its limit then rejecting one extra unit with an `unavailable` result. Run it RED.
- [ ] Extend the catalog query return type so `resolveProductVariant` can resolve both audited `Product` variants and the one generated local selection without changing product-detail queries. Carry `maxQuantity` into the cart resolver and make `addLocalVariant`, `setLocalQuantity`, hydration, and projection reject or discard quantities over it. Run cart-domain tests GREEN.
- [ ] Write a failing source test proving `LocalPreviewProductCard` calls `addVariant(product.localVariantId)` and displays the generated stock label. Run it RED.
- [ ] Add the single-selection add-to-bag control and stock chip to `LocalPreviewProductCard`; retain the source link and do not use a local product-detail link. Run focused unit tests GREEN.
- [ ] Run `npm run catalog:preview-local`, `npm run test:unit`, `npm run lint`, and `npx tsc --noEmit`; commit only task-owned files as `feat: add generated products to local bag`.

### Task 2: Add a browser-local checkout and confirmation

**Files:**
- Create: `src/app/checkout/page.tsx`
- Create: `src/components/checkout-page.tsx`
- Create: `tests/unit/checkout-page.test.ts`
- Modify: `src/components/cart-drawer.tsx`
- Modify: `src/commerce/cart/cart-provider.tsx`
- Modify: `src/app/globals.css`

- [ ] Write a failing checkout-page test proving the form requires email, name, address, city, postal code, and country; an invalid submission does not clear the bag; a valid one renders an order confirmation and clears it. Run it RED.
- [ ] Add `completeLocalOrder()` to the cart provider. It returns an in-memory order snapshot with a local order number, captures current lines and subtotal, clears the persisted local bag, and makes no network request.
- [ ] Implement `/checkout` as a client checkout page. It renders contact, shipping address, shipping option, and payment-card-shaped fields; validates only required local form fields; calls `completeLocalOrder()` only after valid submit; then renders the snapshot confirmation. Do not accept or persist card details.
- [ ] Replace the disabled drawer checkout button with a `Link` to `/checkout`, using ordinary `Checkout` copy, and close the drawer on navigation.
- [ ] Add compact responsive styles for checkout form, order summary, validation errors, and confirmation. Run checkout focused tests GREEN.
- [ ] Run `npm run test:unit`, `npm run lint`, `npx tsc --noEmit`, and browser-render `/`, add a generated product, open the bag, navigate `/checkout`, submit required fields, and save `output/playwright/local-checkout.png`. Commit only task-owned files as `feat: add local checkout confirmation`.
