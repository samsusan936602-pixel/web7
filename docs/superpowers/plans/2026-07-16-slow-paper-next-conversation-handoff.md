# SLOW PAPER - Next Conversation Handoff

## Start here

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

Branch: `codex/slow-paper-crawler`

Read this document completely before changing anything. Then run `git status --short`, preserve every tracked and untracked change already present, and never use reset, clean, checkout, restore, or bulk staging.

## What is complete and committed

### Generated local-product details

All 142 generated local product detail pages at `/products/local/[source]/[id]/` now have:

- an English, category-specific editorial introduction derived only from the existing title, maker, and category;
- six factual rows: Category, Maker, Image view(s), Availability, Order limit, and Selection;
- no rendered source URL/link, supplier identifier, supplier variant, or external description.

The presentation-only helper is `src/commerce/catalog/local-product-detail-copy.ts`; it does not alter generated catalog, crawler/import, or Shopify code.

Committed implementation:

- `f49c3c8 feat: add local product detail copy`
- `da54f35 feat: enrich local product details`
- `49e4721 docs: record local detail copy QA`

### Footer payments and formal returns policy

The user explicitly approved a formal seven-day return policy and visual payment-method marks.

- The home page has a `7-day returns` assurance strip before the footer.
- The footer has non-interactive Visa, Mastercard, American Express, PayPal, and Apple Pay marks from the installed `simple-icons` package.
- The footer says: `Payment options will be enabled when checkout goes live.`
- `src/data/policies.ts` now defines the seven-day return rule: unused items in original condition; request made within seven days of delivery; contact the store before sending an item. It intentionally does not invent a return address, refund timeline, shipping fee, tax/duty terms, or support channel.
- Payment marks are visual only. There is no payment provider, payment form, checkout API, payment authorization, external order, shipping/tax calculation, supplier variant, or Shopify integration.

Committed implementation:

- `cf2c1a5 feat: add footer payment marks`
- `c9446fd feat: define seven-day returns policy`
- `b37691d docs: record footer payments QA`

## Fixed catalog and commerce boundaries

- Generated catalog: 142 local product cards across exactly eight fixed storefront tabs: Fountain Pens, Inks, Ballpoint & Rollerball Pens, Paper, Desk Accessories, Leather Accessories, Stickers & Stamps, and Washi Tape.
- Do not restore Refills & Converters or Gift Sets. `Paper` must only contain genuine sketchbook/swatchbook keyword matches and must never be padded.
- The pink Malibu Blush product is hidden only in storefront presentation by `src/commerce/catalog/storefront-products.ts`; strict catalog data remains untouched.
- Generated products have one internal default selection and category-based quantity limits.
- Browser-local checkout remains the only checkout mode. Do not add payment collection, external orders, fulfillment, customer accounts, shipping estimates, taxes, Shopify IDs, or supplier variants without new explicit authorization.
- Customer-facing UI is English and must not use `preview`, `test`, or `demo` wording.
- The cart announcement for mixed-currency rejection must remain outside the closed-drawer guard.

## Required review before further feature work

The original continuation boundary required an independent review of these commits before new features:

- `61ce464` - read `.superpowers/sdd/local-order-task-2-report.md` and inspect `git diff 427633f..61ce464`.
- `b99a5d7`, `e0536f1`, `aa8fe17`, and `c1797de`.

Do not claim that review is complete unless you independently repeat it. Fix only Critical or Important findings, then re-review. Verify browser-local checkout, the 142/8 catalog facts, generated detail-page boundaries, and the closed-drawer `aria-live` announcement.

## Fresh verification evidence

After the footer/returns work:

- `npm run test:unit` - 51 passing tests.
- `npm run lint` - passed.
- `npx tsc --noEmit` - passed.
- No payment integration markers were found in `src/components/home-page.tsx`.

Rendered browser evidence (untracked and never staged):

- `output/playwright/footer-assurance-qa.png`
- `output/playwright/footer-payments-desktop-qa.png`
- `output/playwright/footer-payments-mobile-qa.png`
- `output/playwright/footer-payments-home.png`
- `output/playwright/footer-payments-local-detail.png`
- `output/playwright/footer-payments-checkout.png`

The local dev command is `npm run dev`; the site serves at `http://127.0.0.1:3000`.

## Important files

- Home/footer: `src/components/home-page.tsx`
- Site styles: `src/app/globals.css`
- Returns policy: `src/data/policies.ts`
- Footer contract test: `tests/unit/home-page-preview.test.ts`
- Returns-policy test: `tests/unit/returns-policy.test.ts`
- Generated detail copy: `src/commerce/catalog/local-product-detail-copy.ts`
- Generated detail component: `src/components/local-product-detail.tsx`
- Generated detail route: `src/app/products/local/[source]/[id]/page.tsx`
- Storefront-only product filtering: `src/commerce/catalog/storefront-products.ts`
- Cart announcement: `src/components/cart-drawer.tsx`
- Checkout: `src/components/checkout-page.tsx`, `src/app/checkout/page.tsx`

## Worktree state to preserve

At handoff, these pre-existing non-task changes remain intentionally untouched:

- Modified: `.superpowers/sdd/task-2-report.md`, `.superpowers/sdd/task-5-brief.md`, `.superpowers/sdd/task-6-brief.md`, `next-env.d.ts`.
- Staged: `docs/superpowers/plans/2026-07-16-catalog-index-navigation.md`, `docs/superpowers/specs/2026-07-16-catalog-index-navigation-design.md`, `src/commerce/catalog/storefront-products.ts`, and `tests/unit/storefront-products.test.ts`.
- Untracked: `.playwright-cli/`, many `.superpowers/sdd/` task artifacts, `data/catalog/duplicate-groups.json`, `test-results/`, and `tsconfig.tsbuildinfo`.

Status can change between conversations. Treat `git status --short` at the start of the next conversation as authoritative.

## Safe next steps

1. Perform the required independent commit review before further feature work.
2. If changing UI, use TDD and preserve the existing navy/warm-paper design system; visually validate desktop and 390px mobile states.
3. For any new commerce integration, stop and request authoritative payment, shipping, tax, fulfillment, merchant, and provider configuration rather than guessing.

## Copyable prompt

Use: `docs/superpowers/prompts/2026-07-16-slow-paper-continuation.md`.
