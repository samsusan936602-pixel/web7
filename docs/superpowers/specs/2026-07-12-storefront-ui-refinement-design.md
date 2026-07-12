# SLOW PAPER Storefront UI Refinement Design

**Status:** Direction approved in conversation on 2026-07-12; written-spec review pending.

**Goal:** Refine the completed P0 storefront so its one-product reality feels intentionally curated, its mobile purchase path is calmer and clearer, and every disabled or preview-only capability looks visibly non-transactional.

## Visual Source of Truth

The current Chromium screenshots in `output/playwright/p0/` are the reference. The refinement must preserve:

- The “Letters After Midnight” dark editorial system.
- Existing display and body fonts.
- Midnight navy, paper white, muted moon blue, and oxblood accent palette.
- Existing radii, restrained borders, and product photography.
- The truthful Malibu Blush product facts and five authorized local images.

This is targeted refinement, not a redesign. No new image asset is introduced without recorded permission.

## Scope

1. A one-product featured layout on the home catalog.
2. A visibly unavailable newsletter presentation.
3. Desktop and mobile PDP layout refinement.
4. A horizontally scrollable mobile category dock.
5. Shopping-bag hierarchy and disabled-checkout refinement.
6. Removal of the laptop-led visual mismatch without replacing it with an unapproved image.
7. Supporting typography and contrast polish only where current screenshots show a readability problem.

Search, accounts, collections, payment, live newsletter submission, Shopify Cart, product import, publication, new catalog acquisition, and new brand assets remain out of scope.

## 1. One-Product Featured Catalog

When the selected category contains exactly one product, the catalog uses an intentional featured layout rather than placing a narrow card in the first cell of a four-column grid.

Desktop behavior:

- The product occupies a two-column editorial composition within the existing catalog width.
- The authorized product image receives greater visual weight.
- Category, title, price, description, true variant summary, availability, and Add action remain derived from the same `ProductCard` facts.
- The Add control remains outside navigation links and retains current local-cart behavior.

Two or more products continue to use the existing aligned grid. Existing adversarial fixture alignment and six-track tests remain valid; the featured treatment must be conditional on real list length and must not alter fixture-card facts.

Tablet and mobile use a single featured card with a larger media-to-copy ratio and no forced empty grid columns.

## 2. Newsletter Unavailable State

The current disabled input and cream CTA still resemble an active form. Replace them with a visibly non-transactional editorial panel:

- Heading and supporting brand copy remain.
- No active-looking email input or primary CTA is shown.
- Display a subdued status label such as `The midnight list is not open yet.`
- Supporting text states that signup is unavailable in the local preview.
- No submission, fake success, waitlist promise, opening date, urgency, or email collection occurs.

## 3. PDP Refinement

### Desktop

- Keep the two-column composition.
- Make the gallery column sticky while the product facts scroll.
- Reduce product-title scale approximately 10–15% so variant selection and Add action remain visible without competing with the heading.
- Remove redundant navigation hierarchy: retain the brand/header bag and semantic breadcrumb; remove the duplicate centered `Back to catalog` link.
- Keep price, unavailable Fine, available Medium, SKU, materials, specifications, and source notes truthful.
- Present Materials, Specifications, and Source notes as visually separated compact sections. Native disclosure behavior is allowed only if keyboard access and URL/cart behavior remain unaffected.

### Mobile

- Preserve the image-first sequence.
- Thumbnails become a 64–72px horizontally scrollable rail instead of five compressed equal cells.
- SKU becomes secondary metadata, not a visually dominant line.
- Availability and SKU share a compact status block.
- Specifications change from a tight two-column table to stacked label/value rows.
- Add stronger spacing/divider separation between purchasing controls and product information.
- No horizontal overflow or off-screen primary actions at 390px.

## 4. Mobile Category Dock

At widths up to 640px:

- Render one horizontal, touch-scrollable row of category pills.
- Preserve exact category names and icons.
- Selected state remains oxblood.
- Minimum target height remains at least 44px.
- A subtle edge fade may indicate more content, but it must be implemented with CSS only and must not obscure text or focus.
- Keyboard users can reach every category; the selected category scrolls into view.

Desktop and tablet category layouts stay visually consistent with the current system.

## 5. Shopping Bag Refinement

- Add a restrained backdrop so the drawer becomes the clear active layer.
- Reduce line-item density: product title, variant, price, quantity, and Remove remain; local SKU moves to secondary metadata or is omitted from the drawer.
- The disabled checkout is styled as unmistakably unavailable, not like an active cream primary button.
- The explanation remains separate and explicit: checkout is not enabled in this local preview.
- Desktop keeps the current side drawer; mobile uses a near-full-width drawer with fixed header/footer and scrollable line content.
- Existing focus containment, immediate focus after removal/decrement, Escape close, live announcements, persistence, and unavailable defenses remain unchanged.

## 6. Editorial Scene Correction

The laptop-led image in the writing-guidance section conflicts with the paper-and-ink world. Because no replacement asset has recorded permission in this task:

- Remove the laptop image from the visible composition.
- Rebuild that section as a typography-led editorial panel using existing text, borders, and theme colors.
- Do not use generated imagery, competitor imagery, CSS drawings, inline SVG illustration, or a new external image.
- Preserve the section’s non-transactional writing-ritual purpose.

## 7. Type and Contrast Polish

- Customer-facing descriptive text should generally be at least 14px on mobile.
- Reserve 11–12px for eyebrows, SKU, and legal metadata.
- Increase muted-text contrast only where screenshots show loss of readability; do not globally brighten the palette.
- Preserve reduced-motion behavior and visible focus styling.
- Do not claim WCAG compliance from visual checks alone.

## Responsive Acceptance

Validate the same states at 390×844, 768×1024, 1024×768, and 1440×1000:

- Home with featured product.
- Empty category.
- PDP top and product-information section.
- Empty and populated shopping bag.
- Newsletter unavailable panel.
- Typography-led writing-guidance section.

No horizontal overflow, clipped primary action, distorted product image, overlapping drawer, inaccessible category control, or product-card fixture regression is permitted.

## Accessibility and Interaction Acceptance

- Featured card links and Add action have valid non-nested semantics.
- Mobile category row is keyboard reachable and touch scrollable.
- Sticky gallery does not trap keyboard focus or obscure content.
- Thumbnail arrow navigation continues to move focus.
- Drawer backdrop cannot receive focus; drawer focus containment and restoration remain intact.
- Disabled newsletter and checkout controls are not announced as available actions.
- Text scaling and 200% reflow receive manual review in addition to automated checks.

## Testing and Review

Each implementation task follows RED → verified failure → minimal GREEN → regression → independent spec/code review.

Required regression families:

- Existing unit, catalog, PDP, local-cart, accessibility, fixture-lifecycle, and deterministic-generation gates.
- Featured single-product behavior plus multi-product fixture alignment.
- Mobile category scrolling and keyboard selection.
- Sticky PDP gallery and stacked mobile specifications.
- Drawer backdrop, density, mobile width, and disabled checkout styling.
- Production-copy scan ensuring newsletter remains unavailable and no waitlist/payment promise returns.
- Screenshot comparison against the current reference at identical viewports and states.

Critical and Important findings block progress. Visual changes must include current-run before/after evidence; screenshots alone do not replace behavior and accessibility testing.

## Deferred Work

Replacement editorial photography may be revisited only after a licensed or merchant-owned asset is supplied and recorded. Firefox/WebKit visual verification remains conditional on browser executables being available; no passing claim may be made otherwise.
