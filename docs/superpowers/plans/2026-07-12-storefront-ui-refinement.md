# SLOW PAPER Storefront UI Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the truthful one-product storefront feel intentionally curated and materially improve mobile purchasing clarity without changing catalog facts, Shopify boundaries, or the “Letters After Midnight” design system.

**Architecture:** Preserve the existing components and behavior contracts, adding state-aware layout modifiers and responsive CSS rather than creating a second storefront. Visual changes are verified against the current `output/playwright/p0/` screenshots at identical states and viewports, with existing behavior/accessibility tests retained.

**Tech Stack:** Next.js 16, React 19, TypeScript 6, existing CSS/Motion/Phosphor stack, Node tests, Playwright Chromium screenshots; Firefox/WebKit only when local executables exist.

## Global Constraints

- The approved catalog remains exactly one Malibu Blush parent, two variants, five authorized local images, USD $22.00; Fine unavailable and Medium available.
- Do not add products, reviews, ratings, inventory quantities, prices, shipping/return promises, payment capability, newsletter collection, authorization claims, Shopify IDs, Shopify mutations, deployment, or publication.
- Preserve the existing fonts, palette, radii, dark editorial style, local cart behavior, structured data truth, and exact five category names.
- Do not introduce a replacement laptop/editorial image without recorded permission. Use typography and existing theme primitives instead.
- Existing product-card fixture and six-track alignment tests remain valid for multi-card layouts; fixtures never enter production.
- Use existing current screenshots as before evidence; capture after evidence at 390×844, 768×1024, 1024×768, and 1440×1000.
- Every task follows RED → verified failure → minimal GREEN → regression → independent spec/code review. Critical and Important findings block the next task.
- Stage only exact task files; preserve unrelated user-owned untracked files.

---

### Task 1: Intentional One-Product Featured Catalog

**Files:**
- Modify: `src/components/home-page.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`
- Modify: `tests/catalog-layout.spec.ts`
- Create: `tests/ui-refinement.spec.ts`

**Interfaces:** Preserve exported `ProductCard` props. Add a catalog-container state such as `data-product-count` or `featured-single` derived from `filteredProducts.length`.

- [ ] Write RED browser assertions that Desk Writing with one real product uses a featured two-region layout at 1440/1024, has no large empty four-column remainder, keeps media/title links and Add as siblings, and collapses to one readable column at 390.
- [ ] Add a fixture regression proving four adversarial cards still use the existing aligned grid with region tops within 2px.
- [ ] Run focused RED and record the old narrow first-cell geometry.
- [ ] Implement a conditional one-product layout using existing ProductCard facts/assets; do not duplicate product markup or edit catalog data.
- [ ] Verify focused tests, all catalog layout/lifecycle tests, existing P0 purchase path, tsc, and lint.
- [ ] Commit `feat: feature the single catalog product` and independently review layout semantics, alignment, and truthful data.

---

### Task 2: Truthful Newsletter and Typography-Led Editorial Section

**Files:**
- Modify: `src/components/home-page.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`
- Modify: `tests/ui-refinement.spec.ts`
- Modify: `tests/catalog-layout.spec.ts` (replace the obsolete image-required assertion that contradicts the approved typography-led section)

- [ ] Write RED assertions that no email input or active-looking Join button is rendered, the exact status `The midnight list is not open yet.` is visible, and no submission/waitlist promise exists.
- [ ] Write RED visual/DOM assertions that the laptop image URL/alt is absent and the replacement section is typography-led and non-transactional.
- [ ] Remove the disabled form chrome; retain heading and brand copy in a clearly unavailable status panel.
- [ ] Remove the laptop image and rebuild the section using existing typography, borders, spacing, and theme colors only; do not create image/CSS illustration assets.
- [ ] Replace the old catalog-layout assertion requiring `#kits img` with an editorial/no-commerce assertion while preserving every product-card alignment and fixture-ownership check.
- [ ] Ensure general mobile descriptive copy is at least 14px where this task touches it, without globally brightening the palette.
- [ ] Run focused tests, P0 production-copy tests, screenshot capture, tsc, lint.
- [ ] Commit `refactor: clarify editorial preview states` and independently review truthfulness and visual consistency.

---

### Task 3: PDP Desktop and Mobile Refinement

