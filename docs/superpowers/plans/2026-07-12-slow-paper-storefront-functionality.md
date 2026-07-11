# SLOW PAPER P0 Storefront Functionality Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a truthful Malibu Blush product detail page, a variant-aware persistent local shopping bag, and designed states for all five catalog categories while keeping checkout disabled and Shopify untouched.

**Architecture:** Put catalog lookup and cart transitions in framework-independent TypeScript modules, expose them through a shared client cart provider, and let the home page and PDP consume that provider. Keep local IDs explicit and reserve all Shopify merchandise mapping for a future adapter that receives verified GIDs.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 6, Node 24 native TypeScript test stripping, Playwright 1.61, existing Motion/Phosphor/Next Image stack.

## Global Constraints

- The canonical product source remains `data/catalog/normalized/products.json`.
- Categories remain exactly `Letter Writing`, `Journaling`, `Planner`, `Desk Writing`, and `Gift Sets`.
- Current approved catalog truth remains one Malibu Blush parent, two variants, five images, USD $22.00; Fine is unavailable and Medium is available.
- Do not import, publish, deploy, create, or mutate any Shopify resource.
- Do not guess Product or Variant GIDs, and never map a local variant ID to Shopify `merchandiseId`.
- Do not fabricate products, inventory quantities, prices, compare-at prices, barcodes, reviews, ratings, shipping/return promises, payment capability, or authorization.
- Preserve the existing “Letters After Midnight” typography, palette, radii, spacing character, dark editorial style, and product-card alignment.
- No test fixture product or test-only route may remain in production `src`, generated catalog data, or production bundles.
- Existing user-owned untracked files stay untracked unless a task names the exact file as a required modification; stage only explicit task files.
- Every task uses RED → verify expected failure → minimal GREEN → regression/refactor → independent spec and code review. Critical and Important findings block the next task.

## File Structure

```text
src/commerce/catalog/queries.ts       pure product/variant lookup and resolution
src/commerce/cart/types.ts            explicit local cart contracts
src/commerce/cart/domain.ts           pure transitions, validation, subtotal projection
src/commerce/cart/storage.ts          versioned localStorage serialization boundary
src/commerce/cart/cart-provider.tsx   shared React state, hydration, actions, announcements
src/components/cart-drawer.tsx        accessible bag presentation
src/components/product-detail.tsx     gallery, variant state, add action
src/components/product-json-ld.tsx    truthful JSON-LD projection
src/app/products/[handle]/page.tsx    server route, metadata, static params, 404
tests/unit/*.test.ts                   native Node unit tests
tests/p0-purchase-path.spec.ts         browser behavior and accessibility assertions
tests/p0-visual.spec.ts                four-viewport screenshots and geometry
```

---

### Task 1: Catalog Query Boundary and Native TypeScript Test Harness

**Files:**
- Create: `src/commerce/catalog/queries.ts`
- Create: `tests/unit/catalog-queries.test.ts`
- Modify: `tsconfig.json`
- Modify: `package.json`

**Interfaces:**
- Produces: `findProductByHandle(handle): Product | undefined`
- Produces: `findProductById(productId): Product | undefined`
- Produces: `findVariantByLocalId(product, localVariantId): ProductVariant | undefined`
- Produces: `getDefaultAvailableVariant(product): ProductVariant | undefined`
- Produces: `resolveProductVariant(localVariantId): { product: Product; variant: ProductVariant } | undefined`

- [ ] **Step 1: Add the native TypeScript unit-test command.**

Add `"test:unit": "node --experimental-strip-types --test tests/unit/*.test.ts"` to `package.json`. Add `"allowImportingTsExtensions": true` to `compilerOptions` so unit tests can import explicit `.ts` paths without emitted JavaScript.

- [ ] **Step 2: Write the failing catalog query tests.**

Create `tests/unit/catalog-queries.test.ts` with assertions for the real handle, product ID, Fine/Medium IDs, unknown values, and the first available default:

```ts
import assert from "node:assert/strict";
import test from "node:test";
import {
  findProductByHandle,
  findProductById,
  findVariantByLocalId,
  getDefaultAvailableVariant,
  resolveProductVariant,
} from "../../src/commerce/catalog/queries.ts";

test("resolves only real catalog products and local variants", () => {
  const product = findProductByHandle("limited-edition-the-carousel-fountain-pen-malibu-blush");
  assert.equal(product?.id, "sp-dw-0001");
  assert.equal(findProductById("sp-dw-0001"), product);
  assert.equal(findProductByHandle("invented-product"), undefined);
  assert.equal(findVariantByLocalId(product!, "sp-dw-0001-f")?.available, false);
  assert.equal(findVariantByLocalId(product!, "sp-dw-0001-m")?.available, true);
  assert.equal(findVariantByLocalId(product!, "gid://shopify/ProductVariant/1"), undefined);
});

test("chooses the first available variant and never synthesizes a mapping", () => {
  const product = findProductById("sp-dw-0001")!;
  assert.equal(getDefaultAvailableVariant(product)?.id, "sp-dw-0001-m");
  assert.equal(resolveProductVariant("sp-dw-0001-m")?.product.id, product.id);
  assert.equal(resolveProductVariant("missing"), undefined);
});
```

