# SLOW PAPER P0 Purchase Path Design

**Status:** Approved in conversation on 2026-07-12; written-spec review pending.

**Goal:** Add a truthful product detail route, a reliable variant-aware local shopping bag, and useful empty-category states without changing the existing “Letters After Midnight” visual system or crossing the recorded Shopify and publication boundaries.

## Scope

This specification covers only:

1. `/products/[handle]` for the normalized Malibu Blush fountain pen.
2. A versioned local cart domain and browser-storage adapter.
3. A shared cart provider and an accessible shopping-bag drawer.
4. Product-card navigation and default-variant add-to-bag behavior.
5. Truthful states for all five existing categories.
6. Removal or neutralization of unsupported kit merchandise claims and the Malibu-as-kit fallback.

Collections, search, accounts, orders, live newsletter submission, analytics, real payment, Shopify import, Shopify Cart, and publication are outside this plan.

## Hard Boundaries

- The canonical product source remains `data/catalog/normalized/products.json`.
- The five category names remain exactly `Letter Writing`, `Journaling`, `Planner`, `Desk Writing`, and `Gift Sets`.
- No fixture product may enter production source, routes, generated catalog data, or production bundles.
- No Shopify import, publication, deployment, product creation, or Storefront mutation is permitted.
- A local product or variant ID must never be treated as a Shopify GID.
- No price, inventory, SKU, compare-at price, barcode, review, rating, shipping promise, return promise, payment capability, or authorization may be invented.
- Existing untracked user files remain untracked unless a specific implementation task must edit one.
- The current typography, palette, radii, spacing character, and dark editorial presentation are preserved.

## Architecture

### Catalog query boundary

Add a small query module over generated catalog data. It exposes lookup by product handle, product ID, and local variant ID. Query functions return `undefined` for unknown records and never synthesize records.

Variant availability is derived from the normalized variant’s `available` field. Product-level `stockStatus` may remain a card convenience value, but cart admission and PDP controls must use variant availability.

### Local cart domain

The cart domain is framework-independent and uses local identities explicitly:

```ts
type LocalCartLine = {
  productId: string;
  localVariantId: string;
  quantity: number;
};

type LocalCartState = {
  version: 1;
  lines: LocalCartLine[];
};
```

Line identity is `localVariantId`, not `productId`. Shopify merchandise identity is not present in this state. A future Shopify adapter must accept a separate verified mapping whose values are real GIDs returned by Shopify.

Domain operations are pure functions: add, increment, decrement, set quantity, remove, clear, validate, hydrate, and subtotal projection. They reject unknown or unavailable variants, non-integer quantities, and quantities outside the documented local limit. The initial local limit is 99 units per line; it is an interface safety limit, not an inventory claim.

### Persistence boundary

A browser adapter stores only versioned `LocalCartState` in `localStorage`. It performs no work during server rendering. Missing, malformed, unknown-version, or no-longer-valid data hydrates safely by discarding invalid lines rather than crashing or silently making them purchasable.

### React integration

A shared cart provider owns hydration and cart actions across the home page and PDP. Presentation components consume a narrow cart interface rather than mutating records directly.

The shopping-bag drawer renders resolved product and variant facts: title, variant title, image, SKU, unit price, quantity, and subtotal. It supplies explicit remove and quantity controls, an empty state, status announcements, initial focus, Escape close, and focus return to the trigger.

Checkout remains unavailable. The control is visibly disabled and states that checkout is not enabled in this local preview. It must not create a preview URL or imply that listed payment brands are active.

## Product Detail Page

`/products/[handle]` uses only generated products and returns the framework 404 for an unknown handle. Static params contain only real catalog handles.

The page contains:

- Breadcrumb navigation back to the store and Desk Writing category.
- A five-image gallery using authorized local assets.
- Thumbnail buttons with selected state and useful accessible names.
- Previous/next keyboard operation, touch swipe, and a zoom dialog with focus containment, Escape close, and focus return.
- A variant selector generated from actual variant option values.
- Fine Nib displayed as unavailable and disabled with an explicit explanation.
- Medium Nib available for add to bag.
- Price, availability, SKU, selected image, and `?variant=<localVariantId>` synchronized with selection.
- Materials, specifications, dimensions, filling system, weight, and source-supported safety information.
- No unsupported shipping, return, warranty, origin, sustainability, payment, or delivery statements.

