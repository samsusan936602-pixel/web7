# Authorization-neutral product image QA

Date: 2026-07-14

## Scope and policy assertions

This audit covers the authorization-neutral image-policy change from base commit `8b0e5a47ba1e1c228f8f1a580176a72886b011f7`. The reviewed code implementation range is `a26f3de..928deba`; the ending commit is the final code-fix commit, and this QA documentation commit is intentionally outside that reviewed code range because it cannot contain its own hash.

Licensed-product and collaboration signals are informational. An `unverified` rights value does not prevent collection or local storefront use. Image approval still requires at least three distinct, fully decoded, hash-verified, provenance-bound exact-product images; each image must be at least 1600 pixels on the longest edge and have no visible watermark, and the approval must include recorded human review. A crawl or manifest is not approval. Shopify import or publication remains prohibited without separate explicit approval.

No live crawl, actual import, Shopify or other API call, publication, or deployment occurred during this audit. The existing 160 semantic decisions were validated but were not regenerated or manually re-audited.

## Reproducible verification evidence

All commands were run from the repository root in PowerShell.

| Command | Exit code | Result |
| --- | ---: | --- |
| `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/validate-catalog.test.mjs scripts/catalog/generate-storefront.test.mjs` | 0 | 73 focused tests passed; 0 failed, skipped, cancelled, or todo. This includes authorized candidate compatibility, truthful storefront rights notes, exact media policy and redirect rejection, persisted media audit events, and the realistic three-image dry run. |
| `npm run test:catalog-crawler` | 0 | 263 tests passed; 0 failed, skipped, cancelled, or todo. |
| `node --test scripts/catalog/*.test.mjs scripts/catalog/concepts/*.test.mjs` | 0 | 124 tests discovered: 123 passed, 1 skipped because Windows denied test-only final symlink creation with `EPERM`; 0 failed, cancelled, or todo. |
| `node scripts/catalog/concepts/validate-semantic-review.mjs` | 0 | `PASS reviews=160 approved=0 rejected=160`; the recorded review counts are unchanged. |
| `node scripts/catalog/concepts/validate-concepts.mjs --allow-empty` | 1 | The specified command did not validate the catalog: `--allow-empty` was treated as an input path and produced `ENOENT`. The validator requires a catalog path and does not implement this flag. |
| `node scripts/catalog/concepts/validate-concepts.mjs data/catalog/concepts/products.json` | 0 | Correct documented invocation: `PASS products=0`; all eight category counts are 0, confirming generated concept products remain empty. |
| `npm run test:unit` | 0 | 30 tests passed; 0 failed, skipped, cancelled, or todo. Node emitted existing module-type warnings. |
| `npm run lint` | 0 | ESLint completed with no reported errors or warnings. |
| `npx tsc --noEmit` | 0 | TypeScript completed with no diagnostics. |
| `npm run build` | 0 | Next.js compiled, typechecked, and generated 13/13 static pages. It emitted the existing multiple-lockfile workspace-root warning. |
| `npx playwright test` (first attempt) | 1 | Tests did not start because a 90-minute-old Next development server for this worktree held the project development lock. The server process tree (PIDs 37452, 18084, and 39228) was stopped after its worktree command lines and start time were verified. |
| `npx playwright test` (clean retry) | 0 | 63 tests passed in 3.6 minutes. The suite covered English-only footer and policy pages and truthful empty storefront states. Next.js emitted the existing multiple-lockfile warning; Node emitted `NO_COLOR`/`FORCE_COLOR` warnings. |

The exact mandated `--allow-empty` concept-validator command is therefore a documentation/plan invocation defect, not a hidden passing result. The path-based validator run supplies the requested empty-catalog evidence without changing production code.

## Audit conclusion

Crawler, catalog/concept, unit, lint, typecheck, build, and browser regressions passed with zero test failures on their valid invocations. The final focused fix suite and affected complete suites also passed with zero failures; one catalog test was skipped only because Windows denied test-only symlink creation. The unchanged semantic review contains 160 decisions: 0 approved and 160 rejected. The storefront regression remains English-only and preserves truthful empty states. The only command-level concern is the unsupported `--allow-empty` invocation recorded above.