**Files:**
- Modify: `src/components/product-detail.tsx`
- Modify: `src/app/products/[handle]/page.tsx` only if redundant header navigation is server-rendered there
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`
- Modify: `tests/ui-refinement.spec.ts`

- [ ] Write RED assertions for sticky desktop gallery, reduced title geometry, absence of duplicate `Back to catalog`, mobile 64–72px horizontal thumbnail rail, compact availability/SKU block, stacked mobile specification rows, and section separation.
- [ ] Preserve semantic Store/Desk Writing breadcrumb, gallery keyboard/swipe/zoom behavior, truthful variants, Add action, materials/specs/source notes, and JSON-LD.
- [ ] Implement sticky gallery only at desktop widths where it does not obscure content.
- [ ] Reduce title scale approximately 10–15% using responsive tokens; avoid hard-coded text-specific breakpoints.
- [ ] Convert mobile specifications to stacked rows and thumbnails to overflow-x auto with snap/visible focus.
- [ ] Run existing PDP/zoom/query/accessibility tests, new geometry tests, unit JSON-LD, build, tsc, lint.
- [ ] Commit `refactor: refine responsive product detail layout` and independently review desktop/mobile evidence.

---

### Task 4: Mobile Horizontal Category Dock

**Files:**
- Modify: `src/components/home-page.tsx` only if refs/selected-scroll behavior are required
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`
- Modify: `tests/ui-refinement.spec.ts`

- [ ] Write RED mobile tests for one horizontal row, overflow scrollability, ≥44px targets, exact categories/icons, selected oxblood state, keyboard reachability, and selected pill scrolling into view.
- [ ] Implement touch-scrollable pills up to 640px; desktop/tablet behavior stays unchanged.
- [ ] If selected-scroll behavior requires JS, use refs/effect scoped to mobile and respect reduced motion; otherwise rely on native focus scrolling.
- [ ] Verify all five category empty/real states, focus/scroll restoration, no horizontal document overflow, and responsive screenshots.
- [ ] Commit `refactor: streamline mobile category navigation` and independently review touch/keyboard behavior.

---

### Task 5: Shopping-Bag Visual Hierarchy

**Files:**
- Modify: `src/components/cart-drawer.tsx`
- Modify: `src/commerce/cart/cart-provider.tsx` only if backdrop close wiring is needed; existing focus contract must remain
- Modify: `src/app/globals.css`
- Modify: `tests/p0-purchase-path.spec.ts`
- Modify: `tests/ui-refinement.spec.ts`

- [ ] Write RED assertions for a non-focusable backdrop, drawer as active visual layer, reduced line density, SKU secondary/omitted, unmistakably disabled checkout, separate explanation, near-full-width mobile drawer, fixed header/footer and scrollable lines.
- [ ] Implement backdrop without closing on accidental drag; click-to-close is allowed only with tested focus restoration.
- [ ] Preserve role/dialog semantics, Tab containment, Escape, opener restoration, immediate focus after last-line removal/decrement, persistence, live announcements, quantities, and unavailable protection.
- [ ] Style the disabled checkout as secondary/unavailable rather than cream primary CTA.
- [ ] Run complete cart-focused browser/unit tests, visual states, tsc, lint.
- [ ] Commit `refactor: clarify shopping bag hierarchy` and independently review accessibility and responsive behavior.

---

### Task 6: Design QA, Cross-Viewport Regression, and Final Gate

**Files:**
- Modify: `tests/p0-visual.spec.ts`
- Modify: `tests/ui-refinement.spec.ts`
- Create: `docs/qa/2026-07-12-ui-refinement.md`
- Create/Modify: `design-qa.md`

- [ ] Capture current reference images from `output/playwright/p0/` into a named immutable before-evidence list; do not overwrite source references before comparison.
- [ ] Capture after states for home featured product, empty category, PDP top/info, newsletter/editorial section, empty/populated bag at four exact viewports.
- [ ] Create same-viewport comparison images or combined comparison inputs and inspect full views plus focused regions for typography, layout rhythm, tokens, image fidelity, copy, controls, and mobile overflow.
- [ ] Record P0/P1/P2 findings in `design-qa.md`; fix them through the appropriate prior task owner and repeat capture until `final result: passed`. P3 polish may remain documented.
- [ ] Run catalog 27 tests, validators 1/2/5, unit, lint, tsc, build, deterministic generators, unqualified installed-browser Playwright, explicit Chromium visual/full, audit, bundle/fixture scan.
- [ ] QA docs state Firefox/WebKit evidence limits, no WCAG overclaim, no Shopify/import/deployment, and exact screenshot paths.
- [ ] Commit `test: verify storefront UI refinement`, run final whole-branch independent review, fix all Critical/Important findings, and re-review until ready.
- [ ] Finish the branch without push, PR, deployment, Shopify import, or publication unless separately instructed.

---

## Self-Review

- Coverage: all seven approved design recommendations map to Tasks 1–6.
- Truth boundary: no new assets, commerce facts, or live capabilities are introduced.
- Type consistency: existing Product, cart, PDP, and category interfaces remain unchanged unless a task explicitly requires a presentation-only state.
- Visual verification: source and implementation use identical viewports/states; `design-qa.md` is a blocking gate.
- No placeholders or generic “polish later” steps remain.
