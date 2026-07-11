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
- Safety notes: none recorded for this fountain pen in the product candidate evidence; the canonical record requires `sourceWarnings`, `sourceEvidencePath`, and `safetyEvidencePath`, and the validator requires both evidence files to resolve.

The description is original SLOW PAPER copy and contains no unsupported environmental, safety, origin, archival or performance claims.

## Validator corrections

- Empty catalogs fail by default. `--allow-empty` is an explicit exception for a known blocked/test state.
- Optional `compareAtPrice` may be omitted; when present it must be at least the price and within USD 59.99.
- Canonical source-warning metadata and auditable source/safety evidence paths are required.
- Hard gates cover duplicate handles/SKUs, category, rights, product/image provenance, images, variants, options, specifications, materials, price, supplier identifiers, image mapping, and source-warning safety notes.

## TDD and verification

The correction tests were observed failing before implementation for empty catalogs, optional compare-at price, evidence paths, and canonical warning metadata.

Final commands:

```text
node --test scripts/catalog/validate-catalog.test.mjs
node scripts/catalog/validate-catalog.mjs
node scripts/catalog/validate-images.mjs
```

Expected catalog summary: one product, two variants, five images, one Desk Writing product, zero errors.