- [ ] **Step 3: Run RED.**

Run: `npm run test:unit`

Expected: FAIL because `src/commerce/catalog/queries.ts` does not exist.

- [ ] **Step 4: Implement the minimal query module.**

Use the generated `products` array, optional `variants`, exact equality, and `variant.available`; do not parse or transform IDs.

- [ ] **Step 5: Verify GREEN and regression.**

Run: `npm run test:unit; npx tsc --noEmit; npm run lint`

Expected: all exit `0` and both unit tests pass.

- [ ] **Step 6: Commit and independently review Task 1.**

Stage only the four named files. Commit: `feat: add catalog query boundary`. Review must explicitly confirm no local-to-Shopify ID mapping and no new catalog facts.

---

### Task 2: Pure Variant-Aware Local Cart and Storage Adapter

**Files:**
- Create: `src/commerce/cart/types.ts`
- Create: `src/commerce/cart/domain.ts`
- Create: `src/commerce/cart/storage.ts`
- Create: `tests/unit/cart-domain.test.ts`
- Create: `tests/unit/cart-storage.test.ts`

**Interfaces:**
- Produces: `LOCAL_CART_VERSION = 1`, `MAX_LOCAL_LINE_QUANTITY = 99`, `EMPTY_LOCAL_CART`
- Produces: `LocalCartLine { productId; localVariantId; quantity }`
- Produces: `LocalCartState { version: 1; lines: LocalCartLine[] }`
- Produces: `addLocalVariant`, `setLocalQuantity`, `removeLocalVariant`, `clearLocalCart`, `hydrateLocalCart`, `projectLocalCart`
- Produces: storage key `slow-paper.local-cart.v1`, `readStoredCart`, `writeStoredCart`

- [ ] **Step 1: Write failing domain tests.**

Cover: Medium add/merge, Fine rejection, unknown rejection, quantity 1/99 acceptance, 0 removal, negative/non-integer/>99 rejection without mutation, explicit removal, clear, subtotal `$44.00` for two Medium units, and immutability of the prior state.

Use a discriminated result contract:

```ts
type CartMutationResult =
  | { ok: true; state: LocalCartState; message: string }
  | { ok: false; state: LocalCartState; reason: "unknown-variant" | "unavailable" | "invalid-quantity"; message: string };
```

- [ ] **Step 2: Write failing storage/hydration tests.**

Use an in-memory `StorageLike` fake. Assert missing/corrupt/unknown-version payloads return an empty cart; mixed valid and stale lines retain only the available Medium line; write serializes only `{version, lines}`.

- [ ] **Step 3: Run RED.**

Run: `npm run test:unit`

Expected: catalog tests pass; cart tests fail because modules do not exist.

- [ ] **Step 4: Implement minimal pure cart transitions.**

Resolve every mutation through `resolveProductVariant()`. Fine and unknown IDs return the prior state. Store product ID redundantly for auditability, but derive it from the resolved variant rather than accepting caller input.

- [ ] **Step 5: Implement storage boundary.**

`readStoredCart(storage)` and `writeStoredCart(storage, state)` accept injected `StorageLike`; no module-level `window` access is permitted. `hydrateLocalCart` filters stale, unavailable, duplicated, and invalid lines deterministically.

- [ ] **Step 6: Verify GREEN and regression.**

Run: `npm run test:unit; npx tsc --noEmit; npm run lint`

Expected: all tests pass with no warnings or errors.

- [ ] **Step 7: Commit and independently review Task 2.**

Commit: `feat: add reliable local cart domain`. Review must confirm variant identity, availability revalidation, quantity bounds, corruption recovery, and absence of Shopify merchandise IDs.

---

### Task 3: Shared Cart Provider and Accessible Drawer

**Files:**
- Create: `src/commerce/cart/cart-provider.tsx`
- Create: `src/components/cart-drawer.tsx`
- Modify: `src/app/layout.tsx`
- Modify: `src/components/home-page.tsx`
- Modify: `src/app/globals.css`
- Create: `tests/p0-purchase-path.spec.ts`

