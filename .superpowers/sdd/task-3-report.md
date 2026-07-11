# Task 3 report: FWP image acquisition and validation

Date: 2026-07-11

## Result and scope

Task 3 completed for the six conditionally approved Ferris Wheel Press `Desk Writing` parents. The permission scope remains **asset inspection and local draft preview only**. These files are not approved for Shopify import, public deployment, publication, ordering, or sale by this task.

The official retailer Google Drive folders were anonymously accessible and were not bypassed. The Carousel folder was older and did not contain three product-specific views for every current candidate, so the accepted originals came from the corresponding official Ferris Wheel Press product pages' public Shopify CDN assets. No retailer, marketplace, or alternate-seller image was used. Originals were saved without cropping, watermark removal, AI repair, or other alteration.

`data/catalog/normalized/products.json` remains empty. Task 3 records image assets only; Task 4 must normalize the supported product/variant facts and generate SLOW PAPER SKUs before any product can enter the catalog.

## Accepted assets

| Parent handle | Images | Longest-side range |
|---|---:|---:|
| `the-carousel-fountain-pen-french-vanilla` | 4 | 2083–4160 px |
| `the-carousel-fountain-pen-granite-guardians` | 5 | 2083–4160 px |
| `the-carousel-fountain-pen-lost-in-the-leaves` | 5 | 2083–4160 px |
| `limited-edition-the-carousel-fountain-pen-malibu-blush` | 5 | 4160–4962 px |
| `amaretto-aces` | 5 | 2250–5160 px |
| `the-carousel-inkwell-sunset-gold` | 5 | 4160 px |

Total: 29 accepted originals. There were no product shortfalls after applying the public-official-asset fallback permitted by the Task 3 brief.

The inspection manifest is `data/catalog/raw/fwp-image-inspection-manifest-2026-07-11.json`. Every record contains the product page, exact source image URL, asset-portal URL, local path, rights basis/evidence, retrieval date, decoded dimensions, MIME type, SHA-256, descriptive alt text, and visual-review disposition.

One official Carousel/Roundabout nib writing-example file appears on both the French Vanilla and Lost in the Leaves product pages. Its identical hash is retained with an explicit `sharedAssetNote`; it is not represented as a unique product photograph.

## Automated and visual review

The validator was implemented test-first. The first test execution failed because `validate-images.mjs` did not yet exist (`ERR_MODULE_NOT_FOUND`). After implementation, both negative tests passed: fewer than three images and a missing local file are rejected.

All 29 originals were decoded and reviewed at original-detail rendering. Review checked product/variant match, focus, gross compression, color consistency, crop safety, marketplace/platform badges, borders, seller overlays, promotional labels, and watermarks. No disqualifying watermark, platform badge, border, seller overlay, or promotional label was observed. Intrinsic manufacturer marks and packaging typography were treated as part of the depicted genuine product, not as third-party overlays.

## Verification evidence

```text
> node --test scripts/catalog/validate-images.test.mjs
tests 2
pass 2
fail 0

> node scripts/catalog/validate-images.mjs
PASS products=6 images=29 missing-provenance=0 duplicate-hashes=0 below-1600=0
```

The collection helper is reproducible via `node scripts/catalog/collect-fwp-images.mjs`. It limits input to approved FWP Desk Writing rows, rejects undecodable images and files below 1600 px, and records deterministic local paths and provenance.

## Independent-review correction (2026-07-11)

This section supersedes the earlier 29-image result above. The independent review correctly found that header parsing was not full decoding, the distinct-angle/provenance gates were incomplete, the collection helper could overwrite curation, one shared nib graphic was unsuitable, and the recorded permission did not specifically cover consumer product-page CDN fallback files.

The authoritative accepted set is now **one parent and five images**:

| Parent handle | Accepted images | Longest-side range | Source |
|---|---:|---:|---|
| `limited-edition-the-carousel-fountain-pen-malibu-blush` | 5 | 4160–5160 px | Explicitly linked FWP retailer Google Drive asset portal |

The nib writing-example graphic and all local CDN fallback files were removed. Five other approved-source parents are explicitly `blocked` in the reviewed manifest because the authorized portal did not expose three exact qualifying assets for them and the current evidence does not cover CDN fallback. This is a documented shortfall, not a claim that those public CDN files are infringing.

`sharp` now performs metadata inspection and complete raw-pixel decode. Its exact dependency is isolated in `scripts/catalog/package.json` and lockfile so the catalog tooling does not modify or take ownership of the user's untracked website package files. The validator additionally enforces HTTPS provenance URLs, approved-handle scope, rights basis, meaningful rights scope, an existing rights-evidence file, passed visual review, descriptive alt text, ISO retrieval date, structured duplicate notes, at least three distinct hashes per parent, and a disposition for every approved source row.

The collector now writes only `fwp-image-collection-candidates-2026-07-11.json`. Candidate CDN URLs are labelled `unreviewed-not-approved`; it never writes `public/products` or the manually reviewed manifest. Its regression test proves a rerun replaces stale discovery output while preserving separate curated review data.

Fresh corrected verification:

```text
> node --test scripts/catalog/collect-fwp-images.test.mjs scripts/catalog/validate-images.test.mjs
tests 6
pass 6
fail 0

> node scripts/catalog/validate-images.mjs
PASS products=1 images=5 missing-provenance=0 duplicate-hashes=0 below-1600=0
```
