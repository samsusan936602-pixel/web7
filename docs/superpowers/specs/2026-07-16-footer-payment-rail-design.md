# Footer Payment Rail Design

## Goal

Refine the home-page payment area into a quiet, compact footer identification rail. Keep the five approved payment marks, but remove the oversized card treatment that currently dominates the lower footer.

## Scope

- Keep the existing `Payment methods` heading, explanatory payment-status copy, five mark labels, and accessible list semantics.
- Keep payment marks presentational only. Do not add payment collection, external checkout, shipping/tax promises, Shopify identifiers, corporate verification, company registration claims, or a fabricated copyright owner.
- Leave the newsletter, returns assurance, footer links, local checkout behavior, catalog, generated product cards, and strict pipelines unchanged.

## Desktop Layout

- Preserve the existing two-column payment panel: concise status copy on the left and the five marks on the right.
- Render the marks as one low-profile horizontal rail, not individual cards: no filled tile backgrounds, no large rounded containers, and no dominant borders.
- Give each mark a narrow, consistent slot with a subtle left divider between adjacent marks. Retain each mark's existing brand color.
- Reduce the mark SVG width to a compact 32px maximum and its row height to 38px.
- Reduce the panel's top/bottom padding so it reads as a footer sign-off rather than a content block.

## Mobile Layout

- Continue the existing single-column footer behavior.
- Keep the five marks on one wrapping or scroll-free row sized to the 390px viewport, using the same compact slot treatment.
- Preserve readable explanatory copy and visible focus states.

## Validation

- Existing payment-mark source tests remain green: five named marks, accessible labels, and no payment integration terms.
- Render the lower home-page footer at desktop and 390px widths. Verify that all five marks remain visible, legible, and subordinate to the footer content.
- Run focused home-page tests, then `npm run test:unit`, `npm run lint`, and `npx tsc --noEmit`.
- Save screenshots only under `output/playwright/` and do not stage them. Stage only exact task-owned source and test files; do not bulk-stage or stage `public`, `.superpowers`, `output`, or `test-results`.