If the URL contains an unknown or unavailable local variant ID, the page selects the first available variant and presents the unavailable option truthfully; it never maps the parameter to Shopify merchandise identity.

## Structured Data

The PDP may emit Product/ProductGroup/Offer JSON-LD using only existing catalog facts:

- Product name, brand/vendor, description, local crawlable image URLs, SKU, USD price, and availability.
- Each true variant may be represented; unavailable Fine uses an unavailable availability value.
- No ratings, review counts, shipping details, return policy, GTIN, compare-at price, aggregate offer, or inventory quantity is emitted unless later backed by approved facts.

## Home Page and Categories

Product media and title link to the PDP. The card’s add action uses the first available/default local variant, currently Medium Nib.

Desk Writing displays the real catalog list. The other four categories display a designed editorial empty state that:

- Names the selected category.
- States that no approved products are currently listed.
- Offers navigation to Desk Writing.
- Does not promise a launch date, waitlist registration, stock, or incoming product.

The section heading and supporting copy follow the selected category instead of retaining Desk Writing language.

The Pen Pal and Journaling kit modules must stop presenting invented sellable bundles or adding Malibu as a kit. They may be rewritten as non-transactional editorial guidance using the existing visual structure and existing non-product imagery, with no list presented as actual package contents.

## Error and Recovery Behavior

- Unknown product handle: framework 404.
- Unknown variant query: fall back to the first available local variant without creating a cart line.
- Unavailable variant add attempt: reject and announce the reason.
- Corrupt persisted cart: recover to the valid subset or empty cart; never throw during render.
- Product removed from catalog: remove its persisted lines during hydration.
- Quantity boundary: keep the prior valid state and announce the constraint.
- Shopify checkout: remain disabled; no network fallback or fake checkout URL.

## Accessibility Requirements

- Complete keyboard access for variant selection, gallery, zoom dialog, cart drawer, quantities, remove, and close.
- Visible focus indicators consistent with the existing theme.
- Dialog focus containment and focus restoration.
- Live announcements for add, remove, quantity changes, rejected unavailable variants, and category result count.
- Controls have at least the existing 42px target treatment where applicable.
- Reduced-motion behavior is preserved.
- Automated checks do not substitute for manual keyboard and screen-reader-oriented review.

## Testing Strategy

Every task follows RED → verified failure → minimal GREEN → regression → refactor → independent spec and code review.

1. Node/TypeScript unit tests cover catalog lookup, cart transitions, validation, hydration, subtotal, and unavailable protection.
2. Component/browser tests cover PDP routing, gallery, URL variant state, disabled Fine, addable Medium, drawer behavior, persistence, focus, Escape, and empty categories.
3. Existing 27 catalog/image/generator tests and 13 catalog layout/lifecycle tests remain green.
4. Production build must contain the real PDP and no fixture route or fixture merchandise.
5. Visual checks use Chromium at 390, 768, 1024, and 1440 widths, plus Firefox; WebKit is included when the environment supports it.
6. Catalog and Shopify CSV generators are run twice and must remain deterministic.

## Task Boundaries

1. Catalog queries and explicit local identity types.
2. Pure local cart domain and persistence adapter.
3. Shared provider and accessible drawer.
4. Real PDP, gallery, variant controls, and truthful JSON-LD.
5. Product-card navigation and cart integration.
6. Five-category states and removal of unsupported kit commerce claims.
7. Full regression, visual evidence, bundle isolation, and final independent review.

Each task is independently testable and must clear Critical and Important review findings before the next task begins.

## Deferred Decisions

Shopify rights expansion, merchant approval, draft import, real GIDs, live checkout, payment methods, operating policies, analytics consent, and newsletter backend remain explicitly deferred. None is required to complete this local P0 design, and none may be inferred from completing it.
