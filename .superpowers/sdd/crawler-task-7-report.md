# Crawler Task 7 Report

## Status

Implemented expanded storefront taxonomy and explicit truthful pricing. Malibu Blush remains the single production product; no crawler candidate was imported and no Shopify action was performed.

## RED evidence

- `node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/generate-storefront.test.mjs`
  - Expected RED: 6 failures. New taxonomy was unsupported, USD 180 hit the artificial ceiling, invalid currency was accepted, non-finite price was not consistently rejected, and generator omitted currency.
- `npm run test:unit -- --test-name-pattern="projects two Medium"`
  - Expected RED: cart projection returned `undefined` rather than `USD` for subtotal currency.
- First focused Chromium run: 47/51 passed; four assertions still encoded the previous five-category geometry. The eight-category layout assertions then drove the four-column/two-row desktop and truthful mobile scroller update.
- Review-fix unit RED: `npm run test:unit` produced 5 expected failures: cart lines lacked canonical currency, mixed-currency add/set succeeded, and hydration retained a later CAD line.
- Review-fix browser RED: `npx playwright test tests/p0-purchase-path.spec.ts --project=chromium --workers=1 --grep "poisoned mixed-currency"` failed because visible bag prices had no explicit `data-currency="USD"` metadata.

## GREEN evidence and exact commands

- `node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/generate-storefront.test.mjs` — 18/18 passed.
- `node --test scripts/catalog/*.test.mjs` — 30/30 passed.
- `node scripts/catalog/validate-catalog.mjs` — PASS; 1 product, 2 variants, 5 images, Fountain Pens=1 and all seven other categories=0.
- `node scripts/catalog/generate-storefront.mjs` — generated 1 storefront product. `src/data/catalog.generated.ts` was not hand-edited.
- `npm run test:unit` — 20/20 passed; existing cart version-1 stored lines remain valid and are canonicalized with resolved currency.
- `npm run lint` — passed.
- `npx tsc --noEmit` — passed.
- `npm run build` — passed; 11 static pages generated.
- `npx playwright test tests/ui-refinement.spec.ts --project=chromium --workers=4 --grep "category dock|mobile category"` — 4/4 passed after responsive taxonomy GREEN.
- `npx playwright test tests/p0-purchase-path.spec.ts --project=chromium --workers=1 --grep "poisoned mixed-currency"` — 1/1 passed after GREEN.
- `npx playwright test tests/p0-purchase-path.spec.ts tests/catalog-layout.spec.ts tests/ui-refinement.spec.ts --project=chromium --workers=4` — 52/52 passed.

## Visual evidence

- `output/playwright/task7/mobile-390x844.png`
- `output/playwright/task7/tablet-768x1024.png`
- `output/playwright/task7/laptop-1024x768.png`
- `output/playwright/task7/desktop-1440x1000.png`
- `output/playwright/task7/pdp-usd-1440x1000.png`
- `output/playwright/task7/open-bag-usd-subtotal-1440x1000.png`

These Chromium captures cover category navigation/layout and the production card at all requested widths. Focused purchase/PDP/bag tests additionally verified USD price display, persistence, subtotal, empty states, and PDP navigation.

## Design and safety notes

- Categories are exactly the eight required values.
- Variant currency is explicit and propagated into product cards, PDP, JSON-LD, cart lines, and subtotal formatting.
- Validator accepts finite non-negative prices without an arbitrary ceiling and validates compare-at price consistently.
- Cart projection fails closed to an empty projection if mixed currencies are ever encountered; no silent conversion occurs.
- Add/set mutations reject a currency different from the first valid existing line with an unchanged state and `mixed-currency` result. Hydration deterministically keeps the first valid resolved currency, drops later mismatches, and persistence rewrites the sanitized canonical lines. Remove and clear remain available for recovery.
- Product count remains exactly one and `shopifyProductId` remains null.

## Concerns

- Existing Next.js warnings remain: inferred workspace root due multiple lockfiles, LCP image eager-loading suggestions, and smooth-scroll advisory. They did not fail lint, build, or browser tests.
- Node unit tests emit the repository's existing module-type warning.

## Commit

Base: `29ab84e feat: expand truthful catalog taxonomy`

Review fix: `3b6cdc6 fix: prevent mixed-currency carts`
