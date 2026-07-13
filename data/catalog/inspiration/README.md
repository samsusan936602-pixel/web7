# Archive inspiration data

This directory preserves the 160 historical archive image pairings that were removed from storefront eligibility by the 2026-07-13 product-image semantic audit. Every copied record is marked with:

- `sourceKind: "archive-inspiration"`
- `nonCommerce: true`

## Allowed use

These records may be used as internal visual-research evidence, historical reference, moodboard material, or provenance for the completed audit. Archive licence and technical-review fields remain evidence about the source image only.

## Prohibited commerce use

These records must not be used to create, enrich, list, advertise, import, publish, or sell a product. They must not enter storefront generation, product feeds, inventory, variants, SKUs, pricing, checkout, or merchant-platform data. A technical image pass, an open archive licence, or a future semantic approval does not remove this restriction.

The preserved titles, prices, descriptions, materials, specifications, options, and pairings are historical evidence of the rejected concept dataset. They are not verified product facts and must not be presented as commerce claims. Returning any product to the storefront requires a new source-backed product record and the full replacement approval gate documented in `docs/qa/2026-07-13-product-image-semantic-audit.md`.

The original files remain in `data/catalog/concepts/` during this migration stage. They may be removed only in a separate, reviewed migration after record counts and deterministic content checks prove the inspiration copies are lossless apart from the two explicit classification fields.
