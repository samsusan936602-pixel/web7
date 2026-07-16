# Copyable SLOW PAPER continuation prompt

```text
Continue the SLOW PAPER work in `D:\codex-project\web7\.worktrees\slow-paper-crawler` on branch `codex/slow-paper-crawler`.

First read `docs/superpowers/plans/2026-07-16-slow-paper-next-conversation-handoff.md` completely. Follow every binding boundary in it. Then run `git status --short`; preserve all existing tracked and untracked changes, never reset/clean/checkout/restore, and never bulk-stage.

Use Superpowers and TDD. Before any new feature work, independently review the still-required commits stated in the handoff: `61ce464`, `b99a5d7`, `e0536f1`, `aa8fe17`, and `c1797de`. Fix only Critical or Important findings, then re-review.

Key boundaries: keep the 142 generated local product cards and exactly eight fixed storefront tabs; Paper must be genuine sketchbook/swatchbook matches only; strict catalog/import/Shopify pipelines remain untouched; generated detail pages must never expose source links, supplier identifiers, supplier variants, or external descriptions; browser-local checkout remains local only. The formal seven-day returns policy and presentational footer payment marks are approved, but they do not authorize payment integration, payment collection, external orders, shipping/tax promises, or Shopify IDs. Customer-facing UI is English and must not use preview/test/demo wording.

Run focused tests first, then `npm run test:unit`, `npm run lint`, and `npx tsc --noEmit`. When visual work changes, render `/`, a generated local product detail page, and `/checkout` at `http://127.0.0.1:3000`; also check 390px mobile when touching responsive UI. Save new screenshots only under `output/playwright/`, and do not stage them without explicit approval. Stage exact task-owned paths only; never bulk-stage `public`, `.superpowers`, `output`, or `test-results`.
```
