# Containment Browser Regression Recovery Report

## Status

Complete. Updated only the three authorized Playwright specs; no production, UI, catalog, Shopify, or network data was changed. Nothing was staged or committed.

## RED evidence

The controller had already run the exact full-suite RED required by the recovery brief, so I used that observed evidence rather than repeating a known stale run:

- `npx playwright test`: 56 passed, 7 failed.
- `tests/p0-purchase-path.spec.ts`: the category loop expected 21 Fountain Pen cards and 20 cards in every other category, but received 1 and 0.
- `tests/p0-visual.spec.ts`: mobile, tablet, laptop, and desktop expected 20 Inks concept cards, but received 0.
- `tests/ui-refinement.spec.ts`: desktop and laptop expected `data-product-count="21"`, but received `"1"`.

These failures were the intended regression signal: the tests still described the rejected 160-concept batch after production containment.

## Assertions changed

### `tests/p0-purchase-path.spec.ts`

- Renamed the category test to describe one audited product and seven truthful empty states.
- Fountain Pens now asserts singular `1 product`, `data-product-count="1"`, exactly one card, no empty message, and retains the audited product/title/variant/PDP-link assertions.
- Every other category now asserts `0 products`, no product grid, zero cards, and the visible English empty message `No preview products are listed in this category yet.`

### `tests/p0-visual.spec.ts`

- Replaced the nonexistent 20-card Inks assertion and concept-card Add-button unclipping assertion at all four viewports.
- Inks now asserts `0 products`, zero cards, a visible and unclipped `.catalog-empty-state`, readable exact empty-state copy, an unclipped `Browse Fountain Pens` action, and an unclipped active Inks category control.
- Retained document no-overflow checks and changed the evidence capture label from `populated-inks` to `empty-inks`.
- All unrelated home, drawer, bag, PDP, gallery, zoom, image-ratio, and focus assertions remain unchanged.

### `tests/ui-refinement.spec.ts`

- Renamed the desktop/laptop test from a stale multi-card composition to the single audited catalog card.
- Changed `data-product-count` from `21` to `1`.
- Updated geometry from a narrow multi-card width (`< 35%` of the grid and media `> 85%` of the card) to the contained single-card layout (card `> 95%` of grid and media `> 45%` of card).
- Retained card/media/title/options/button bounding-box, alignment, control-height, link nesting, variant text, and screenshot assertions.

## GREEN evidence

- Focused: `npx playwright test tests/p0-purchase-path.spec.ts tests/p0-visual.spec.ts tests/ui-refinement.spec.ts`
  - Result: 49 passed in 3.7 minutes.
  - Cleanup: `Fixture cleanup: owned-fixture-verified`.
- Full: `npx playwright test`
  - Result: 63 passed in 4.6 minutes.
  - Cleanup: `Fixture cleanup: owned-fixture-verified`.
- Diff hygiene: `git diff --check -- tests/p0-purchase-path.spec.ts tests/p0-visual.spec.ts tests/ui-refinement.spec.ts`
  - Result: exit 0; only Git's existing LF-to-CRLF working-copy notices.
- Stale assertion scan found no remaining 20/21 card counts, `populated-inks`, `concept card action`, or `stable multi-card` references in the three authorized specs.

## Self-review

- Scope check: the task diff contains only the three named specs plus this required report. Pre-existing dirty and untracked files were preserved.
- Truthfulness check: no assertion restores or expects the rejected concepts; the suite describes exactly one audited Fountain Pen product and seven empty categories.
- Responsive/accessibility check: the replacement visual coverage exercises exact readable copy, active category visibility, empty-state and action clipping, and document overflow at 390, 768, 1024, and 1440 CSS-pixel widths.
- Regression preservation check: audited purchase path, bag, PDP, focus, gallery, drawer, variant, and unrelated refinement tests were not changed and all pass in the full suite.
- Review concerns: no functional concerns. Test output contains pre-existing warnings about `NO_COLOR`/`FORCE_COLOR`, Next.js workspace-root inference with multiple lockfiles, and the smooth-scroll route-transition hint; none failed verification and they are outside this tests-only recovery scope.
