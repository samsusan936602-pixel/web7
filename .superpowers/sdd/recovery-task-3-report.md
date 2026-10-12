# Recovery Task 3 implementation report

## Status

Implemented and self-reviewed. Not staged or committed. Independent review remains required before any commit.

## Representation decision

The inspiration datasets preserve every original record and original field in the same array order, then append exactly two record-level classification fields:

- `sourceKind: "archive-inspiration"`
- `nonCommerce: true`

This representation makes the non-commerce boundary machine-readable while retaining a mechanically lossless mapping. Removing only those two appended fields from each copied record produces deep equality with the corresponding original dataset and the same canonical SHA-256 checksum.

## RED evidence

Command:

```powershell
node --test scripts/catalog/concepts/generate.test.mjs
```

Observed before the production change: 7 tests run, 6 passed, 1 failed. The new test `storefront excludes archive inspiration even when every review passes` failed for the intended reason: `buildConceptProducts` returned a generated `local-concept` product instead of `[]` for a record marked `sourceKind: "archive-inspiration"`, despite passing technical and semantic reviews.

## GREEN and refactor evidence

Minimal implementation: filter `sourceKind: "archive-inspiration"` records before semantic-approval filtering and generation. Refactor only split the filter/map chain for readability.

Final command and result:

```powershell
node --test scripts/catalog/concepts/generate.test.mjs
```

Result: 7 tests run, 7 passed, 0 failed.

Required count command:

```powershell
node -e "const p=require('./data/catalog/inspiration/products.json'); if(p.length!==160) process.exit(1)"
```

Result: exit 0; inspiration product count is 160.

Task-scoped `git diff --check` also completed successfully. Git emitted only the repository's existing Windows line-ending notices.

## Exact data-loss comparison

The comparison parsed each original and copied JSON array, asserted equal counts, asserted both classification fields on every copied record, removed exactly those two fields, and used `assert.deepEqual` against the original. It then compared SHA-256 hashes of deterministic `JSON.stringify` output.

### Products

- Original records: 160
- Inspiration records: 160
- Original byte SHA-256: `1d884e578f2df220c87cc4fda6416c0e5a9efaf3370b2883c1bbeb22a9e6a9a6`
- Inspiration byte SHA-256: `6be1c84111a859171d4e5824623e4254cd552d99e32626ecbff46cbfeccf4e5b`
- Original canonical SHA-256: `82ea564c5d6c432b6fa2d0c7b880dcfc20aacf25cdd9cc39924fae05d41cd10a`
- Stripped-copy canonical SHA-256: `82ea564c5d6c432b6fa2d0c7b880dcfc20aacf25cdd9cc39924fae05d41cd10a`
- Deep equality after stripping classification fields: true

### Image manifest

- Original records: 160
- Inspiration records: 160
- Original byte SHA-256: `1543ce35d9dccb0dcc9119df662994b815bf99e8afc3b54ae937d108f497c48e`
- Inspiration byte SHA-256: `219b7290e8f0665cedb8264100e62cca1eb5be09c50b1e75ba3e04997565b181`
- Original canonical SHA-256: `76a955d8d78e8c3176de6f342adad3e9a0b84dbc82e348eb588aef626085e1ac`
- Stripped-copy canonical SHA-256: `76a955d8d78e8c3176de6f342adad3e9a0b84dbc82e348eb588aef626085e1ac`
- Deep equality after stripping classification fields: true

The original concept files have no Git diff and retain their pre-migration byte hashes shown above. No original record was deleted or modified.

## Files changed

- Created `data/catalog/inspiration/products.json`
- Created `data/catalog/inspiration/image-manifest.json`
- Created `data/catalog/inspiration/README.md`
- Modified `scripts/catalog/concepts/generate.mjs`
- Modified `scripts/catalog/concepts/generate.test.mjs`
- Modified `docs/qa/2026-07-13-product-image-semantic-audit.md`
- Created this implementation report

No task brief or progress file was modified. Existing unrelated tracked and untracked changes were preserved.

## Self-review

- The generator boundary is fail closed for `archive-inspiration` before approval processing.
- The regression test uses real generator inputs and demonstrates that semantic approval and a technical pass cannot override the source classification.
- Both inspiration files carry explicit non-commerce classification on all 160 records.
- The README is English and separates allowed internal inspiration/audit use from prohibited commerce, product-feed, inventory, checkout, merchant-import, and publication use.
- The audit document records the separation, preserved-evidence rationale, and future removal gate.
- Existing synthetic product-like fields are explicitly described as rejected historical evidence, not verified commerce facts.
- No image review was repeated; no product data was invented; no UI, network, Shopify, publication, or deployment action occurred.
- No files were staged or committed.

