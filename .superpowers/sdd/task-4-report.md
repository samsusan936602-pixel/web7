# Task 4 report: Malibu Blush normalization

Date: 2026-07-11

## Result

Task 4 is blocked at fact completeness. `data/catalog/normalized/products.json` remains `[]`; no product was fabricated or normalized from incomplete evidence.

Only `limited-edition-the-carousel-fountain-pen-malibu-blush` was evaluated. The five other Task 3 blocked handles were strictly excluded.

## Verified facts available

- Supplier product ID: `6767942860894`
- Supplier variants: Fine Nib (`CRSL-F-MB`, unavailable) and Medium Nib (`CRSL-M-MB`, available)
- Official price: USD 22.00 for both variants
- Supported construction/specification facts: acrylic-blend gloss body, steel nib, 0.7 mm fine / 1.0 mm medium, 128 mm capped and posted, standard international converter, 44 g
- Five exact Task 3 manifest images with complete provenance and local paths

## Missing required facts

- Compare-at price: the official response records only the selling price. A compare-at value cannot be inferred or duplicated from the selling price without source evidence.
- Package/piece count: the source evidence does not explicitly state the sellable package count required by the Task 4 brief.

The source-register row is therefore `needs-facts`. These two fields must be supplied by Ferris Wheel Press or another auditable official source before the product can enter the normalized catalog.

## Validator

`scripts/catalog/validate-catalog.mjs` implements hard failures for duplicate handles/SKUs, invalid categories, incomplete source provenance, unsupported rights bases, missing images/variants/materials/specifications, invalid or missing variant options, missing supplier SKUs, invalid prices and compare-at prices, broken image mappings, and missing safety notes when source warnings are declared.

TDD evidence:

```text
RED: node --test scripts/catalog/validate-catalog.test.mjs
     failed with ERR_MODULE_NOT_FOUND before validator implementation

GREEN: node --test scripts/catalog/validate-catalog.test.mjs
       tests 6, pass 6, fail 0
```

The catalog gate passes the intentionally empty canonical catalog and reports zero records rather than presenting the blocked product as publication-ready.
