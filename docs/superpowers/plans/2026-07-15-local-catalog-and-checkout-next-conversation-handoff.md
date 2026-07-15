# SLOW PAPER Local Catalog and Checkout — Next Conversation Handoff

## Start here

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

Branch: `codex/slow-paper-crawler`

Read this document completely before making changes. Then inspect `git status --short` and preserve every pre-existing tracked or untracked change. Do not reset, clean, checkout, restore, or bulk-stage the worktree.

## Current state

The storefront renders a separate local catalog layer generated from existing crawler candidates. It now has **142 generated product cards** across **8 storefront category tabs** (the new tabs are Stickers & Stamps and Washi Tape; Refills & Converters and Gift Sets were removed). Per-category cap is 40. `Paper` is now populated via genuine sketchbook/swatchbook keyword matches (not padding).

Generated products use locally copied candidate images under `public/products/local-preview/` (274 files, ~102 MB), a title-keyword category rule, one internal default cart selection, category-based quantity limits, and deterministic estimated display prices. The deterministic sort order is `compareProducts = category, source, id`. Detail pages exist at `/products/local/[source]/[id]/` (two-segment path, to avoid the old `local-${source}-${id}` hyphen ambiguity). The strict normalized catalog, crawler candidates, review manifest, local importer, and Shopify boundary remain separate and unchanged.

The generated products are integrated into the browser-local bag. The local checkout route `/checkout` collects required contact/delivery fields, creates a browser-only order snapshot, clears the local bag, and renders an order confirmation. It does not use Shopify, a payment provider, network requests, payment-card collection, external orders, fulfillment, taxes, or shipping promises.

A known silent bug was fixed: the cart's `aria-live` announcement region was inside the `if (!isOpen) return null` guard, so mixed-currency rejection messages (made while the drawer is closed, e.g. from a product page Add to bag) were never announced. The region now renders outside the guard and is always in the DOM.

## Latest commits

- `c1797de fix: announce cart rejections while the drawer is closed`
- `aa8fe17 feat: add generated product detail pages`
- `e0536f1 feat: decouple storefront category tabs`
- `b99a5d7 feat: expand generated catalog to 142 products`
- `eae42b4 docs: hand off local catalog continuation`
- `61ce464 feat: add local checkout confirmation`
- `427633f feat: add generated products to local bag`
- `cc6d94c fix: anchor local preview media`
- `df51ef1 fix: contain local preview media`
- `49bb4f3 feat: render local catalog preview`
- `9a11ba4 docs: plan local bag and order flow`

Earlier strict crawler/import work is also on this branch. Do not re-run its completed 160-image or 3,613-image audits unless a task specifically changes their validation boundary.

## Verified evidence

- Task 1 (`b99a5d7`): generator 11/11; unit 36/36; lint/TypeScript passed. 142 records; 274 committed images (~102 MB).
- Task 2 (`e0536f1`): storefront-categories 3/3; unit 39/39; lint/TypeScript passed.
- Task 3 (`aa8fe17`): `local-product-detail` 3 + `home-page-preview` 1 pass; unit 42/42; generator 12/12; lint/TypeScript passed. Detail route + component + card links; 42-file image churn.
- Task 4 (`c1797de`): new `cart-drawer` test 1/1; unit 43/43; lint passed.
- Browser flow was validated at `http://127.0.0.1:3000`: 8 tabs correct (incl. Stickers & Stamps=13, Paper=5); detail page renders, gallery thumbnails switch, Add to bag opens drawer; no preview/test/source wording hits.

Saved screenshots (untracked; never stage unless explicitly requested):

- `output/playwright/local-catalog-home-tabs.png`
- `output/playwright/local-product-detail.png`
- `output/playwright/local-product-detail-bag.png`
- `output/playwright/local-checkout.png`

> Note: `package.json` has no `tsc` script. Use `npm run lint` and `npm run test:unit` as the primary gates; `npx tsc --noEmit` is available for ad-hoc typechecking.

## Review status and required next action

The local-catalog media safety and local-bag task received independent review (see `.superpowers/sdd/local-bag-task-1-report.md`). The final anchor-junction review is clean. The generated `local-${source}-${id}` selection identifier ambiguity was resolved by moving generated-product detail routing to a two-segment path `/products/local/[source]/[id]/` (commit `aa8fe17`).

