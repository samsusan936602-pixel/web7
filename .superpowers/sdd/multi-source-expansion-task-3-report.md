# Multi-source expansion Task 3 report

## Status

Implemented a source-neutral Shopify retail adapter and wired crawler parser selection to the reviewed source adapter. No live crawl, import, publish, deploy, storefront/catalog mutation, Shopify operation, or network request was performed.

## Changes

- Added sanitized Atlas and Truphae-shaped fixtures using invented positive product/variant IDs, explicit `TEST-` SKUs, fictional fixture descriptions, canonical fixture URLs, one variant, and two identity-bound `/cdn/shop/files/` images each.
- Added `parseShopifyRetailProduct({ html, pageUrl, retrievedAt })` using `extractGenericProduct` and only the reviewed type map.
- Derived `supplier.name` from parsed Shopify vendor evidence and retained source-local supplier/variant IDs.
- Preserved generic variants and evidence while leaving `specifications` empty.
- Left unknown product types in `needs-input` without disabling otherwise stable, identity-bound pending media.
- Failed closed for missing/noncanonical/conflicting identity, missing supplier brand, extraction limits/truncation, malformed option matrices, and structurally malformed/empty variants.
- Bound each retained image to the exact canonical product URL or canonical supplier product ID; unrelated unbound JSON-LD Product images are excluded.
- Added CLI adapter lookup for `ferris-wheel-press` and `shopify-retailer`; the real crawl parser now follows `source.adapter`.
- Replaced the hard-coded candidate vendor with `parsed.supplier.name` and reject missing, blank, or non-string supplier names before artifact construction.

## TDD evidence

### RED 1: adapter absent

Command:

```text
node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs
```

Observed exit: `1`.

Observed failure:

```text
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../scripts/catalog/crawler/adapters/shopify-retailer.mjs'
```

This was the expected failure because the production adapter did not exist.

### RED 2: structurally malformed variants failed open

Command:

```text
node --test --test-name-pattern="structurally malformed" scripts/catalog/crawler/adapters/shopify-retailer.test.mjs
```

Observed exit: `1`; expected `needs-input`, actual `reviewable`.

This self-review regression proved that a non-array variants value needed explicit adapter-level fail-closed validation.

### GREEN

Focused command:

```text
node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/cli.test.mjs
```

Observed exit: `0`; `52` passed, `0` failed, `0` skipped.

Full crawler suite:

```text
npm run test:catalog-crawler
```

Observed exit: `0`; `310` passed, `0` failed, `0` cancelled, `0` skipped in `27190.0097ms`.

## Self-review

- Identity conflicts: generic conflict/limit/truncation warnings force `needs-input`; identity-relevant conflicts disable media.
- Per-image binding: only images carrying the requested canonical URL or exact canonical supplier ID survive.
- Vendor truthfulness: supplier name comes only from parsed vendor evidence; retailer identity and Ferris are never substituted.
- Unknown categories: only the brief's exact reviewed type map is accepted; unknown/case-shifted types remain `needs-input`.
- Variant safety: malformed option matrices, absent/structurally malformed variants, noncanonical variant IDs, and blank variant titles fail closed.
- Source-local identity: positive canonical supplier IDs are preserved without generating Shopify/catalog IDs.
- Specifications: always empty; no specifications are inferred from titles, descriptions, retailer names, or product types.
- Fixture hygiene: fixtures contain invented IDs and `TEST-` SKUs and encode no live inventory, availability claim, pricing fact, or product specification.

No Critical or Important findings remain after the second review.

## Independent review fix: reject conflicting variant identities and roots

Independent review found that variant validity was checked per extracted row, but canonical IDs were not required to be unique and repeated product roots were not required to describe the same variant collection. Duplicate IDs with conflicting title, SKU, or option facts could therefore remain reviewable, while different roots could be combined into a synthesized variant set.

### RED

Command:

```text
node --test --test-name-pattern="duplicate canonical|inconsistent variant collections" scripts/catalog/crawler/adapters/shopify-retailer.test.mjs
```

Observed exit: `1`; both regressions failed because the adapter returned `reviewable` instead of `needs-input`.

### Minimal fix

- Track canonical variant IDs and fail closed on every duplicate.
- Derive each variant collection from its exact generic-evidence product-root path.
- Compare stable, order-independent fingerprints containing canonical ID, title, SKU, price representation, currency, availability, and positional option values.
- Treat inconsistent repeated-root collections as malformed.
- Make both duplicate identities and inconsistent root collections `needs-input` and media-ineligible.

### GREEN and verification

Targeted regressions:

```text
node --test --test-name-pattern="duplicate canonical|inconsistent variant collections" scripts/catalog/crawler/adapters/shopify-retailer.test.mjs
```

Observed exit: `0`; `2` passed, `0` failed.

Focused suite:

```text
node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/cli.test.mjs
```

Observed exit: `0`; `54` passed, `0` failed, `0` skipped.

Full crawler suite:

```text
npm run test:catalog-crawler
```

Observed exit: `0`; `312` passed, `0` failed, `0` cancelled, `0` skipped in `143921.6994ms`.

Post-fix review confirmed variant IDs are unique within the complete extracted evidence set, repeated roots cannot contribute contradictory collections, and either condition disables media. No Critical or Important findings remain.

## Second independent review fix: make empty repeated roots visible

Second review found that collection discovery still began from variant evidence. A repeated same-identity embedded product root with `variants: []`, a non-array variants value, or no contributed variant rows was therefore invisible; the complete first root could keep the combined candidate reviewable and media-eligible.

### RED

Command:

```text
node --test --test-name-pattern="repeated matching product root" scripts/catalog/crawler/adapters/shopify-retailer.test.mjs
```

Observed exit: `1`; both the empty and malformed repeated-root regressions returned `reviewable` instead of `needs-input`.

### Minimal fix

- Discover every matching embedded product root independently from canonical `supplierProductId` identity evidence.
- Initialize an expected variant collection for each matching root before reading any variant rows.
- Require every matching root to contribute at least one valid variant fingerprint.
- Reject variant evidence from a root that is not bound to the resolved canonical supplier identity.
- Retain the prior duplicate-ID, internal-validity, and cross-root consistency checks.
- Keep every invalid root condition media-ineligible.

### GREEN and verification

Targeted regressions:

```text
node --test --test-name-pattern="repeated matching product root" scripts/catalog/crawler/adapters/shopify-retailer.test.mjs
```

Observed exit: `0`; `2` passed, `0` failed.

Focused suite:

```text
node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/cli.test.mjs
```

Observed exit: `0`; `56` passed, `0` failed, `0` skipped.

Full crawler suite:

```text
npm run test:catalog-crawler
```

Observed exit: `0`; `314` passed, `0` failed, `0` cancelled, `0` skipped in `119307.8973ms`.

Post-fix review confirmed single-root fixture products remain reviewable, all earlier duplicate and inconsistent collection cases remain fail-closed, and empty/malformed matching roots can no longer disappear from validation. No Critical or Important findings remain.
