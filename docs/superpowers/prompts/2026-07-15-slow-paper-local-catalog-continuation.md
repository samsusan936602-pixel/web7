Continue the SLOW PAPER work in `D:\codex-project\web7\.worktrees\slow-paper-crawler` on branch `codex/slow-paper-crawler`.

First completely read `docs/superpowers/plans/2026-07-15-local-catalog-and-checkout-next-conversation-handoff.md`. Follow its binding boundaries exactly. Then inspect `git status --short`; preserve all existing tracked and untracked user changes, never reset/clean/restore, and never bulk-stage.

Use Superpowers and TDD. Before new feature work, independently review checkout commit `61ce464` using `.superpowers/sdd/local-order-task-2-report.md` and `git diff 427633f..61ce464`. Fix only Critical or Important findings, then re-review.

Current product catalog facts: 72 generated local product cards; strict catalog/import/Shopify pipelines remain untouched; `Paper` must remain empty rather than padded. Generated products have one internal default selection and category quantity limits. `/checkout` is browser-local only; do not add payment provider, external orders, shipping/tax promises, supplier variants, or Shopify IDs without new explicit authorization. UI is English and must not use preview/test wording.

For validation, run focused tests first, then `npm run test:unit`, `npm run lint`, `npx tsc --noEmit`, and visually render `/` and `/checkout`. Save new screenshots only under `output/playwright/` and do not stage them without explicit user approval.
