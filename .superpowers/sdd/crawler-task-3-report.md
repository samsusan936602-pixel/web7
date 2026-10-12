# Crawler Task 3 Fix Report

Status: review findings addressed with regression-first changes.

Changes: scalar conflict resolution now covers title, description, SKU, price, currency, and URL; evidence paths identify script and nested indices; embedded JSON requires product identity; inputs and collections are bounded; price evidence and variants retain major/minor scale metadata.

TDD evidence: the review regression suite initially failed 9/10 tests. Aggregate-byte/variant-limit coverage was separately observed failing before its implementation was restored. UTF-8 byte-limit coverage failed before byte-aware bounds were added.

Verification: focused extractor suite 11/11 passed; full Task 1–3 crawler suite 47/47 passed; `npm audit --audit-level=high` reported 0 vulnerabilities; `git diff --check` passed.

Concerns: embedded storefront schemas remain intentionally narrow and no price-unit conversion is attempted.

## Re-review follow-up

- Added RED coverage rejecting nested hydration/config records whose `.product` value lacks an ID, product type marker, variants, or offers.
- Added RED coverage for 20,000 JSON-LD offers; extraction now caps offers at 256 and all evidence candidates at 128, emitting `offer-limit` and `evidence-limit` warnings.
- Verification: focused extractor suite 13/13 passed; full Task 1–3 crawler suite 49/49 passed; `npm audit --audit-level=high` found 0 vulnerabilities; `git diff --check` passed.

## Final truncation hardening

- Replaced the shared evidence budget with independent 128-record per-field/per-collection budgets.
- Scalar fields affected by offer or candidate truncation now remain unresolved with a field-specific `truncated-evidence` warning, including when all retained values agree.
- Images and variants are returned only after their corresponding evidence record is retained, guaranteeing one-to-one output/provenance cardinality.
- Verification: focused extractor suite 15/15 passed; full Task 1–3 crawler suite 51/51 passed; audit found 0 vulnerabilities; diff check passed.

## Structural truncation propagation

- Variant truncation now marks SKU, price, and currency unresolved because skipped variants may disagree.
- Graph-node, structured-script count/size/aggregate-byte, and traversal-depth truncation now mark every product scalar unresolved with field-specific truncation warnings.
- Added late-conflict regressions for 257 variants, 129 graph products, 65 structured scripts, and a skipped deep product.
- Verification: focused extractor suite 18/18 passed; full crawler suite 54/54 passed; audit found 0 vulnerabilities; diff check passed.
