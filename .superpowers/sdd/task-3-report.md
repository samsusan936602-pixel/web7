# Task 3 report: FWP image acquisition and validation

Date: 2026-07-11

## Authoritative result

Task 3 accepts **one parent with five images** for local inspection and draft preview only. No accepted asset is approved here for Shopify import, public deployment, publication, ordering, or sale.

| Parent handle | Images | Longest-side range | Authorized byte source |
|---|---:|---:|---|
| `limited-edition-the-carousel-fountain-pen-malibu-blush` | 5 | 4160–5160 px | Ferris Wheel Press retailer portal, Carousel folder → Malibu Blush subfolder |

Five other FWP Desk Writing parents remain explicitly blocked in `fwp-image-inspection-manifest-2026-07-11.json`. The authorized portal did not provide three exact qualifying assets for those products during inspection, and the recorded permission does not establish product-page Shopify CDN files as licensed fallback assets.

All earlier CDN fallback files and the bordered Carousel/Roundabout nib marketing graphic were removed. `data/catalog/normalized/products.json` remains empty because SKU, variant, specification, and copy normalization belong to Task 4.

## Auditable portal binding

`data/catalog/raw/fwp-portal-file-allowlist-2026-07-11.json` snapshots the authorized Carousel folder URL and ID, the Malibu Blush subfolder ID, and the exact five public Drive file IDs, filenames, and download URLs observed through anonymous folder access. No login or access-control bypass was used.

Each accepted manifest record points to that snapshot. The validator requires:

- the exact `assetPortalUrl` recorded on the approved source candidate;
- a `drive.google.com/uc` source URL;
- a Drive file ID present in the allowlist for that exact product handle;
- an existing rights-evidence file and allowlist-evidence file;
- complete provenance, real image decode, MIME/extension agreement, dimensions, SHA-256, descriptive alt text, and passed visual review.

A Shopify CDN URL cannot pass merely by carrying Drive portal and rights strings. Accepted and blocked handles must also be duplicate-free, mutually exclusive, and collectively dispose every approved source row.

## Collector safety

`collect-fwp-images.mjs` writes only the separate discovery document `fwp-image-collection-candidates-2026-07-11.json`. CDN discoveries are labelled `unreviewed-not-approved`. The collector never writes `public/products` or the manually reviewed manifest, and its test verifies that reruns replace stale discovery output while preserving curated data.

`sharp` 0.34.5 performs complete raw-pixel decode. Its dependency and lockfile are isolated under `scripts/catalog`, leaving the user's untracked website package files untouched.

## Review corrections

The independent review identified and the correction commits addressed:

1. header parsing was replaced with complete decoder-backed inspection;
2. raw image count was replaced by a three-distinct-hash gate;
3. provenance, rights, review, allowlist and approved-scope validation were completed;
4. collection and manual curation were separated;
5. unsuitable/shared marketing artwork and unproven CDN fallbacks were removed;
6. exact portal-to-file membership and exclusive disposition gates were added.

## Fresh verification

```text
> node --test scripts/catalog/collect-fwp-images.test.mjs scripts/catalog/validate-images.test.mjs
tests 8
pass 8
fail 0

> node scripts/catalog/validate-images.mjs
PASS products=1 images=5 missing-provenance=0 duplicate-hashes=0 below-1600=0
```
