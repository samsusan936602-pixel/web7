# Containment Browser Regression Fix

## Scope

The full post-containment Playwright run produced 56 passes and 7 failures. Every failure is an obsolete test expectation for the rejected 160 local concepts.

**Modify only:**

- `tests/p0-purchase-path.spec.ts`
- `tests/p0-visual.spec.ts`
- `tests/ui-refinement.spec.ts`

## Required behavior

- Fountain Pens renders exactly 1 audited product/card and singular `1 product` status.
- Each of the other seven categories renders 0 cards, `0 products`, and the existing English empty state `No preview products are listed in this category yet.`
- No test may restore or expect 20 concepts/category.
- Preserve useful responsive/accessibility/no-overflow assertions. Where an old visual test operated on an Inks concept card/button that no longer truthfully exists, replace it with assertions that the empty-state region/category dock remains visible, readable, and unclipped at the same viewport.
- The audited product purchase-path, bag, PDP, focus, gallery, and other unrelated tests remain unchanged.
- Production code and UI must not change.

## RED evidence

`npx playwright test` returned 56 passed, 7 failed:

- `p0-purchase-path.spec.ts`: expected 21/20, received 1/0.
- `p0-visual.spec.ts`: four viewports expected 20 Inks cards, received 0.
- `ui-refinement.spec.ts`: two viewports expected 21 Fountain Pen cards, received 1.

## Verification

Run focused changed specs, then full Playwright:

```powershell
npx playwright test tests/p0-purchase-path.spec.ts tests/p0-visual.spec.ts tests/ui-refinement.spec.ts
npx playwright test
```

Do not stage or commit before independent review. Preserve unrelated dirty/untracked files and do not touch Shopify/network/catalog data.
