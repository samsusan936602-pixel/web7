# Local Bag and Order Design

## Purpose

Let the generated storefront products participate in a browser-local shopping bag and a polished order-confirmation flow. This work adds no payment, Shopify, fulfillment, customer-account, or external-order integration.

## Product model

Each generated product is presented as one default purchasable selection. The generator emits a deterministic cart entry with a local ID, price, currency, availability, and a category-based quantity limit: 3 for fountain pens, leather accessories, and gift sets; 6 for desk accessories; 12 for inks, ballpoint/rollerball pens, paper, and refills/converters. The card shows `Few left` for limits at or below 3, `Limited availability` for limits from 4 through 6, and `In stock` otherwise. These values are local storefront behavior, not imported inventory data.

## Architecture

The catalog query boundary returns a minimal cart-product union for both audited catalog products and generated local catalog products. The existing browser-local cart domain gains per-selection quantity caps and retains its persistence, focus handling, and single-currency guard. The home-page local product card adds the default selection to the same bag.

The drawer’s Checkout action routes to `/checkout`. A client checkout page collects contact, shipping address, shipping method, and payment-form-shaped local fields, validates required input, and creates a browser-only confirmation record. Completing the form clears the bag and renders an order number and ordered items; it never submits a card, calculates taxes, contacts a provider, or creates an external order.

## Presentation

New customer-facing UI uses English and ordinary storefront language. It does not use preview/test wording. The confirmation page describes the result as an order confirmation within the local storefront and contains no external payment claim.

## Testing

Tests first prove generated cart selections follow the category cap rules, the cart domain rejects quantities over that selection limit, local product-card source calls the cart integration, the drawer routes to checkout, and the checkout page keeps confirmation local while clearing the bag only after valid required fields.

## Constraints

- Do not modify strict catalog import, crawler candidates, review manifest, or Shopify state.
- Do not invent external Shopify IDs, supplier variants, payment authorization, shipping promises, fulfillment, taxes, or external order records.
- Preserve unrelated user changes and stage only task-owned files.
