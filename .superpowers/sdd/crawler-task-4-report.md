# Crawler Task 4 Report

## Status

Implemented the offline Ferris Wheel Press adapter, exact eight-type taxonomy mapping, auditable licensed/IP exclusions, evidence preservation, and fail-closed handling.

## RED evidence

- Initial adapter run failed with `ERR_MODULE_NOT_FOUND` for `ferris-wheel-press.mjs`, proving the new contract was not already implemented.
- The later exclusion-precedence regression failed with actual `needs-input` versus expected `blocked` when title evidence conflicted, proving the test exercised the downgrade bug.

## GREEN evidence

- Focused: `node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs` — 6 passed, 0 failed.
- Tasks 1–4: `node --test scripts/catalog/crawler/*.test.mjs scripts/catalog/crawler/adapters/*.test.mjs` — 60 passed, 0 failed.
- `git diff --check` — exit 0 (the unrelated tracked Task 2 report emitted only an existing line-ending warning).

## Files

- `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`
- `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`
- `scripts/catalog/crawler/fixtures/fwp-own-brand-product.html`
- `scripts/catalog/crawler/fixtures/fwp-licensed-product.html`
- `scripts/catalog/crawler/fixtures/fwp-unmapped-product.html`

## Self-review

- Taxonomy uses exact, case-sensitive reviewed source types; unknown or normalized-looking values remain `needs-input`.
- IP rules inspect only supplied title/vendor/tag/URL evidence and retain each matching field, value, and signal in the decision.
- A positive IP signal remains `blocked` even when unrelated generic evidence conflicts.
- The parser calls only `extractGenericProduct`; it retains the complete generic result and original image URLs, public SKU, currency/scale, variant IDs, prices, and availability.
- Specifications remain empty rather than being synthesized from marketing prose.
- Generic conflict, truncation, and limit warnings fail closed for otherwise reviewable products.

## Concerns

- Task 3 does not expose Shopify root product type, vendor, tags, or root product ID as dedicated generic fields. The adapter therefore recognizes source type and supplier ID only when they are explicitly present in preserved description evidence; otherwise it returns `needs-input`. Expanding that evidence contract belongs in Task 3 rather than parsing raw HTML in this adapter.
- Option names are recoverable only from exact variant titles in the current Task 3 contract. The adapter preserves the exact title and applies only the reviewed `Fine/Medium Nib` shape; other titles remain under a truthful `Title` option.

## Commit

Pending scoped commit at report creation time; final commit hash is returned in the task handoff.

## Rejection remediation

Task 3 prerequisite RED covered missing public Shopify root ID, product type, vendor, tags, option definitions, per-variant multi-axis values, malformed types, conflicts, and truncation. The focused suite initially failed four tests. GREEN exposes these facts with indexed provenance and preserves minor-unit price metadata without coercion.

Adapter remediation RED then failed four targeted behaviors: direct contract consumption, unmapped classification from the direct source type, vendor/tag end-to-end blocking, and query-safe URL matching. GREEN removes description-label parsing and title-derived option names, consumes the new generic fields directly, passes vendor/tags into exclusion classification, preserves exact two-axis matrices, and limits URL matching/evidence to `URL.pathname`.

Fresh remediation verification:

- Task 3 + Task 4 focused: 29 passed, 0 failed.
- Full crawler: 65 passed, 0 failed.
- `git diff --check`: exit 0; only unrelated existing line-ending warnings were printed.

Remediation commits:

- `61c0e22 feat: expose Shopify product evidence`
- Task 4 adapter fix commit pending at report append time; final hash is returned in the handoff.

Remaining concern: Shopify themes can publish logically equivalent major-unit JSON-LD and minor-unit embedded prices simultaneously. The generic extractor intentionally preserves Task 3's conservative scale-conflict behavior, so such pages remain `needs-input` rather than silently reconciling values.

## Atomic option-matrix remediation

RED evidence:

- Generic focused suite failed three new atomicity tests: a mixed valid/malformed definition leaked `Nib`, duplicate definitions resolved, and invalid variant axes left definitions resolved.
- A cross-script definition-conflict regression then failed because variant option maps survived after definitions became unresolved.
- Adapter regression failed with `reviewable` instead of `needs-input` for a declared `Fine` value paired with variant `Medium`.

GREEN behavior:

- The complete option schema is validated atomically for definition shape, non-empty string values, normalized-name uniqueness, positive/unique/contiguous positions, and complete variant axes.
- Every variant value must belong to its declared values; missing, extra, malformed, conflicting, or truncated axes clear all resolved definitions and every variant option map.
- Raw indexed option definition and variant-axis evidence remains available even when resolution fails.
- `invalid-option-matrix` is an auditable warning and forces the Ferris Wheel Press adapter to `needs-input`.

Fresh pre-commit verification: Task 3+4 focused 33 passed; full crawler 69 passed; `git diff --check` exited 0 with only unrelated existing line-ending warnings.

## Option-container remediation

RED: three tests failed for a present non-array `options` container, a `variants` array mixing `null` with a valid record, and declared options paired with empty/absent/non-array variants.

GREEN: the extractor now distinguishes absent options from malformed presence, treats every non-record variant member as an atomic matrix failure, and requires a non-empty valid variants array whenever options are declared. All cases emit `invalid-option-matrix`, clear definitions/maps, and therefore remain `needs-input` through the existing adapter warning gate. The real-shaped multi-axis control remains resolved.

Fresh pre-commit verification: Task 3+4 focused 36 passed; full crawler 72 passed; `git diff --check` exited 0 with only the unrelated existing Task 2 report line-ending warning.
