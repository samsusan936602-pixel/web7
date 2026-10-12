# Task 7 Brief: Expanded storefront taxonomy and truthful pricing

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Constraints

- Categories exactly: `Fountain Pens`, `Inks`, `Ballpoint & Rollerball Pens`, `Paper`, `Desk Accessories`, `Leather Accessories`, `Refills & Converters`, `Gift Sets`.
- Accept only finite source-evidenced non-negative prices; remove artificial USD 59.99 ceiling.
- Currency is explicit ISO 4217 and never inferred or silently converted.
- Existing Malibu Blush becomes `Fountain Pens`, USD, and remains the only production product before approval.
- Preserve truthful empty states, bag persistence/subtotal, PDP links, responsive behavior, and backward-compatible stored cart lines.
- Strict TDD; no crawler candidate import or Shopify action.

## Files

- Modify `src/data/catalog.schema.ts`, `src/commerce/domain/types.ts`.
- Modify catalog validator/generator and their tests.
- Regenerate `src/data/catalog.generated.ts` only through generator.
- Modify exact affected browser tests: `tests/p0-purchase-path.spec.ts`, `tests/catalog-layout.spec.ts`, `tests/ui-refinement.spec.ts`.
- Modify source normalized product only as required to category/currency truthfully; preserve all other facts/evidence.

## Required behavior

1. RED validator tests accept USD 180, reject negative/NaN/infinite price, require valid uppercase 3-letter supported ISO currency, reject obsolete/unmapped categories, and validate compare-at consistently without an arbitrary ceiling.
2. Update schema/types/validator minimally and current normalized product to `Fountain Pens` + explicit USD.
3. RED generator/unit/UI tests prove currency reaches storefront/variants, money formatter/cart subtotal use line currency safely, mixed-currency cart fails closed or is prevented, and all eight categories render truthful counts/empty states.
4. Regenerate derived storefront module; do not hand-edit generated facts.
5. Verify stored cart version/lines from existing product remain usable; no silent currency mixing.
6. Run catalog tests/validator/generator, unit tests, lint, TypeScript, production build, and focused Chromium category/cart tests.
7. Browser/visual check 390/768/1024/1440 for category navigation, empty states, product card/PDP/bag price display.
8. Commit scoped files with `git commit -m "feat: expand truthful catalog taxonomy"`.

## Report

Write untracked `.superpowers/sdd/crawler-task-7-report.md` with RED/GREEN evidence, exact commands, visual evidence paths, commit, concerns. Return status, commit, tests, concerns.
