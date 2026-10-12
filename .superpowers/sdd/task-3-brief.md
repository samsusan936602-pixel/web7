# Task 3 Brief: Generic public-evidence extractor

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Constraints

- Parse only public structured/DOM evidence from an allowlisted page.
- Never synthesize missing facts; missing SKU remains `null`; conflicts produce warnings and unresolved values.
- Reject unsafe URL schemes and preserve per-field evidence.
- Strict RED → GREEN → REFACTOR; no live network.
- Commit only task files.

## Files

- Create `scripts/catalog/crawler/extract-generic.mjs`
- Create `scripts/catalog/crawler/extract-generic.test.mjs`
- Create `scripts/catalog/crawler/fixtures/product-jsonld.html`
- Create `scripts/catalog/crawler/fixtures/product-variants.html`
- Create `scripts/catalog/crawler/fixtures/product-conflict.html`
- Modify `package.json` and `package-lock.json` only to add Cheerio as a development dependency.

## Interface

Produce `extractGenericProduct(html, pageUrl)` returning `{fields, variants, images, evidence, warnings}` without invented defaults.

## Required steps

1. Add Cheerio as a dev dependency with `npm install --save-dev cheerio`.
2. Write failing tests for JSON-LD Product/Offer extraction, embedded Shopify-style variants, protocol-relative image normalization, highest-width image selection, evidence paths, and missing SKU as `null`.
3. Run `node --test scripts/catalog/crawler/extract-generic.test.mjs` and verify correct RED.
4. Implement minimal JSON-LD and embedded JSON extraction with source evidence and no prose synthesis.
5. Rerun tests to GREEN.
6. Add failing tests proving disagreeing prices/currencies create warnings and no resolved price/currency.
7. Implement conflict handling; rerun tests and `npm audit`, requiring no high/critical vulnerabilities.
8. Self-review script-data parsing, unsafe URL schemes, prototype pollution/untrusted JSON shapes, fact provenance, null handling, and bounded input behavior. Add RED regression tests before changes.
9. Commit with `git commit -m "feat: extract public product evidence"`.

## Report

Write `.superpowers/sdd/task-3-report.md` with status, changed files, RED/GREEN evidence, audit result, commit, self-review, and concerns. Return only status, commit, one-line tests, concerns.