**Interfaces:**
- Consumes: Task 2 cart domain/storage.
- Produces: `useCart()` with `state`, resolved `items`, `count`, `subtotal`, `isOpen`, `announcement`, `openCart`, `closeCart`, `addVariant`, `setQuantity`, `removeVariant`, `clearCart`.
- Produces: `CartDrawer` mounted once inside `CartProvider`.

- [ ] **Step 1: Write RED browser tests for bag behavior.**

Add tests that clear storage, load `/`, open an empty bag, close with Escape and confirm trigger focus, add Medium from the real card, verify variant title/SKU/$22, increment to two/$44, decrement, remove, reload after add and verify persistence, and confirm checkout is disabled with local-preview copy.

- [ ] **Step 2: Run RED.**

Run: `npx playwright test tests/p0-purchase-path.spec.ts --project=chromium`

Expected: FAIL because the shared provider, variant line content, persistence, remove action, and focus behavior are absent. If no named projects exist yet, run without `--project` for this RED and add projects in Task 7.

- [ ] **Step 3: Implement provider and hydration.**

Initialize from `EMPTY_LOCAL_CART`; hydrate in an effect; persist only after hydration; expose actions that set the domain result state and update the live announcement. Do not call the Shopify adapter.

- [ ] **Step 4: Implement the drawer.**

Move drawer markup out of `HomePage`. Use `role="dialog"`, `aria-modal="true"`, a labelled heading, initial focus on close, Tab containment, Escape close, focus return, explicit Remove, and disabled checkout text `Checkout is not enabled in this local preview.`

- [ ] **Step 5: Connect the home card to its default available local variant.**

Replace product-level cart records with `addVariant(product.defaultVariantId)`. Preserve `ProductCard`’s public fixture interface by accepting `onAdd(product)` and resolving the default variant in the real `HomePage` callback.

- [ ] **Step 6: Verify GREEN and regression.**

Run: `npm run test:unit; npx playwright test tests/p0-purchase-path.spec.ts; npx playwright test tests/catalog-layout.spec.ts tests/catalog-fixture-lifecycle.spec.ts; npx tsc --noEmit; npm run lint`

Expected: new tests pass; existing 13 tests pass; temporary fixture route is absent afterward.

- [ ] **Step 7: Commit and independently review Task 3.**

Commit: `feat: add persistent local shopping bag`. Review must inspect hydration races, focus containment/return, stale variant defense, and misleading checkout/payment affordances.

---

### Task 4: Real Product Detail Page, Gallery, Variants, and JSON-LD

**Files:**
- Create: `src/app/products/[handle]/page.tsx`
- Create: `src/components/product-detail.tsx`
- Create: `src/components/product-json-ld.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`
- Create: `tests/unit/product-json-ld.test.ts`

**Interfaces:**
- Consumes: Task 1 lookups and Task 3 `useCart()`.
- Produces: static real-product routes and metadata.
- Produces: `buildProductJsonLd(product, origin)` as a pure, unit-tested projection.

- [ ] **Step 1: Write RED route and variant tests.**

Assert the real handle returns 200 and unknown handle returns 404; five thumbnails render; Medium is selected by default; Fine is disabled and described as unavailable; SKU is `SP-DW-0001-MALIBU-M`; selecting/navigating variants updates `?variant=sp-dw-0001-m`; an invalid or Fine URL parameter resolves to Medium without adding anything; add opens the bag with Medium.

- [ ] **Step 2: Write RED gallery accessibility tests.**

Assert thumbnail keyboard selection, ArrowLeft/ArrowRight image navigation, touch/pointer swipe to the next image, zoom dialog open/close, Tab containment, Escape, and focus restoration.

- [ ] **Step 3: Write RED JSON-LD unit tests.**

Assert two real offers with exact SKUs, USD 22, InStock/OutOfStock, vendor, five local image URLs, and absence of `aggregateRating`, `review`, `shippingDetails`, `hasMerchantReturnPolicy`, `gtin`, `inventoryLevel`, and compare-at data.

- [ ] **Step 4: Run RED.**

Run: `npm run test:unit; npx playwright test tests/p0-purchase-path.spec.ts`

Expected: new PDP and JSON-LD tests fail because route/components do not exist.

- [ ] **Step 5: Implement the server route.**

Use `generateStaticParams`, `generateMetadata`, exact handle lookup, and `notFound()`. Pass the real product to client presentation. Use the request-independent configured origin only for JSON-LD; default local build projection may use `https://example.invalid` only in unit tests, never rendered production output. In the route, render relative crawlable image URLs or a configured public origin without inventing a live domain.

