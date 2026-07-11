# Task 2 report — corrected source and permission gate

Date: 2026-07-11

## Status

Independent-review corrections applied. Twenty-eight credible parent families are registered using official manufacturer pages. All 28 are `rejected` under Task 2 Step 3 because commercial image permission is not established and required facts are incomplete. No image was downloaded and every asset URL remains empty.

## Counts

| Category | Parent candidates | Approved | Rejected | Candidate shortfall | Approved shortfall |
|---|---:|---:|---:|---:|---:|
| Letter Writing | 6 | 0 | 6 | 0 | 6 |
| Journaling | 6 | 0 | 6 | 0 | 6 |
| Planner | 6 | 0 | 6 | 0 | 6 |
| Desk Writing | 6 | 0 | 6 | 0 | 6 |
| Gift Sets | 4 | 0 | 4 | 2 | 6 |
| **Total** | **28** | **0** | **28** | **2** | **30** |

## Official pages accessed

All were accessed 2026-07-11:

- https://www.midori-japan.co.jp/english/products/letter-writing-set/
- https://www.midori-japan.co.jp/english/products/diary/
- https://md.midori-japan.co.jp/en/products/
- https://md.midori-japan.co.jp/en/products/mdnote/
- https://md.midori-japan.co.jp/en/products/mdnote-thick/
- https://md.midori-japan.co.jp/en/products/mdnote-journal/
- https://md.midori-japan.co.jp/en/products/mdnote-journal-1day/
- https://md.midori-japan.co.jp/en/products/mdnote-light/
- https://md.midori-japan.co.jp/en/products/mdnote-cotton/
- https://md.midori-japan.co.jp/en/products/md-dip-pen/
- https://md.midori-japan.co.jp/en/products/md-bottled-ink/
- https://md.midori-japan.co.jp/en/products/md-pen-case/
- https://md-product.com/en/products/md-fountain-pen
- https://md-product.com/en/collections/special-feature-pen-rest
- https://md-product.com/en/pages/gift
- https://www.designphil.co.jp/english/terms-of-use/
- https://www.designphil.co.jp/english/wholesale/

## Review-fix record

1. Consolidated Letter Writing colors/designs under six official family parents; no color or design is counted as a parent.
2. Replaced stamps/clips with acquisition-matrix Desk Writing families: fountain pen, dip pen, bottled ink, pen case, and two distinct pen-rest products.
3. Removed arbitrary multipacks, notebook three-packs, and historical anniversary products from Gift Sets. Retained four products explicitly sold as named sets in the official gift guide and documented the two-parent candidate shortfall.
4. Applied Task 2 Step 3 literally: all candidates failing permission and facts are in `rejected-products.json` with exact reasons and have `status=rejected` in the source register.
5. Replaced the summary-only raw JSON with candidate-level evidence containing exact official name/URL, parent-variant evidence, category rationale, and only actually published item codes.
6. Labeled every `researchId` as locally assigned and left `supplier_product_id` blank unless an official product code applies to the whole parent. No local slug is represented as a supplier ID.
7. Changed every non-approved `rights_basis` to `none - permission not established`.

## Validation report

The final validation must confirm:

- CSV and both JSON files parse;
- exactly the five allowed categories are used;
- category counts are 6/6/6/6/4;
- all 28 statuses are `rejected` and all 28 have matching rejected records;
- every source URL, retrieval date, local research ID, rights evidence path, and rejection reason is present;
- every asset URL is empty and no file exists under `public/products`;
- raw candidate research IDs are unique and match the CSV/rejected audit IDs;
- `rights_basis` is exactly `none - permission not established`.

Fresh validation completed successfully after the corrections:

```text
PASS rows=28 raw=28 rejected=28 approved=0 assets=0
Letter Writing=6 Journaling=6 Planner=6 Desk Writing=6 Gift Sets=4
PASS public_product_files=0
PASS CSV parse and evidence paths; asset URLs empty
```

An initial PowerShell validation attempt exposed Windows PowerShell's array-wrapping behavior for `ConvertFrom-Json` and reported `rejected=1`; this was a test-harness issue, not a data parse failure. The final Node JSON validation directly asserted `rejected.length === 28`, and the separate PowerShell check verified CSV parsing, evidence paths, empty asset URLs, and an empty `public/products` tree.

## Concerns

- Zero candidates are approved; Task 3 remains blocked.
- Gift Sets has only four credible official parent candidates, two short of the research target and six short of the approved gate.
- USD pricing, wholesale/export inventory, complete SKU/variant data, exact gift-set contents, commercial image permission, and image dimensions still require primary supplier evidence.
