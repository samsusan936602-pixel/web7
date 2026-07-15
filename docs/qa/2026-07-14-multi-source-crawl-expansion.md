# Multi-source crawl expansion QA — 2026-07-14

Execution spanned 2026-07-14 through 2026-07-15 (Asia/Shanghai). This report covers local crawler evidence only. No Shopify import, Shopify API mutation, storefront generation, publication, or deployment was performed.

## Baseline and isolation

- Baseline crawler suite at the start of the live task: `328/328` passed, exit `0`.
- Final crawler suite after the reviewed live-shape, checkpoint, evidence, human-review trust, MIME, and HTTP-OWS fixes: `373` tests, `372` passed, `0` failed, and `1` Windows `EPERM` symlink test skipped; exit `0`.
- `npm run test:unit`: `30/30` passed, exit `0`.
- `npm run lint`: exit `0`.
- `npx tsc --noEmit`: exit `0`.
- `npm run build`: exit `0`; Next.js emitted only the existing multiple-lockfile workspace-root warning.
- `npm run catalog:manifest`: exit `0`, `reviewable=0 needs-input=503 blocked=0`.
- `git diff --check`: exit `0`; Git emitted line-ending normalization warnings for pre-existing user-owned SDD files and the task-owned Markdown document, with no whitespace errors.

Production files stayed byte-for-byte isolated:

- `data/catalog/normalized/products.json` SHA-256: `A8AC9FEC037EDA331F85BF1D83A3F83DE9BA564BDF8F84589479A903F678EF90`
- `src/data/catalog.generated.ts` SHA-256: `7B2BE671C073241F07F44B0475D43490AB10009930B0898D058B3562DF00851F`

The hashes match the pre-crawl baseline. Runtime candidates, checkpoints, media, review manifests, duplicate groups, backups, `.superpowers/sdd`, `test-results`, and `tsconfig.tsbuildinfo` were not staged.

## Live commands and terminal results

All commands ran from `D:\codex-project\web7\.worktrees\slow-paper-crawler`.

- `npm run catalog:crawl -- --source ferris-wheel-press`: exit `0`, `discovered=389 written=298 blocked=0`.
- The single checkpoint-safe Ferris retry: exit `0`, `discovered=389 written=120 blocked=0`. No second Ferris retry was issued.
- The reviewed Atlas rerun: exit `0`, `discovered=58 written=49 blocked=0`.
- The single checkpoint-safe Atlas transient retry: exit `0`, `discovered=88 written=35 blocked=0`. No further Atlas retry was issued.
- `npm run catalog:crawl -- --source truphae`: exit `0`, `discovered=42 written=37 blocked=0`.
- `npm run catalog:manifest`: exit `0`, `reviewable=0 needs-input=503 blocked=0`.

Earlier fail-closed live runs exposed stale pagination, collection-alias, embedded-product, checkpoint-capacity, and Shopify endpoint MIME assumptions. Each structural issue was reproduced, fixed with RED/GREEN tests, and independently reviewed before the next live run. No policy was broadened merely to increase counts.

## Settled source checkpoints

| Source | Policy | Pages | Discovered | Completed | Failures | Media requests | Audited requests | Next page |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `ferris-wheel-press` | complete-catalog | 17 | 389 | 357 | 32 | 7,134 | 487 | none |
| `atlas-stationers` | target-bounded | 3 | 88 | 83 | 5 | 692 | 516 | retained |
| `truphae` | target-bounded | 1 | 42 | 37 | 5 | 342 | 221 | retained |

Remaining failures are explicit:

- Ferris: 27 image timeouts, 2 fetch failures, 1 Shopify CDN DNS failure, and 2 product pages deliberately kept fail-closed for conflicting title/description/price and option evidence.
- Atlas: 2 image timeouts and 3 fetch failures.
- Truphae: 4 image timeouts and 1 fetch failure.

The Ferris collection traversal completed all 17 reviewed pages and retained no next page. Atlas and Truphae each produced verified candidates and retained their next page as required by target-bounded operation.

## Verified manifest and image evidence

The final review manifest contains 503 verified current records:

| Source | Records | Status | Image refs | Unique image hashes | Longest edge >=1600 | Below 1600 |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| `ferris-wheel-press` | 383 | 383 `needs-input` | 3,116 | 2,233 | 3,020 | 96 |
| `atlas-stationers` | 83 | 83 `needs-input` | 330 | 326 | 31 | 299 |
| `truphae` | 37 | 37 `needs-input` | 167 | 167 | 167 | 0 |
| **Total** | **503** | **503 `needs-input`** | **3,613** | **2,726** | **3,218** | **395** |

Every one of the 3,613 image references remains:

- `rightsBasis: unverified`
- `visualReview: pending`
- `semanticMatch: pending`
- `watermark: null`

Technical size/hash eligibility is not human approval. None of these images is described as watermark-free. The manifest contains zero `reviewable` and zero `blocked` records because all verified candidates remain in the fail-closed `needs-input` state. `data/catalog/duplicate-groups.json` contains zero exact cross-source vendor/SKU suggestion groups.

Reviewable status now also requires a strict external reviewer trust snapshot from `SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS`. Missing or malformed configuration is an empty trust set. Candidate self-assertions, bot-like aliases, unknown authorization fields, low-resolution images mislabeled as eligible, incomplete price scale provenance, and conflicting scalar observations all remain fail-closed. Independent final reviews reported zero Critical and zero Important findings for both the checkpoint hardening and the product/image evidence pipeline.

## Publication boundary

No product was imported into Shopify. No Shopify GID was guessed. No product identity, inventory, specification, variant, review, shipping promise, or authorization was invented. No storefront catalog was regenerated from crawler candidates. No public deployment or publication occurred. Separate explicit approval is still required before any import, publication, or deployment action.
