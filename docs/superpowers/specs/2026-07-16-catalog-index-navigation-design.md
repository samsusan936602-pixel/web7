# Catalog Index Navigation Design

## Goal

Replace the crowded category button rail with a restrained text index that lets shoppers switch among the eight required storefront categories without a horizontal scrollbar.

## Scope

- Keep the existing eight `storefrontCategories` entries, their order, and their button semantics.
- Remove category icons from the storefront navigation only.
- Render categories as an editorial text index that wraps naturally within the storefront frame.
- Mark the active category with a slim oxblood underline and higher-contrast text.
- Preserve visible keyboard focus, `aria-pressed`, and the existing click/focus category behavior.
- Keep all catalog, local-product, checkout, import, and Shopify pipelines unchanged.

## Visual Design

The index sits immediately below the hero with no enclosing card, heavy shadow, colored button fill, or visible scroll track. Each item is a compact text button with a consistent baseline and generous inline spacing. The active item receives an oxblood underline; hover and keyboard focus use the existing cream/ink tokens. Desktop wraps items across available width. Mobile uses the same wrapping index rather than a draggable carousel, keeping every category discoverable without clipping.

## Testing

Add a source-level unit assertion that the home page does not render category icons inside the category dock while preserving the eight category buttons, their `aria-pressed` state, and active-category behavior. Verify the focused unit test, the full unit suite, lint, TypeScript, and desktop/mobile browser renders.
