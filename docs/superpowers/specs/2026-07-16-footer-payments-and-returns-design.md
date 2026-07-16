# Footer payments and seven-day returns design

## Goal

Add a clear seven-day returns commitment and a payment-method mark rail to the SLOW PAPER footer without enabling payment services or altering browser-local checkout.

## Scope

- Add a compact assurance strip immediately before the footer reading `7-day returns`.
- Add a full-width payment-method rail beneath the footer columns.
- Render Visa, Mastercard, American Express, PayPal, and Apple Pay marks from the installed Simple Icons package.
- Add the explanatory line: `Payment options will be enabled when checkout goes live.`
- Update the Returns and Refunds policy from an inactive placeholder to a factual seven-day policy.

## Content and commerce boundaries

- Customer-facing copy remains English and avoids `preview`, `test`, and `demo` wording.
- The new seven-day policy begins after delivery and applies to unused items returned in their original condition; a customer must contact the store before returning an item.
- The policy will not invent a return address, refund-processing time, shipping fee, tax/duty treatment, payment processor, payment method availability, or support channel.
- Payment marks are presentational only. No checkout API, payment provider, external order, payment form, shipping promise, tax calculation, supplier variant, or Shopify identifier is added.
- The generated catalog, crawler/import, and Shopify pipelines remain unchanged.

## Layout

- The assurance strip uses the existing deep navy and warm-paper palette, uppercase compact type, and a subtle divider so it reads as a store promise rather than a new marketing block.
- The payment rail follows the footer grid with a top divider. Its left side contains the heading and launch-context line; its right side contains five equally sized, outlined logo cards, mirroring the provided reference's orderly horizontal row.
- At narrow widths, the payment rail stacks its text above a responsive wrapping logo grid. Each mark retains an accessible name.

## Data and component structure

- A local `paymentMethods` presentation constant in the home page holds the label and Simple Icon for each of the five marks.
- The policy data file remains the sole source for Returns and Refunds page content.
- No payment logo is interactive, so no links or click handlers are added.

## Testing and verification

- Add source-level unit coverage for the assurance strip, all five named payment marks, presentational accessibility labels, and absence of payment integration code.
- Update policy tests to verify the seven-day rule and prevent fabricated operational promises.
- Run focused tests, then `npm run test:unit`, `npm run lint`, and `npx tsc --noEmit`.
- Render `/`, a generated local product detail page, and `/checkout`; save new screenshots only in `output/playwright/` and do not stage them.
