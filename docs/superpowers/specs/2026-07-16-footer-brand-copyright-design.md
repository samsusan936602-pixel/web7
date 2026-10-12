# Footer Brand Copyright Design

## Goal

Add a compact footer sign-off that uses the storefront brand name while making no claim about a registered company, certification, verified entity, or other business credential.

## Chosen design

Place the exact rendered line `&copy; 2026 SLOW PAPER. All rights reserved.` directly beneath the presentational payment-method rail. It is a quiet, left-aligned line with the same content width as the footer and payment rail, smaller and lower-contrast than the surrounding labels.

The sign-off is a standalone paragraph, outside the payment panel, so it does not read as a payment-provider claim or as part of the checkout flow. It has no icon, badge, seal, legal-entity suffix, registration number, or link.

## Boundaries

- `SLOW PAPER` is a brand-name attribution only; the UI must not use certification, company, registered, verified, or similar credential language.
- Keep the existing five payment marks and their presentational-only status. Do not add payment collection, integration, shipping, tax, external ordering, or Shopify identifiers.
- Keep all customer-facing copy in English and avoid preview, test, and demo wording.
- Preserve the existing footer policy links, browser-local checkout notice, eight storefront tabs, and generated catalog behavior.

## Implementation shape

- Add one semantic paragraph after the payment panel in `src/components/home-page.tsx`.
- Add a narrowly scoped `.footer-copyright` rule in `src/app/globals.css` for desktop and 390px layouts. It must not create horizontal overflow or a new large visual block.
- Extend the existing home-page unit test contract to require the exact brand-only line and reject credential language in the new footer block.

## Validation

Run the focused footer/home unit test first, followed by `npm run test:unit`, `npm run lint`, and `npx tsc --noEmit`. Render `/`, a generated local product detail page, and `/checkout` at desktop width; check the home footer at 390px. Save any new screenshots only under `output/playwright/` and leave them unstaged.
