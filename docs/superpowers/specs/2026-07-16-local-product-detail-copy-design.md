# Local product-detail copy design

## Goal

Give every generated local product detail page a useful English introduction and a compact set of purchase-relevant facts, while retaining the page's local-only storefront boundary.

## Scope

- Add a presentation-only copy module for generated local products.
- Derive a short editorial introduction from the existing product title, maker, and fixed storefront category.
- Add factual detail rows for category, maker, image views, availability, order limit, and the single default selection.
- Render the introduction and factual rows on `/products/local/[source]/[id]/`.
- Preserve the existing gallery, price, stock status, cart action, and keyboard controls.

## Content rules

- All new customer-facing copy is English.
- The introduction may provide category-level use context, but must not invent materials, dimensions, compatibility, or other unsupported specifications.
- The product title and maker remain product-specific inputs to the copy.
- Details show only fields already present in the generated local product record or established local-cart behaviour.
- Never render source URLs, source links, supplier identifiers, supplier variants, or external product descriptions.
- Do not use the words `preview`, `test`, or `demo` in customer-facing output.
- The strict catalog, crawler/import, and Shopify pipelines remain unchanged.

## Architecture

Create a small local storefront presentation helper that accepts a `LocalPreviewProduct` and returns:

- `description`: a category-specific English paragraph;
- `details`: an ordered set of label/value pairs for the generated local page.

`LocalProductDetail` will consume this helper. The generated catalog file remains data-only and the helper must not use `sourceProductUrl`.

## Testing

- Unit-test each fixed category's copy and its factual detail output.
- Update local product-detail source assertions to require the description and new facts.
- Retain assertions that prevent source URLs/links, network fetching, supplier variants, and prohibited customer-facing wording.
- Run focused tests before the existing full unit, lint, typecheck, and visual checks.

## Error handling

The helper has a safe fallback description for an unexpected category so that a malformed or future record still renders an accurate, minimal page rather than failing.
