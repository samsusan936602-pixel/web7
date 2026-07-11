# Task 4 report: Malibu Blush normalization

Date: 2026-07-11

## Result

Task 4 is complete for the sole Task 3 accepted parent, `limited-edition-the-carousel-fountain-pen-malibu-blush`. The five Task 3 blocked parents remain excluded.

The canonical catalog contains one Desk Writing product, two nib variants and five exact manifest images. Its scope remains local draft storefront preparation only; this task does not authorize Shopify import, publication or sale.

## Normalized facts

- Internal product ID: `sp-dw-0001`
- Fine variant: `SP-DW-0001-MALIBU-F`; supplier SKU `CRSL-F-MB`; unavailable; USD 22
- Medium variant: `SP-DW-0001-MALIBU-M`; supplier SKU `CRSL-M-MB`; available; USD 22
- `compareAtPrice` is omitted because the official response does not provide it and the canonical contract makes it optional.
- Materials: acrylic-blend body and steel nib
- Nib widths: 0.7 mm fine and 1.0 mm medium
- Length: 128 mm (5.04 in), capped and posted
- Filling system: standard international converter
- Weight: 44 g
- Safety notes: the product-specific audit in `data/catalog/raw/fwp-safety-evidence-2026-07-11.json` records `no-warnings-observed`. It binds the decision to the exact handle, supplier product ID, official product URL and official-response evidence path. This is an absence-of-observed-warning record, not a safety claim.

The description is original SLOW PAPER copy and contains no unsupported environmental, safety, origin, archival or performance claims.

## Validator corrections

- Empty catalogs fail by default. `--allow-empty` is an explicit exception for a known blocked/test state.
- Optional `compareAtPrice` may be omitted; when present it must be at least the price and within USD 59.99.
- Canonical source-warning metadata and auditable source/safety evidence paths are required. The validator parses both JSON files, matches product identity and source URL, and requires `sourceWarnings` to exactly match the audited warning array. An evidence warning also independently requires non-empty `safetyNotes`.
- Hard gates cover duplicate handles/SKUs, category, rights, product/image provenance, images, variants, options, specifications, materials, price, supplier identifiers, image mapping, and source-warning safety notes.

## TDD and verification

The correction tests were observed failing before implementation for empty catalogs, optional compare-at price, evidence paths, and canonical warning metadata.

Observed final commands and results:

```text
$ node --test scripts/catalog/validate-catalog.test.mjs
tests 15
pass 15
fail 0
exit 0

$ node scripts/catalog/validate-catalog.mjs
PASS products=1 variants=2 images=5 categories={"Letter Writing":0,"Journaling":0,"Planner":0,"Desk Writing":1,"Gift Sets":0} validation-errors=0
exit 0

$ node scripts/catalog/validate-images.mjs
PASS products=1 images=5 missing-provenance=0 duplicate-hashes=0 below-1600=0
exit 0
```

Task 4 Step 5 is checked from this observed catalog-gate PASS, not an expected result.