## Concerns

- Independent review is still required before staging or committing.
- The original concept datasets intentionally remain present. Their removal is out of scope and must occur only in a separate reviewed migration after another mechanical comparison.

## Independent-review fix cycle

### Review findings addressed

- Closed the critical gap where an otherwise eligible raw product could reference a manifest image classified as archive inspiration and still generate a storefront product.
- Replaced the exact `sourceKind` blacklist with one centralized conservative eligibility predicate used for both raw products and referenced manifest images.
- Records with both `sourceKind` and `nonCommerce` absent remain eligible for the legacy path. Any record with either field explicitly present is excluded until a future classification is deliberately supported.
- Kept genuinely missing manifest references in the existing validation path; the eligibility check excludes an image only when the referenced record exists and is explicitly classified.

### Fix RED evidence

After adding independent raw and manifest tests, but before changing production code:

```powershell
node --test scripts/catalog/concepts/generate.test.mjs
```

Result: 10 tests run, 7 passed, 3 failed.

The intended failures were:

- `storefront fails closed for every explicit raw-product classification`: a raw record with standalone `nonCommerce: true` generated a storefront product.
- `storefront excludes an archive inspiration image referenced by an otherwise eligible product`: an archive-classified manifest record generated a storefront product when the raw product and semantic review were otherwise eligible.
- `storefront fails closed for every explicit referenced-image classification`: a manifest record with standalone `nonCommerce: true` generated a storefront product.

The raw and manifest classification matrices also cover contradictory `sourceKind: "archive-inspiration"` plus `nonCommerce: false`, and unknown `sourceKind: "future-unreviewed-source"`. The contradictory raw archive case was already excluded by the old exact blacklist; the matrix as a whole failed before the generalized predicate because the standalone and unknown cases remained eligible.

### Fix GREEN evidence

Targeted suite after implementation:

```powershell
node --test scripts/catalog/concepts/generate.test.mjs
```

Result: 10 tests run, 10 passed, 0 failed.

Full requested catalog suite:

```powershell
node --test scripts/catalog/concepts/*.test.mjs scripts/catalog/*.test.mjs
```

Result: 73 tests run, 73 passed, 0 failed. This includes the existing `invalid source records fail before generation` missing-image assertion, confirming that a genuinely missing manifest image still produces the existing validation error.

### Post-fix lossless verification

- Products remained 160 original = 160 inspiration; stripped-copy deep equality remained true; canonical SHA-256 remained `82ea564c5d6c432b6fa2d0c7b880dcfc20aacf25cdd9cc39924fae05d41cd10a`.
- Image manifest remained 160 original = 160 inspiration; stripped-copy deep equality remained true; canonical SHA-256 remained `76a955d8d78e8c3176de6f342adad3e9a0b84dbc82e348eb588aef626085e1ac`.
- Original products byte SHA-256 remained `1d884e578f2df220c87cc4fda6416c0e5a9efaf3370b2883c1bbeb22a9e6a9a6`.
- Original image-manifest byte SHA-256 remained `1543ce35d9dccb0dcc9119df662994b815bf99e8afc3b54ae937d108f497c48e`.
- Original concept data Git diff remained clean; task-scoped `git diff --check` passed.

### Post-fix self-review

- `isCommerceEligibleSourceRecord` is the single classification policy for both raw and image records.
- The policy checks property presence rather than truthiness, so `nonCommerce: false`, an unknown explicit source kind, or contradictory flags cannot silently opt into commerce.
- `hasOnlyCommerceEligibleImages` allows a missing lookup to continue to schema validation, but excludes any referenced manifest record that exists and carries an explicit classification.
- The independent manifest regression test uses an unclassified eligible raw product, preventing the raw gate from short-circuiting the image assertion.
- The raw archive test now uses an unclassified image, independently proving the raw gate.
- Existing unclassified product and image fixtures continue to generate normally, preserving the legacy path.
- Audit wording was minimally corrected to state that both explicitly classified raw records and referenced manifest images are rejected.
- No inspiration data record, original concept data file, task brief, or progress file was changed during the fix cycle. No staging or commit occurred.

### Remaining concern after fixes

- The fixes require independent re-review before staging or committing.
