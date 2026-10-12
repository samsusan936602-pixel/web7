# Task 2 Brief: Browser-Local Checkout and Confirmation

## Global constraints

- No Shopify IDs, payment provider, API, deploy, external write, payment authorization, fulfillment, tax calculation, shipping promise, or external order record.
- Customer-facing UI is English without preview/test wording.
- Completion is browser-local: capture only order snapshot/contact/address/shipping method; never accept, store, log, or submit card number/CVC/expiry.
- Preserve unrelated dirty files and stage only task-owned files.

## Files

- Create: `src/app/checkout/page.tsx`
- Create: `src/components/checkout-page.tsx`
- Create: `tests/unit/checkout-page.test.ts`
- Modify: `src/components/cart-drawer.tsx`
- Modify: `src/commerce/cart/cart-provider.tsx`
- Modify: `src/app/globals.css`

## Required behavior

1. TDD first: write a failing checkout source/unit test showing required fields email, full name, address, city, postal code, country; invalid submit leaves bag unchanged; valid submit calls local completion, renders confirmation with order number/items, and clears bag. Run RED before component implementation.
2. Add `completeLocalOrder()` to CartProvider. It returns only an in-memory order snapshot (local order number, timestamp, lines/items, subtotal/currency, submitted contact/address/shipping method) and clears local cart state. It makes no fetch/network request and must not receive payment-card data.
3. Implement `src/app/checkout/page.tsx` route rendering `CheckoutPage`.
4. `CheckoutPage` is a client component that renders normal checkout sections for Contact, Delivery, Shipping method, Payment, and order summary. Payment UI must be a non-sensitive method selector/notice only—do not render or gather card number/CVC/expiry inputs. Validate required order fields. On valid submit, call `completeLocalOrder(orderDetails)` then show confirmation with local order number, ordered products, subtotal and a neutral confirmation statement; no payment/fulfillment claim.
5. Replace disabled drawer button with ordinary `Checkout` link to `/checkout`; clicking it closes drawer. Remove existing user-visible checkout-preview copy. Empty bag has no checkout action.
6. Add focused compact responsive CSS for checkout form/errors/order summary/confirmation matching existing design language.
7. Run focused tests GREEN, then `npm run test:unit`, `npm run lint`, `npx tsc --noEmit`. Render browser route, add a generated product to bag, navigate checkout, validate an invalid form, submit valid required details, and save `output/playwright/local-checkout.png`.
8. Self-review. Stage only the listed task-owned files (not `.superpowers` reports or output) and commit `feat: add local checkout confirmation`. Write full report to `.superpowers/sdd/local-order-task-2-report.md`, but leave the report untracked. Return status/commit/tests/concerns.
