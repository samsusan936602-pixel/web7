# Task 4 Brief: Ferris Wheel Press adapter, taxonomy, and IP exclusion

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Constraints

- Consume only evidence from `extractGenericProduct`; do not invent facts.
- Map only reviewed source types to the eight approved categories; unmapped stays `needs-input`.
- Block licensed collaborations/third-party IP with recorded evidence/reasons.
- Preserve public SKU, currency, variants, availability evidence, original image URLs, and supplier identity.
- Strict TDD, offline fixtures, scoped commit only.

## Files

- Create `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`
- Create `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`
- Create fixtures `fwp-own-brand-product.html`, `fwp-licensed-product.html`, `fwp-unmapped-product.html`.

## Interfaces

- Consume `extractGenericProduct(html, pageUrl)`.
- Produce `parseFerrisWheelPressProduct({html, pageUrl, retrievedAt})`.
- Produce `classifyFerrisProduct(evidence)`.

## Required behavior

1. RED tests cover all eight approved categories, public SKU, option matrices, explicit currency/price scale, availability evidence, original images, supplier product identity, and unmapped `needs-input`.
2. Implement minimal deterministic source-type mapping without guessed classifications.
3. RED tests block Harry Potter, Batman, Lord of the Rings, and collaboration title/vendor/tag/URL signals, while an own-brand control stays reviewable.
4. Implement auditable exclusion reasons without silently discarding evidence.
5. Self-review false positives, taxonomy accuracy, evidence provenance, no invented specifications, and fail-closed behavior when key facts are truncated/conflicting.
6. Run adapter focused tests plus all Task 1-4 crawler tests.
7. Commit only scoped files with `git commit -m "feat: adapt Ferris Wheel Press products"`.

## Report

Write untracked `.superpowers/sdd/crawler-task-4-report.md` with RED/GREEN evidence, files, commit, self-review, and concerns. Do not commit SDD scratch files. Return status, commit, tests, concerns.