- [ ] **Step 6: Implement gallery and variant client behavior.**

Use existing authorized `product.images`; no generated assets. Derive option buttons from `variant.options`, use local IDs in the URL, switch to `variant.imageId` when available, and keep Fine disabled with visible text. Implement dialog focus behavior without a new UI dependency.

- [ ] **Step 7: Implement truthful product facts and JSON-LD.**

Render catalog description, materials, all specifications, and the factual empty safety state as `No additional source warnings were recorded for this product.` Do not render rights evidence or supplier contract details publicly.

- [ ] **Step 8: Verify GREEN and regression.**

Run: `npm run test:unit; npx playwright test tests/p0-purchase-path.spec.ts; npx tsc --noEmit; npm run lint; npm run build`

Expected: all pass; route list includes only the real product handle and no test-only route.

- [ ] **Step 9: Commit and independently review Task 4.**

Commit: `feat: add truthful product detail page`. Review must compare every visible and structured fact to the normalized product, inspect URL/local-ID semantics, keyboard/dialog behavior, and absence of unsupported policy claims.

---

### Task 5: Product Card Navigation and Cross-Route Cart Continuity

**Files:**
- Modify: `src/components/home-page.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`
- Modify: `tests/catalog-layout.spec.ts` (replace the obsolete kit-fallback commerce assertion that contradicts this task)
- Modify: `tests/catalog-layout.spec.ts`

**Interfaces:**
- Consumes: PDP route and shared cart provider.
- Preserves: exported `ProductCard` and six-track card layout contract.

- [ ] **Step 1: Write RED navigation/continuity tests.**

Assert product image and title navigate to the exact handle, browser Back returns to the selected catalog area, adding from PDP survives navigation home, and the bag count/subtotal stay consistent.

- [ ] **Step 2: Strengthen alignment assertions.**

Keep existing fixture rendering through `ProductCard`; add link hit-target assertions without changing the fixture catalog or allowing it into production.

- [ ] **Step 3: Run RED.**

Run: `npx playwright test tests/p0-purchase-path.spec.ts tests/catalog-layout.spec.ts`

Expected: navigation tests fail because card media/title are not links.

- [ ] **Step 4: Implement semantic links without nesting the add button.**

Wrap media contents and title text in separate links to `/products/${product.handle}` or use one card link pattern that leaves the button outside the anchor. Keep stock chip, image sizing, title, price, description, options, and CTA in their existing tracks.

- [ ] **Step 5: Verify GREEN and alignment regression.**

Run: `npx playwright test tests/p0-purchase-path.spec.ts tests/catalog-layout.spec.ts tests/catalog-fixture-lifecycle.spec.ts; npx tsc --noEmit; npm run lint`

Expected: all pass; desktop top-position variance remains at most 2px.

- [ ] **Step 6: Commit and independently review Task 5.**

Commit: `feat: connect product cards to detail pages`. Review must confirm valid interactive nesting, visible focus, fixture isolation, and unchanged card alignment.

---

### Task 6: Truthful Category Empty States and Removal of Unsupported Kit Commerce

**Files:**
- Modify: `src/components/home-page.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`

**Interfaces:**
- Produces: category presentation map keyed by all five `ProductCategory` values.
- Preserves: exact category vocabulary and real Desk Writing product list.

- [ ] **Step 1: Write RED category tests.**

For each category assert the heading names that category, `aria-live` reports the truthful result count, Desk Writing contains exactly the real product, and the other four show `No approved products are listed in this category yet.` plus a `Browse Desk Writing` action. Assert no production page contains `Pen Pal Starter Kit`, `Journaling Starter Kit`, `Add kit to bag`, or invented kit-content strings.

- [ ] **Step 2: Run RED.**

Run: `npx playwright test tests/p0-purchase-path.spec.ts`

Expected: FAIL on blank categories, unchanged Desk Writing heading, and kit commerce claims.

- [ ] **Step 3: Implement category presentation and empty state.**

Use a complete `Record<ProductCategory, { heading: string; description: string }>` and render the empty state only when `filteredProducts.length === 0`. The browse action selects Desk Writing and returns focus/scroll context to the shop section.

- [ ] **Step 4: Rewrite kit module as non-transactional editorial guidance.**

Keep its existing layout and imagery, but rename it to writing-ritual guidance. Remove sellable kit names, package-content claims, price/add controls, and all Malibu fallback logic. Do not add a waitlist form or fake success state.

Replace the prior catalog-layout test that expects `Add kit to bag` to add Malibu with a non-commerce editorial assertion. Keep every product-card layout, fixture ownership, and fallback-alignment assertion unchanged.

