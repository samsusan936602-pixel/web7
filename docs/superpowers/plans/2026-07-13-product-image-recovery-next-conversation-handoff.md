# SLOW PAPER Product Image Recovery — Next Conversation Handoff

## Copy-ready prompt for the new conversation

```text
继续处理 D:\codex-project\web7 的 SLOW PAPER 独立站。

使用 @superpowers。首先完整阅读：

D:\codex-project\web7\.worktrees\slow-paper-crawler\docs\superpowers\plans\2026-07-13-product-image-recovery-next-conversation-handoff.md

然后完整阅读该文件列出的恢复计划和 QA 审计。严格保护现有用户改动，不要重新创建网站，不要批量提交未跟踪文件，不要重复已经完成的 160 张图片审计。

先检查 Git 状态并运行交接文件规定的基线验证。使用 TDD，按恢复计划从 Task 1 开始：先将 160 个语义不合格的概念商品从 storefront generation 中 fail-closed 隔离，恢复真实空分类状态；每个任务完成后进行独立复核，再进入下一任务。

不要因为“每分类 20 个”而降低图片和商品证据标准。未经我再次明确批准，不得导入、发布或部署 Shopify 商品，不得猜测 Shopify GID，不得虚构商品身份、库存、规格、变体、评价、物流承诺或授权。网站 UI 只用英文。
```

## Workspace state

- Repository root: `D:\codex-project\web7`
- Active implementation worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`
- Branch: `codex/slow-paper-crawler`
- Last known commit before this handoff: `8011186 test: verify local concept catalog preview`
- Local preview may still be running at `http://127.0.0.1:3000`; check before starting another server.
- `next-env.d.ts` may appear modified because Next.js regenerated it. Do not stage it unless the task explicitly requires it.

## Read these files in order

1. `docs/superpowers/plans/2026-07-13-product-image-recovery-next-conversation-handoff.md`
2. `docs/qa/2026-07-13-product-image-semantic-audit.md`
3. `docs/superpowers/plans/2026-07-13-product-image-recovery.md`
4. `docs/superpowers/plans/2026-07-13-multi-source-product-crawler.md`
5. `docs/qa/2026-07-13-product-crawler.md`
6. `docs/qa/2026-07-13-local-concept-catalog.md`

## Confirmed audit result

- 160 local concept products were reviewed from eight category contact sheets.
- Exact-product pass: **0**.
- Rejected: **160**.
- The current storefront contains 161 records: one audited Ferris Wheel Press product and 160 invalid local concepts.
- All 160 manifest records say `visualReview: "passed"`, but that check never established semantic product identity.
- Image sources: 147 Metropolitan Museum of Art records and 13 Wikimedia Commons records.
- Representative errors:
  - Met object `210036` is a pen knife, not the “Ivory Fluted Fountain Pen”.
  - Met object `250602` is a stylus, not the “Verdigris Round Fountain Pen”.
- The archive images may remain as inspiration evidence, but must not be sellable product images.

## Audit artifacts

- Editable Figma audit board: https://www.figma.com/design/XpccQ70FcgOCDwT8lA75tY
- Figma audit root node: `2:2`
- Local item decisions: `output/audits/2026-07-13-product-image-review/audit-results.json`
- Local contact sheets: `output/audits/2026-07-13-product-image-review/*.png`
- Local report: `output/audits/2026-07-13-product-image-review/audit-report.md`
- Rendered Figma QA screenshot: `output/audits/2026-07-13-product-image-review/figma-audit-board.png`

The full audit has already been performed. Do not spend the next conversation re-reviewing the same 160 thumbnails unless the source data changes.

## Root cause in code

- `scripts/catalog/concepts/generate.mjs` generates SLOW PAPER product identities, local SKUs, prices, and variants around archive images.
- `scripts/catalog/concepts/validate-concepts.mjs` accepts `visualReview: "passed"` without an exact-product evidence record.
- `scripts/catalog/generate-storefront.mjs` merges all generated concepts into the live local storefront output.
- `tests/local-concept-batch.spec.ts` currently treats “20 products per category” as success and therefore protects the wrong behavior.

## Immediate next task

Execute **Task 1** from `2026-07-13-product-image-recovery.md` using TDD:

1. Add failing unit tests proving rejected or missing semantic reviews are excluded.
2. Add failing browser assertions for one audited Fountain Pen and truthful empty states elsewhere.
3. Create `data/catalog/concepts/semantic-review.json` with all 160 audit decisions as rejected.
4. Make concept/storefront generation fail closed.
5. Regenerate outputs; expected storefront product count is 1.
6. Run focused tests, lint/type checks as appropriate, and browser/visual verification.
7. Request an independent task review before committing only the exact Task 1 files.

Do not delete the archive datasets in Task 1. Separation/migration is Task 3 and must be independently reviewed.

## Git safety

At handoff time, the worktree already contained unrelated user/scratch changes and generated files similar to:

```text
 M .superpowers/sdd/task-2-report.md
 M .superpowers/sdd/task-5-brief.md
 M .superpowers/sdd/task-6-brief.md
 M next-env.d.ts
 ?? .superpowers/sdd/crawler-task-*.md
 ?? .superpowers/sdd/progress.md
 ?? .superpowers/sdd/task-*.md
 ?? test-results/
 ?? tsconfig.tsbuildinfo
```

Preserve them. Never use `git add .`, `git add -A`, destructive checkout, reset, or cleanup. Stage explicit task files only.

## Baseline commands

Run before Task 1 and record results:

```powershell
Set-Location D:\codex-project\web7\.worktrees\slow-paper-crawler
git status --short
git branch --show-current
git log -5 --oneline
node --test scripts/catalog/concepts/*.test.mjs scripts/catalog/*.test.mjs
npm run test:catalog-crawler
npm run test:unit
npm run lint
npx tsc --noEmit
npm run build
```

Run the full Playwright suite after containment is implemented; several existing concept-count tests are expected to fail before their TDD update because they encode the invalid 20-per-category behavior.

## Product and publication rules

- Empty category states are valid and preferable to false inventory.
- Every replacement needs a canonical product page, exact image URL, source-backed title/options/specifications, rights evidence, and human semantic approval.
- An open archive licence proves reuse rights for the image, not that the image depicts a newly named SLOW PAPER product.
- Local SKU and store-set price are permitted only as clearly local fields after product identity is proven.
- Variants must reflect real source options; otherwise use one `Default` variant.
- Keep all visible storefront copy in English.

## Decisions still requiring the user

Do not infer or silently fill these:

- Shopify store/organization and final catalog ownership.
- Explicit permission to import, publish, or deploy products.
- Supplier/manufacturer authorization for product media and resale claims.
- Final returns, shipping, privacy, warranty, and jurisdiction policy facts.
- Payment provider, merchant entity, settlement currency, tax, and checkout activation.
- Analytics/consent vendors, measurement IDs, retention policy, and advertising consent scope.
- Final production inventory source and fulfillment commitments.

Until these are decided, keep Shopify, checkout, payment, analytics, and legal-policy changes local and non-operational.

## Completion definition for the recovery phase

- Rejected/unreviewed concepts in storefront output: 0.
- Every visible product has exact-product evidence and recorded reuse authorization.
- Category counts and empty states are truthful.
- Desktop and mobile purchase-path tests pass.
- No invented product claims or unsupported variants remain.
- No Shopify mutation occurs without a fresh explicit approval.
- Final QA documents record test commands, visual evidence, and any unresolved business decisions.
