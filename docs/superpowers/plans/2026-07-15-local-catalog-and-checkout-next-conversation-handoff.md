# SLOW PAPER Local Catalog and Checkout — Next Conversation Handoff

## Start here

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

Branch: `codex/slow-paper-crawler`

Read this document completely before making changes. Then inspect `git status --short` and preserve every pre-existing tracked or untracked change. Do not reset, clean, checkout, restore, or bulk-stage the worktree.

## Current state

The storefront now renders a separate local catalog layer generated from existing crawler candidates. It has 72 generated product cards across the existing categories; `Paper` remains empty because there is no matching candidate and must not be padded.

Generated products use locally copied candidate images under `public/products/local-preview/`, a title-keyword category rule, one internal default cart selection, category-based quantity limits, and deterministic estimated display prices. The strict normalized catalog, crawler candidates, review manifest, local importer, and Shopify boundary remain separate and unchanged.

The generated products are integrated into the browser-local bag. The local checkout route `/checkout` collects required contact/delivery fields, creates a browser-only order snapshot, clears the local bag, and renders an order confirmation. It does not use Shopify, a payment provider, network requests, payment-card collection, external orders, fulfillment, taxes, or shipping promises.

## Latest commits

- `61ce464 feat: add local checkout confirmation`
- `427633f feat: add generated products to local bag`
- `cc6d94c fix: anchor local preview media`
- `df51ef1 fix: contain local preview media`
- `49bb4f3 feat: render local catalog preview`
- `9a11ba4 docs: plan local bag and order flow`

Earlier strict crawler/import work is also on this branch. Do not re-run its completed 160-image or 3,613-image audits unless a task specifically changes their validation boundary.

## Verified evidence

- Preview generator: 72 records generated.
- Preview safe-copy tests: 6/6, including real Windows intermediate-media and revisions-directory junction escape regressions.
- Local bag task: generator 7/7; generated-cart limit 1/1; unit suite 33/33; lint and TypeScript passed.
- Checkout task: unit suite 36/36; lint, `npx tsc --noEmit`, and `git diff --check` passed.
- Browser flow was validated at `http://127.0.0.1:3000`: add generated product, open bag, navigate checkout, invalid-required-field validation keeps the bag, valid submission confirms a local order and clears the bag.

Saved screenshots (untracked; never stage unless explicitly requested):

- `output/playwright/local-catalog-home-current.png`
- `output/playwright/local-checkout.png`

## Review status and required next action

The local-catalog media safety and local-bag task received independent review. The final anchor-junction review is clean. Local bag review had no Critical or Important findings; it recorded these Minor items:

1. Commit `427633f` includes `.superpowers/sdd/local-bag-task-1-report.md` despite the brief saying only task code/tests should be staged. Do not remove it with a destructive command; only amend it if the user requests history cleanup.
2. The report omitted its commit hash.
3. The generated `local-${source}-${id}` selection identifier is theoretically ambiguous if both source and ID contain hyphens. Current 72 records have no collision. Fix only with a test-first, compatibility-aware migration if a future task needs it.

`61ce464` (checkout) has not yet received an independent task review. The next worker must review it before adding new feature work. Read `.superpowers/sdd/local-order-task-2-report.md`, inspect `git diff 427633f..61ce464`, and check that completion is browser-local only, card data is not collected, invalid submission does not clear the cart, the drawer closes on checkout navigation, English copy contains no preview/test wording, and only the nine task-owned files were committed.

## Important files

- Generator: `scripts/catalog/generate-local-preview.mjs`
- Generated dataset: `src/data/catalog.preview.generated.ts`
- Home catalog cards: `src/components/home-page.tsx`
- Cart resolver: `src/commerce/catalog/queries.ts`
- Cart rules: `src/commerce/cart/domain.ts`
- Cart provider/local order completion: `src/commerce/cart/cart-provider.tsx`
- Drawer: `src/components/cart-drawer.tsx`
- Checkout route: `src/app/checkout/page.tsx`
- Checkout component: `src/components/checkout-page.tsx`
- Checkout tests: `tests/unit/checkout-page.test.ts`
- Bag/order plan: `docs/superpowers/plans/2026-07-15-local-bag-and-order.md`
- Task reports: `.superpowers/sdd/local-bag-task-1-report.md`, `.superpowers/sdd/local-order-task-2-report.md`

## Binding boundaries

- Never import, publish, deploy, or modify Shopify without new explicit user approval.
- Do not guess Shopify GIDs or state that data came from Shopify.
- Do not change the strict catalog importer to admit generated local-catalog records.
- Do not invent external payment, payment authorization, customer accounts, supplier variants, fulfillment, taxes, delivery promises, or external order records.
- Keep UI English.
- User asked for formal storefront presentation without preview/test wording. Existing factual unavailability/checkout-local behavior must not be disguised as an external paid order.
- Preserve all existing user dirt. The known tracked edits include `.superpowers/sdd/task-2-report.md`, `.superpowers/sdd/task-5-brief.md`, `.superpowers/sdd/task-6-brief.md`, and `next-env.d.ts`; there are many known untracked `.superpowers/sdd` artifacts, `.playwright-cli/`, `data/catalog/duplicate-groups.json`, `test-results/`, and `tsconfig.tsbuildinfo`.
- Never bulk-stage `public`, `.superpowers`, `output`, `test-results`, or untracked artifacts. Stage exact task-owned paths only.

## Suggested continuation sequence

1. Review `61ce464` independently and resolve only Critical/Important findings.
2. Render `/`, add several generated products (including one low-limit category), verify the bag quantity limit and `/checkout` validation/confirmation visually.
3. If requested, improve visual design or prepare real commerce integration only after the user supplies authoritative products, variants, inventory, pricing/currency, payments, taxes, shipping, and fulfillment configuration.

## Copyable new-conversation prompt

Use the companion prompt file: `docs/superpowers/prompts/2026-07-15-slow-paper-local-catalog-continuation.md`.
