# SLOW PAPER Merchant Review Summary

Generated from the repository evidence on 2026-07-11. This is an import-readiness audit, not merchant approval and not authorization to import or publish.

## Decision

**Shopify import is blocked pending explicit merchant approval.** The current rights evidence permits supplier-authorized assets to be used for SLOW PAPER's local draft storefront preparation only. It does not establish permission for Shopify import or publication. No Shopify Product GID or Variant GID has been created, inferred, or guessed.

## Reviewed catalog

| Measure | Result |
|---|---:|
| Normalized parent products | 1 |
| Sellable variants | 2 |
| Validated local images | 5 |
| Variant price range | USD $22.00–$22.00 |
| Shopify draft CSV rows | 6 (2 variant rows and 4 additional-image rows) |

Category distribution in `data/catalog/normalized/products.json`:

| Category | Normalized parents | Minimum gate | Shortfall |
|---|---:|---:|---:|
| Letter Writing | 0 | 6 | 6 |
| Journaling | 0 | 6 | 6 |
| Planner | 0 | 6 | 6 |
| Desk Writing | 1 | 6 | 5 |
| Gift Sets | 0 | 6 | 6 |

Only `limited-edition-the-carousel-fountain-pen-malibu-blush` is normalized. Its Fine and Medium variants are priced at $22.00; Fine is recorded unavailable and Medium available.

## Optional data intentionally absent

Both normalized variants omit `compareAtPrice` and `barcode` because the supplier evidence did not provide those values. Both have `weightGrams` and `imageId`. These optional omissions are not fabricated and must remain blank unless source-supported facts are obtained.

## Rights and import boundary

- Rights basis for all five normalized images: `supplier-authorized`.
- Recorded scope: official retailer-portal assets for Task 3 inspection and local draft preview only.
- Explicit exclusions in the evidence: Shopify import and publication.
- Required next decision: the merchant must approve sources, rights scope, selection, pricing, rewritten copy, safety notes, SKU scheme, and Shopify draft import.
- `output/shopify-products.csv` is generated with `Published=FALSE` and `Status=draft`, but file state alone does not grant permission to import it.

## Source-register records requiring action

Five rows are marked `needs-permission`: French Vanilla, Granite Guardians, Lost in the Leaves, Amaretto Aces, and The Carousel Inkwell — Sunset Gold. Their facts were reviewed, but the authorized retailer portal did not expose three exact qualifying product assets and product-page CDN fallback is outside the recorded permission. None is normalized or included in the Shopify CSV.

Six rows are marked `needs-facts`:

| Category | Supplier product | Missing or unresolved facts |
|---|---|---|
| Journaling | The Colour Spectrum Swatchbook (`4816979066974`) | Exact dimensions and binding material; source also records it unavailable. |
| Journaling | The Sketchbook A5 — Enveloped in Rattan Midnight (`6657697251422`) | Exact finished dimensions; source also records it unavailable. |
| Gift Sets | Harry Potter Carousel Pen and Ink Set — Gryffindor (`7472090775646`) | Pen body and packaging facts, plus retailer/licensor territory-channel confirmation. |
| Gift Sets | Harry Potter Carousel Pen and Ink Set — Slytherin (`7472094740574`) | Pen body and packaging facts, plus retailer/licensor territory-channel confirmation. |
| Gift Sets | Harry Potter Carousel Pen and Ink Set — Ravenclaw (`7472094871646`) | Pen body and packaging facts, plus retailer/licensor territory-channel confirmation. |
| Gift Sets | Harry Potter Carousel Pen and Ink Set — Hufflepuff (`7472095625310`) | Pen body and packaging facts, plus retailer/licensor territory-channel confirmation. |

None of these six records is normalized or included in the Shopify CSV.

## Needs-permission parents blocked before normalization

Five Ferris Wheel Press parents remain blocked because the authorized retailer portal did not expose at least three exact qualifying assets for each product, and the product-page CDN fallback is outside the recorded source-specific permission evidence:

1. `the-carousel-fountain-pen-french-vanilla`
2. `the-carousel-fountain-pen-granite-guardians`
3. `the-carousel-fountain-pen-lost-in-the-leaves`
4. `amaretto-aces`
5. `the-carousel-inkwell-sunset-gold`

These five explain the Desk Writing normalized shortfall: the source register now records one `approved` row and five `needs-permission` rows, and only Malibu Blush passed the image and normalization gates.

## Rejected candidates

`data/catalog/rejected-products.json` contains 28 rejected candidates:

| Category | Rejected |
|---|---:|
| Letter Writing | 6 |
| Journaling | 6 |
| Planner | 6 |
| Desk Writing | 6 |
| Gift Sets | 4 |

Exact reason counts from `data/catalog/rejected-products.json` are multi-label (one candidate contributes one permission reason and one missing-facts reason):

| Rejection reason | Count |
|---|---:|
| Commercial image permission not established | 28 |
| Required price, inventory, SKU and image-dimension facts incomplete | 6 |
| Required USD price, export inventory, parent SKU and image-dimension facts incomplete | 4 |
| Required USD price, export inventory and image-dimension facts incomplete | 6 |
| Required USD price, live inventory, SKU and image-dimension facts incomplete | 6 |
| Required USD price, export inventory, complete variant IDs and image-dimension facts incomplete | 1 |
| Required USD price, export inventory, complete item codes and image-dimension facts incomplete | 1 |
| Required USD price, export inventory, exact contents, item codes and image-dimension facts incomplete | 4 |

The seven missing-facts reason counts sum to 28. Exact candidate URLs and per-record reason assignments remain in `data/catalog/rejected-products.json` and `docs/catalog/source-register.csv`.

## Category decision required from merchant

- Letter Writing: approve a documented shortfall of 6 or supply approved candidates.
- Journaling: approve a documented shortfall of 6 or resolve the two `needs-facts` candidates and add four more approved parents.
- Planner: approve a documented shortfall of 6 or supply approved candidates.
- Desk Writing: approve a documented shortfall of 5 or provide qualifying authorized assets for the five blocked parents.
- Gift Sets: approve a documented shortfall of 6 or resolve the four `needs-facts` licensed-property candidates and add two more approved parents.

## Controlled next steps

1. Merchant reviews and explicitly approves or rejects the rights basis, selection, prices, copy, safety notes, SKU scheme, and category shortfalls.
2. If and only if the rights scope is expanded to cover Shopify, import `output/shopify-products.csv` as draft/unpublished products.
3. Reconcile Shopify warnings and IDs returned by Shopify; never synthesize GIDs.
4. Smoke-test the real draft records before any separate publication decision.

Until step 1 is documented and the Shopify rights boundary is resolved, Task 7 Steps 2–4 remain incomplete and no import may occur.