`61ce464` (checkout) and the four subsequent commits (`b99a5d7`, `e0536f1`, `aa8fe17`, `c1797de`) have not yet received independent task reviews. The next worker must review them before adding new feature work:
- Read `.superpowers/sdd/local-order-task-2-report.md`, inspect `git diff 427633f..61ce464`, and confirm checkout stays browser-local only, card data is not collected, invalid submission does not clear the cart, the drawer closes on checkout navigation, English copy contains no preview/test wording, and only the task-owned files were committed.
- For the catalog-expansion/detail/tabs commits, confirm: 142 records, 8 tabs, detail pages render, no source links/descriptions/preview wording on detail pages, and only task-owned files were committed.
- For `c1797de`, confirm the `aria-live` region is outside the closed-drawer guard and mixed-currency rejections announce while the drawer is closed.

## Important files

- Generator: `scripts/catalog/generate-local-preview.mjs`
- Generator tests: `scripts/catalog/generate-local-preview.test.mjs`
- Generated dataset: `src/data/catalog.preview.generated.ts`
- Storefront category tabs (decoupled from strict `categories`): `src/commerce/catalog/storefront-categories.ts`
- Home catalog cards: `src/components/home-page.tsx`
- Generated product detail route: `src/app/products/local/[source]/[id]/page.tsx`
- Generated product detail component: `src/components/local-product-detail.tsx`
- Cart resolver: `src/commerce/catalog/queries.ts`
- Cart rules: `src/commerce/cart/domain.ts`
- Cart provider/local order completion: `src/commerce/cart/cart-provider.tsx`
- Drawer (aria-live region, mixed-currency announce fix): `src/components/cart-drawer.tsx`
- Checkout route: `src/app/checkout/page.tsx`
- Checkout component: `src/components/checkout-page.tsx`
- Unit tests: `tests/unit/checkout-page.test.ts`, `tests/unit/home-page-preview.test.ts`, `tests/unit/local-product-detail.test.ts`, `tests/unit/storefront-categories.test.ts`, `tests/unit/cart-drawer.test.ts`
- Bag/order plan: `docs/superpowers/plans/2026-07-15-local-bag-and-order.md`
- Task reports: `.superpowers/sdd/local-bag-task-1-report.md`, `.superpowers/sdd/local-order-task-2-report.md`

## Binding boundaries

- Never import, publish, deploy, or modify Shopify without new explicit user approval.
- Do not guess Shopify GIDs or state that data came from Shopify.
- Do not change the strict catalog importer to admit generated local-catalog records.
- Do not invent external payment, payment authorization, customer accounts, supplier variants, fulfillment, taxes, delivery promises, or external order records.
- Keep UI English.
- User asked for formal storefront presentation without preview/test wording. Existing factual unavailability/checkout-local behavior must not be disguised as an external paid order.
- Generated detail pages must NOT show source descriptions or source links. `Paper` is populated only via genuine sketchbook/swatchbook keyword match, never padded.
- The 8 storefront tabs are fixed: keep Stickers & Stamps and Washi Tape; do not reintroduce Refills & Converters or Gift Sets.
- Preserve all existing user dirt. The known tracked edits include `.superpowers/sdd/task-2-report.md`, `.superpowers/sdd/task-5-brief.md`, `.superpowers/sdd/task-6-brief.md`, and `next-env.d.ts`; there are many known untracked `.superpowers/sdd` artifacts, `.playwright-cli/`, `data/catalog/duplicate-groups.json`, `test-results/`, and `tsconfig.tsbuildinfo`.
- Never bulk-stage `public`, `.superpowers`, `output`, `test-results`, or untracked artifacts. Stage exact task-owned paths only.

## Suggested continuation sequence

1. Independently review `61ce464` and the four catalog-expansion commits (`b99a5d7`, `e0536f1`, `aa8fe17`, `c1797de`); resolve only Critical/Important findings.
2. Render `/`, open a generated product detail page, add to bag, and verify the mixed-currency rejection announces while the drawer is closed.
3. If requested, improve visual design or prepare real commerce integration only after the user supplies authoritative products, variants, inventory, pricing/currency, payments, taxes, shipping, and fulfillment configuration.

## Copyable new-conversation prompt

Use the companion prompt file: `docs/superpowers/prompts/2026-07-15-slow-paper-local-catalog-continuation.md`.
