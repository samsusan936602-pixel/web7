Continue the SLOW PAPER work in `D:\codex-project\web7\.worktrees\slow-paper-crawler` on branch `codex/slow-paper-crawler`.

First completely read `docs/superpowers/plans/2026-07-15-local-catalog-and-checkout-next-conversation-handoff.md`. Follow its binding boundaries exactly. Then inspect `git status --short`; preserve all existing tracked and untracked user changes, never reset/clean/restore, and never bulk-stage.

Use Superpowers and TDD. Before new feature work, independently review these un-reviewed commits:
- `61ce464` (local checkout confirmation) — read `.superpowers/sdd/local-order-task-2-report.md` and `git diff 427633f..61ce464`.
- `b99a5d7` (expand generated catalog to 142 products), `e0536f1` (decouple storefront category tabs), `aa8fe17` (generated product detail pages), `c1797de` (announce cart rejections while drawer closed).
Fix only Critical or Important findings, then re-review.

Current product catalog facts: 142 generated local product cards across 8 fixed storefront tabs (Stickers & Stamps and Washi Tape added; Refills & Converters and Gift Sets removed); strict catalog/import/Shopify pipelines remain untouched; `Paper` is populated only via genuine sketchbook/swatchbook keyword match, never padded. Generated products have one internal default selection and category quantity limits. Generated product detail pages live at `/products/local/[source]/[id]/` and must NOT show source links or descriptions. `/checkout` is browser-local only; do not add payment provider, external orders, shipping/tax promises, supplier variants, or Shopify IDs without new explicit authorization. UI is English and must not use preview/test wording. The cart now announces mixed-currency rejections while the drawer is closed (aria-live moved outside the `if (!isOpen)` guard).

For validation, run focused tests first, then `npm run test:unit`, `npm run lint`, `npx tsc --noEmit`, and visually render `/`, a generated product detail page, and `/checkout` (dev server: `npm run dev`, default `http://127.0.0.1:3000`). Save new screenshots only under `output/playwright/` and do not stage them without explicit user approval. Stage exact task-owned paths only; never bulk-stage `public`, `.superpowers`, `output`, or `test-results`.