- [ ] **Step 5: Verify GREEN and regression.**

Run: `npx playwright test tests/p0-purchase-path.spec.ts tests/catalog-layout.spec.ts tests/catalog-fixture-lifecycle.spec.ts; npx tsc --noEmit; npm run lint`

Expected: all pass; no blank category regions or unsupported kit commerce claims remain.

- [ ] **Step 6: Commit and independently review Task 6.**

Commit: `feat: add truthful category states`. Review must compare copy to the catalog, ensure zero implied future stock/date/waitlist claims, and verify the existing visual system is preserved.

---

### Task 7: Cross-Browser, Visual, Determinism, and Final Branch Gate

**Files:**
- Modify: `playwright.config.ts`
- Create: `tests/p0-visual.spec.ts`
- Create: `docs/qa/2026-07-12-p0-purchase-path.md`
- Create: `.superpowers/sdd/p0-final-review.md`

**Interfaces:**
- Consumes: all prior tasks.
- Produces: reproducible QA evidence, screenshots, and a final independent verdict.

- [ ] **Step 1: Write RED multi-browser and visual checks.**

Add Chromium and Firefox projects; add WebKit only if `npx playwright install --dry-run webkit` and an actual smoke launch show the local environment supports it without changing external state. `tests/p0-visual.spec.ts` captures home, PDP, zoom, empty category, empty bag, and populated bag at 390×844, 768×1024, 1024×768, and 1440×1000. Assert no document overflow, clipped primary action, overlapping drawer, or distorted product image.

- [ ] **Step 2: Run the new gate and diagnose any RED.**

Run: `npx playwright test tests/p0-visual.spec.ts`

Expected before final adjustments: tests may expose responsive/focus differences. For each failure, use systematic-debugging and add a regression assertion before changing production CSS or behavior.

- [ ] **Step 3: Fix only evidenced visual/cross-browser failures.**

Preserve fonts, colors, radii, and layout character. Do not redesign unrelated sections. Record each adjustment and its before/after screenshot in the QA report.

- [ ] **Step 4: Run catalog and output determinism.**

Run:

```powershell
node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/generate-storefront.test.mjs scripts/catalog/generate-shopify-csv.test.mjs
node scripts/catalog/validate-catalog.mjs
node scripts/catalog/validate-images.mjs
node scripts/catalog/generate-storefront.mjs
node scripts/catalog/generate-shopify-csv.mjs
node scripts/catalog/generate-storefront.mjs
node scripts/catalog/generate-shopify-csv.mjs
git diff --exit-code -- src/data/catalog.generated.ts output/shopify-products.csv
```

Expected: 27 tests pass; gate reports 1/2/5; second generation creates no diff.

- [ ] **Step 5: Run the full engineering gate.**

Run:

```powershell
npm run test:unit
npm run lint
npx tsc --noEmit
npm run build
npx playwright test
npm audit
```

Expected: all exit `0`; production route list includes `/products/[handle]` and no fixture route; audit reports 0 vulnerabilities.

- [ ] **Step 6: Verify production bundle isolation.**

Scan `.next/static/chunks` and route output for fixture headings, fixture SKUs, `catalog-layout-test-only`, and invented kit names. Expected matches: zero. Confirm `src/app/catalog-layout-test-only` is absent after tests.

- [ ] **Step 7: Record QA evidence.**

The QA document must list commands and exit codes, browser/project coverage, screenshot paths, keyboard/focus observations, known evidence limits, and the explicit statement that Shopify import/publication/checkout were not performed.

- [ ] **Step 8: Commit Task 7 and run final independent review.**

Commit: `test: verify P0 purchase path`. Generate a full branch review package from commit `04dbc8c` to HEAD, dispatch the final reviewer, fix all Critical/Important findings in one fix wave, rerun covering tests, and re-review until approved. Save the verdict to `.superpowers/sdd/p0-final-review.md`.

- [ ] **Step 9: Finish the development branch without publishing.**

Use `superpowers:finishing-a-development-branch`. Do not push, open a PR, deploy, import Shopify data, or publish without a new explicit user instruction.

---

## Plan Self-Review

- Spec coverage: every approved P0 requirement maps to Tasks 1–7; Shopify/payment/policy/analytics decisions remain deferred.
- Placeholder scan: the plan contains no TBD/TODO/“implement later” steps.
- Type consistency: `localVariantId` is used throughout local cart state; Shopify `merchandiseId` is intentionally absent.
- Review consistency: each task ends in a fresh task review; the branch ends in a broad independent review.
- Safety consistency: only named files are staged; fixture cleanup remains ownership-scoped; no catalog acquisition or external mutation is scheduled.
