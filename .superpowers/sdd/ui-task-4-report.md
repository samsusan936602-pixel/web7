# UI Task 4 Report: Mobile Horizontal Category Dock

## Outcome

The category dock is now a single native horizontal scroller at `<=640px`. Each of the five truthful category buttons remains 58px tall and 136px wide, the dock—not the document—owns horizontal overflow, and touch panning plus proximity snapping are enabled. Tablet and desktop grid layouts are unchanged.

Keyboard focus now reveals a clipped category with `scrollIntoView({ block: "nearest", inline: "nearest" })`. Normal motion is smooth; `prefers-reduced-motion` uses immediate scrolling. Activating the last category keeps the page's vertical scroll position stable and leaves the selected oxblood pill fully visible.

## TDD Evidence

- RED: `npx playwright test tests/ui-refinement.spec.ts --project=chromium --grep "mobile category dock"`
  - Failed as intended: five distinct button rows were found where one row was required.
- Intermediate RED after the CSS change:
  - Native focus scrolling left the last pill 27px clipped (`right=400`, dock right edge `=372/373`).
- GREEN: the same focused test passed after adding the reduced-motion-aware focus reveal behavior.

## Verification

- `npx playwright test tests/ui-refinement.spec.ts tests/p0-purchase-path.spec.ts --project=chromium --grep "category dock|catalog categories|Browse Desk Writing"` — 5 passed.
- `npx playwright test tests/catalog-layout.spec.ts --project=chromium` — 7 passed.
- `npx playwright test tests/p0-purchase-path.spec.ts tests/ui-refinement.spec.ts --project=chromium` — 38 passed, including the existing Browse Desk Writing focus/scroll test and all category count/empty states.
- `npx tsc --noEmit` — passed.
- `npm run lint -- --max-warnings=0` — passed with zero warnings.

The browser/server emitted existing informational warnings about `FORCE_COLOR`, Next.js smooth route scrolling, and an LCP image during broader regression runs; none caused a test or lint failure.

## Visual Evidence

- `output/playwright/ui-task4/mobile-first-category.png` (390px)
- `output/playwright/ui-task4/mobile-last-category.png` (390px)
- `output/playwright/ui-task4/tablet-category-dock.png` (768px)
- `output/playwright/ui-task4/laptop-category-dock.png` (1024px)
- `output/playwright/ui-task4/desktop-category-dock.png` (1440px)

## Files Changed

- `src/app/globals.css`
- `src/components/home-page.tsx`
- `tests/ui-refinement.spec.ts`
- `.superpowers/sdd/ui-task-4-report.md`

No catalog data, Shopify behavior, or assets were changed.

## Blocking Review Follow-up

The selected category now exposes `aria-pressed="true"`, with exactly one pressed button at a time and activation transferring the state. Oxblood fill is exclusive to `.category-tab.active`; an unselected hover uses a subtle navy treatment, while keyboard focus receives an inset paper-colored outline without adopting selected fill.

The acceptance coverage now verifies each exact category label owns one SVG, exact mobile 136px by 58px geometry (one-pixel tolerance), distinct computed backgrounds for selected versus hovered/focused unselected buttons, and pressed-state transfer. It also fixes the responsive contract explicitly: 768px and 1024px use two columns with the final category spanning the last row, while 1440px uses five equal cells in one row.

All Task 4 screenshot paths were re-captured after dismissing the cookie banner. Follow-up TDD began red because no button exposed `aria-pressed`; an additional red run identified the missing 1024px two-column category layout. Final verification:

- Task 4 focused Chromium tests — 4 passed.
- Full Chromium `ui-refinement`, `p0-purchase-path`, and `catalog-layout` suites — 45 passed.

## Final Breakpoint Correction

The category grid's original desktop boundary is preserved: 768px uses the `max-width:980px` two-column 2+2+span layout, while 1024px and 1440px use five equal cells in one row. The mobile horizontal dock remains scoped to `max-width:640px`.

The revised test was observed red at 1024px (`3` category rows instead of `1`) before the broadened 1024px category rule was removed. Cookie-free 768px and 1024px evidence was re-captured. The focused Task 4 suite passed 4 tests and the full Chromium category/catalog/P0 gate passed all 45 tests after correction.
