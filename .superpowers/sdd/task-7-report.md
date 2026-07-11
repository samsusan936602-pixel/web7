# Task 7 Report: Merchant Review and Controlled Shopify Import

## Outcome

Task 7 Step 1 is complete: `docs/catalog/merchant-review-summary.md` provides a deterministic import-readiness audit from the normalized catalog, source register, rejection register, image inspection evidence, draft CSV, and Task 6 layout report.

Task 7 Steps 2–4 remain incomplete. Merchant approval has not been recorded, the documented rights scope is local draft storefront preparation only, no Shopify import or publication was performed, and no Shopify GID was created or guessed.

## Review totals

- Normalized parents: 1
- Variants: 2
- Images: 5
- Category distribution: Letter Writing 0, Journaling 0, Planner 0, Desk Writing 1, Gift Sets 0
- Variant price range: USD $22.00–$22.00
- Optional omissions: `compareAtPrice` 2/2, `barcode` 2/2; `weightGrams` and `imageId` present 2/2
- Rejected candidates: 28 (6 Letter Writing, 6 Journaling, 6 Planner, 6 Desk Writing, 4 Gift Sets)
- `needs-permission`: 5 rows (all Desk Writing; exact qualifying authorized assets unavailable)
- `needs-facts`: 6 rows (2 Journaling, 4 Gift Sets)
- `needs-permission` parents blocked before normalization: 5 Ferris Wheel Press products
- Shopify draft CSV: 6 rows, `Published=FALSE`, `Status=draft`

Rejection reason counts are multi-label. The exact register strings/counts are: commercial image permission not established (28); required price, inventory, SKU and image-dimension facts incomplete (6); required USD price, export inventory, parent SKU and image-dimension facts incomplete (4); required USD price, export inventory and image-dimension facts incomplete (6); required USD price, live inventory, SKU and image-dimension facts incomplete (6); required USD price, export inventory, complete variant IDs and image-dimension facts incomplete (1); required USD price, export inventory, complete item codes and image-dimension facts incomplete (1); required USD price, export inventory, exact contents, item codes and image-dimension facts incomplete (4).

## Category gate

The summary documents shortfalls against the six-parent gate: Letter Writing 6, Journaling 6, Planner 6, Desk Writing 5, and Gift Sets 6. The Desk Writing source register now contains one `approved` row and five `needs-permission` rows; only Malibu Blush is normalized.

## Verification

Fresh Task 7 review checks returned:

```text
PASS products=1 variants=2 images=5 categories={"Letter Writing":0,"Journaling":0,"Planner":0,"Desk Writing":1,"Gift Sets":0} validation-errors=0
PASS products=1 images=5 missing-provenance=0 duplicate-hashes=0 below-1600=0
Image validator unit tests: 8 passed, 0 failed
Shopify CSV tests: 3 passed, 0 failed
Catalog layout tests: 7 passed (1.0m)
Source status audit: rejected 28, needs-permission 5, approved 1, needs-facts 6
EXIT catalog=0
EXIT images=0
EXIT csv=0
EXIT layout=0
EXIT audit=0
```

The earlier Task 6 combined gate report records successful lint, TypeScript, build, browser-layout, and dependency-security checks. Task 7 did not alter application source or generated commerce data.

## Controlled stop

The next allowed action is merchant review. Before any import, the merchant must explicitly approve the sources, expanded Shopify rights scope, selection, pricing, rewritten copy, safety notes, SKU scheme, and documented category shortfalls. Import must remain draft/unpublished and real Shopify identifiers may only come from Shopify's response.
