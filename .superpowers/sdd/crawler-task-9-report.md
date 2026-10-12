# Task 9 report

Date/source: 2026-07-13 Asia/Shanghai, `https://ferriswheelpress.com`.

## TDD

- RED: `node --test scripts/catalog/crawler/cli.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for `cli.mjs`.
- GREEN: CLI contract 6/6 passed; deterministic complete crawler suite 202/202 passed.

## Live smoke

- Request 1: `GET /robots.txt` -> HTTP 200, 6,948 bytes. Current rules allow exact `/collections/all` and `/products/example` for `SlowPaperCatalogCrawler/1.0`.
- Request 2: `GET /collections/all` -> HTTP 200, 2,581,024 bytes; first same-host product link `/products/the-complete-dabbler`.
- Request 3: `GET /products/the-complete-dabbler` -> HTTP 200, 2,041,626 bytes.
- Adapter result: `needs-input`; title null, supplier ID null, 0 images, 0 variants, reason `unresolved-generic-evidence`.
- Stopped on unexpected live structure. No full draft crawl, candidates, checkpoint, media, review manifest, approval, import, Shopify request, deploy, or publish occurred.

Candidate status counts: reviewable 0, needs-input 0, blocked 0 (no candidate was written). Licensed exclusions: none audited because the fail-closed smoke stopped before crawl. Manifest paths, if generated after a future successful crawl: `data/catalog/review-manifest.json` and `data/catalog/review-manifest.md`.

## Production snapshot

Before and after were byte-identical; catalog product count remained 1.

- normalized catalog: `A8AC9FEC037EDA331F85BF1D83A3F83DE9BA564BDF8F84589479A903F678EF90`
- generated storefront: `7FE58B3501E5DDCB7FD51AD022B3235E35154AE5CE9C92F450BBE8EFD49E7CE3`
- five production media hashes: `001B0E...`, `6D3205...`, `4CD3EF...`, `6BF0AF...`, `FDAD65...` (unchanged)

## Concern

Ferris live markup exceeds the former 2 MiB ceiling. The bounded 3 MiB parser now extracts the current public HTML, but the smoke product remains `needs-input`; no full crawl or manifest audit is safe until complete media/checkpoint orchestration is proven. No production write path was exercised.

## Rework smoke

The parser ceiling was raised only to 3 MiB and a sanitized current-public-HTML fixture added. Shared-scheduler smoke on 2026-07-13 CST:

- 2026-07-12T22:49:12.483Z `/robots.txt` HTTP 200 attempt 1
- 2026-07-12T22:49:14.108Z `/collections/all` HTTP 200 attempt 1 (1,625 ms after prior completion record)
- 2026-07-12T22:49:16.089Z `/products/full-grain-leather-pen-sleeve` HTTP 200 attempt 1 (1,981 ms after prior completion record)

The exact collection and product paths were robots-allowed. HTML parsing returned title `Full Grain Leather Pen Sleeve`, supplier ID `7406272446558`, three images, one variant, and `needs-input` due to unresolved generic evidence. No Ajax endpoint or Shopify API was used. Full crawl was not started because complete media/checkpoint orchestration was not yet proven end-to-end.

## Completed draft crawl

After offline orchestration RED/GREEN coverage and bounded JSON-LD ItemList discovery support, the live crawl completed:

- discovered/completed: 27/27
- failures: 0
- HTTP requests: 29 (robots 1, collection 1, product HTML 27), all HTTP 200 attempt 1
- manifest: reviewable 0, needs-input 26, blocked 1
- licensed block: `The Harry Potter Complete Dabbler`, supplier ID `7679989284958`
- missing fact reason: all 26 needs-input records retain `unresolved-generic-evidence`
- duplicate candidate IDs: 0; duplicate non-empty SKUs: 0
- currencies: USD only
- candidate media: 0; no candidate was reviewable/eligible for media download
- idempotent rerun: discovered 27, written 0

Manifest paths: `data/catalog/review-manifest.json` and `data/catalog/review-manifest.md`. No approval or import was executed.

## Default import dry-run integration

The actual default import dependency wiring is now covered in a temporary repository. The test creates a valid Task 6 manifest and approval, uses five authorized candidate images, and invokes Task 8 with the real catalog validator, image validator, and storefront generator. The dry-run succeeds deterministically while a whole-tree digest proves byte-for-byte zero writes; omitting `--approval` rejects before any write.

Final deterministic crawler suite: 210/210 passed. The production catalog, generated storefront, and five production media files remain byte-identical with one production product.
