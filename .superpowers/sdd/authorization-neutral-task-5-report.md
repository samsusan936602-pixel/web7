# Authorization-neutral Task 5 report

Status: **DONE_WITH_CONCERNS**

## Commit

- `06b7526` — `docs: audit authorization neutral image workflow`
- Base: `8b0e5a47ba1e1c228f8f1a580176a72886b011f7`
- Range: `8b0e5a47ba1e1c228f8f1a580176a72886b011f7..06b7526`

## Changed files

- `docs/catalog/product-crawler.md`
- `docs/qa/2026-07-14-authorization-neutral-product-images.md`

Only these two Task 5 files were staged and committed. Existing unrelated modified and untracked files were preserved.

## Verification evidence

| Command | Exit | Exact result/count |
| --- | ---: | --- |
| `npm run test:catalog-crawler` | 0 | `tests 258`, `pass 258`, `fail 0`, `skipped 0`, `cancelled 0`, `todo 0`. |
| `node --test scripts/catalog/*.test.mjs scripts/catalog/concepts/*.test.mjs` | 0 | `tests 122`, `pass 121`, `fail 0`, `skipped 1`, `cancelled 0`, `todo 0`. |
| `node scripts/catalog/concepts/validate-semantic-review.mjs` | 0 | `PASS reviews=160 approved=0 rejected=160`. Counts were validated unchanged; the 160 decisions were not regenerated or manually re-audited. |
| `node scripts/catalog/concepts/validate-concepts.mjs --allow-empty` | 1 | `ENOENT: no such file or directory, open 'D:\codex-project\web7\.worktrees\slow-paper-crawler\--allow-empty'`. |
| `node scripts/catalog/concepts/validate-concepts.mjs data/catalog/concepts/products.json` | 0 | `PASS products=0 categories={"Fountain Pens":0,"Inks":0,"Ballpoint & Rollerball Pens":0,"Paper":0,"Desk Accessories":0,"Leather Accessories":0,"Refills & Converters":0,"Gift Sets":0}`. |
| `npm run test:unit` | 0 | `tests 30`, `pass 30`, `fail 0`, `skipped 0`, `cancelled 0`, `todo 0`; existing module-type warnings were emitted. |
| `npm run lint` | 0 | ESLint completed with no reported errors or warnings. |
| `npx tsc --noEmit` | 0 | No diagnostics. |
| `npm run build` | 0 | Compiled successfully, TypeScript finished, static pages `13/13`; existing multiple-lockfile workspace-root warning was emitted. |
| `npx playwright test` (first attempt) | 1 | Tests did not start: a same-worktree Next development server held the development lock. Its command lines and 2026-07-14 00:02:49 start time were verified; PIDs 37452, 18084, and 39228 were stopped. |
| `npx playwright test` (clean retry) | 0 | `63 passed (3.6m)`; suite included the English-only footer/policy assertion and truthful storefront-state coverage. Existing Next workspace-root and Node color warnings were emitted. |
| `git diff --check -- docs/catalog/product-crawler.md docs/qa/2026-07-14-authorization-neutral-product-images.md` | 0 | No whitespace errors; Git printed only its LF-to-CRLF working-copy warning. |
| `git diff --cached --check` | 0 | No whitespace errors. |

## Policy audit

The operator documentation now states in English that licensed/collaboration signals are informational and `unverified` rights do not prevent collection or local storefront use. It retains the required image gates: exact product identity, a 1600-pixel longest edge, no visible watermark, distinct decoded files, provenance, and recorded human review. It also states that neither a crawl nor a manifest is approval and that Shopify import/publication needs separate explicit approval.

No live crawl, actual import, Shopify or other API mutation, publication, or deployment occurred.

## Self-review

- Confirmed the staged and committed set contained exactly the two Task 5 documentation files.
- Confirmed the QA document records every mandated command, including the failed exact invocation rather than replacing or hiding it.
- Confirmed the corrected, previously documented path-based concept validator establishes zero generated products without production-code changes.
- Confirmed all user-facing policy wording added by Task 5 is English.

## Concerns

1. The brief's exact command `node scripts/catalog/concepts/validate-concepts.mjs --allow-empty` is invalid for this validator. The CLI requires its catalog path at `process.argv[2]` and has no `--allow-empty` handling, so the exact command exits 1. Production code was not changed to make the brief pass. The valid path-based invocation exits 0 and confirms all eight generated concept categories remain empty.
2. The first Playwright attempt was blocked by a stale, 90-minute-old same-worktree Next development process. After verified cleanup, a fresh complete retry passed 63/63. This was an environmental startup collision, not a test assertion failure.

## Review-fix follow-up

The Task 5 review found that the initial documentation listed image-quality gates without explicitly stating the minimum three-image requirement. Both Task 5 policy statements now require **at least three distinct, fully decoded, hash-verified, provenance-bound exact-product images**. They also retain the requirements that each image has at least 1600 pixels on its longest edge and no visible watermark and that approval includes recorded human review. The QA command evidence, including the `--allow-empty` exit 1 and the corrected path-based exit 0, remains unchanged.

Review-fix commit: `e336569` — `docs: clarify three-image approval gate`.

Focused verification after the review fix:

- Exact required-text search across both Task 5 documents: exit 0; one match in each document.
- Search for the recorded `validate-concepts.mjs --allow-empty` evidence: exit 0.
- Search for the corrected `validate-concepts.mjs data/catalog/concepts/products.json` evidence: exit 0.
- `git diff --check -- docs/catalog/product-crawler.md docs/qa/2026-07-14-authorization-neutral-product-images.md`: exit 0; only the existing LF-to-CRLF working-copy warnings were emitted.
