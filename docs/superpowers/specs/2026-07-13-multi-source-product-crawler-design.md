# Multi-source Product Crawler Design

**Date:** 2026-07-13  
**Status:** Approved in conversation; awaiting written-spec review  
**Project:** SLOW PAPER storefront

## Objective

Build a controlled product-acquisition pipeline for SLOW PAPER. The pipeline collects public product facts and original product imagery from explicitly allowlisted stationery sites, places every result in an isolated review area, and imports only user-approved candidates into the local storefront.

The first implemented and exercised source is Ferris Wheel Press. Its own-brand catalog is in scope. Licensed collaborations and third-party intellectual property are excluded.

## Non-goals

- Do not crawl the open web or follow links outside an allowlisted source.
- Do not import into Shopify, publish a storefront, deploy, or create Shopify GIDs.
- Do not infer missing SKUs, prices, inventory, specifications, variants, reviews, shipping promises, or authorization.
- Do not remove watermarks or generate replacement product imagery.
- Do not treat publicly accessible images as proof of resale or publication rights.
- Do not write unreviewed candidates into the production catalog.

## Architecture

### Source registry

A versioned registry defines every allowed host, collection entry point, permitted path pattern, request rate, adapter selection, and exclusion rules. The crawler refuses unknown hosts and cross-domain redirects.

### Site adapters

Important sources receive dedicated adapters. An adapter discovers product URLs and maps that site's public data into a common candidate schema. Dedicated adapters are preferred because SKU, option, variant, inventory, and media structures differ between merchants.

The initial adapter targets Ferris Wheel Press and its public product catalog.

### Generic extractor

The generic extractor is a fallback within an allowlisted site. It reads structured public evidence in this order:

1. JSON-LD Product and Offer data.
2. Publicly embedded product or variant JSON.
3. Semantic HTML and stable page attributes.
4. Conservative DOM extraction rules.

AI or heuristic interpretation may identify candidate labels and relationships, but it cannot invent facts. Low-confidence or conflicting values remain empty and receive an audit warning.

### Rights and eligibility filter

Before review, candidates are blocked when they contain licensed collaborations, third-party IP, watermarked or unclear imagery, unsupported source domains, or insufficient source evidence. The filter records reasons; it does not silently discard evidence.

### Candidate store

Crawler output is isolated from `src/data/catalog.ts`, generated storefront data, and production image directories. Each candidate records:

- source site and canonical product URL;
- retrieval timestamp;
- public product identifier and SKU when present;
- title, vendor, product type, description, price, currency, and availability evidence;
- specifications, option definitions, and variant combinations;
- original image URLs, downloaded candidate paths, dimensions, formats, hashes, and alt text when supplied;
- per-field evidence and confidence;
- exclusion, conflict, and missing-data warnings;
- crawl and parser version.

The store is deterministic and resumable. Re-running the same source updates candidates by canonical identity without duplicating approved products.

### Review manifest

A generated manifest groups candidates into:

- `reviewable`: required facts and images passed automated checks;
- `needs-input`: material facts are missing or conflicting;
- `blocked`: rights, source, image, identity, or policy checks failed.

The manifest shows field evidence and changes since the previous crawl. Approval is explicit and applies to named candidate revisions, so later source changes invalidate stale approval.

### Local importer

The importer accepts only approved candidate revisions. It copies approved images into the production asset structure, updates the hand-maintained catalog source, regenerates derived storefront data, and runs the existing validation chain.

Shopify export/import remains a separate operation requiring separate approval. Local approval never implies Shopify publication approval.

## Crawl and data flow

1. Load the source registry and validate the requested source.
2. Fetch and evaluate robots rules for the crawler user agent and target paths.
3. Discover same-domain product URLs from configured collection pages.
4. Fetch product pages with low concurrency, a configured delay, bounded retries, timeouts, and resumable progress.
5. Run the dedicated adapter, then use the generic extractor only for missing public evidence.
6. Normalize data without converting absent facts into defaults.
7. Download original images into the isolated candidate area.
8. Validate image response type, decoding, dimensions, file size, duplicate hash, and watermark/source warnings.
9. Apply identity, completeness, rights, licensing, and conflict filters.
10. Write deterministic candidate records and the review manifest.
11. Wait for explicit user approval of named candidate revisions.
12. Import approved candidates into the local storefront.
13. Run catalog validation, unit tests, production build, browser purchase-path tests, and visual verification.
14. If any import verification fails, restore the pre-import catalog and assets while preserving crawl evidence for diagnosis.

## Required facts and conservative handling

An importable product must have a canonical source URL, title, vendor, currency, price evidence, at least one identified variant or a verified single-variant state, and at least one eligible product image.

Public SKUs, specifications, options, variant prices, and availability are collected when present. Missing fields remain `null` or empty and are surfaced in review. Inventory quantities are not inferred from an `in stock` label. A public availability flag is stored as source evidence, not as a logistics promise.

The local storefront taxonomy expands to `Fountain Pens`, `Inks`, `Ballpoint & Rollerball Pens`, `Paper`, `Desk Accessories`, `Leather Accessories`, `Refills & Converters`, and `Gift Sets`. Source product types are mapped only through reviewed, deterministic rules. An unmapped type stays in `needs-input` instead of being forced into an inaccurate category.

The catalog validator accepts a source-evidenced non-negative price expressed in the candidate currency and removes the existing artificial USD 59.99 ceiling. Currency is explicit; the importer does not perform an unstated currency conversion.

Variant identity is based on the source's public identifier when available. A local deterministic identifier may be generated for internal references, but it must never be represented as a supplier SKU or Shopify GID.

## Image policy

The crawler downloads only the highest-resolution original image URL publicly exposed by the approved source page or its structured data. It does not upscale, remove watermarks, erase marks, or synthesize product views.

Images are candidates until reviewed. Automated checks reject broken files and flag low resolution, duplicates, suspicious source domains, and apparent watermark indicators. Human approval remains necessary because automated inspection cannot establish copyright or reseller authorization.

## Source and licensing policy

The initial Ferris Wheel Press crawl excludes product titles, collections, tags, vendors, or URLs matching configured licensed-collaboration and third-party-IP rules, including Harry Potter, Batman, and The Lord of the Rings.

Additional stationery sites require an explicit source-registry addition and source-specific review before crawling. Public accessibility is not treated as permission to republish. Every imported candidate retains a source and rights-review note.

## Failure handling

- Robots denial or an unknown host stops that source before product requests begin.
- Rate limits and transient server failures use bounded backoff and preserve the resume checkpoint.
- Permanent page failures are recorded without substituting facts from unrelated pages.
- Parser conflicts move the candidate to `needs-input`.
- SKU or canonical-identity conflicts block import.
- Partial image downloads are deleted from the candidate transaction.
- Import writes occur transactionally; failed verification restores the previous production catalog and asset set.

## Command boundaries

The implementation exposes separate commands for discovery/crawl, candidate validation, manifest generation, and approved local import. No crawl command invokes the importer. The importer requires an approval artifact that names candidate revisions.

No command in this design invokes Shopify APIs or publishes data.

## Testing strategy

Implementation follows TDD. Tests use saved fixtures for normal product pages, JSON-LD-only pages, variant matrices, pagination, unavailable products, missing SKUs, conflicting prices, licensed products, redirects, malformed markup, rate limiting, retries, and image failures.

The test layers are:

1. Unit tests for URL policy, normalization, identity, variant mapping, rights filters, and image eligibility.
2. Adapter contract tests using deterministic HTML/JSON fixtures without live network dependency.
3. Candidate-store and resume tests for idempotency and interrupted runs.
4. Approval-gate tests proving unapproved, changed, and blocked candidates cannot import.
5. Import rollback tests proving failed validation preserves the prior storefront.
6. Existing catalog, build, Chromium purchase-path, and visual suites after an approved import.

Live-source smoke checks are separate from deterministic tests and must respect the configured crawl policy.

## Initial delivery boundary

The first delivery includes the common crawler framework, source registry, Ferris Wheel Press adapter, generic extractor fallback, isolated candidate storage, image validation, review manifest, approval gate, and local importer. It performs a draft crawl of Ferris Wheel Press own-brand products only.

It does not automatically approve candidates, add another source, modify Shopify, deploy, or publish.

## Acceptance criteria

- Unknown or disallowed sources cannot be crawled.
- Ferris Wheel Press own-brand product candidates include all publicly evidenced SKUs, specifications, variants, prices, availability states, and highest-resolution eligible images.
- Approved products use the expanded storefront taxonomy, while unmapped source types remain outside the production catalog.
- Source-evidenced non-negative prices are accepted without the former USD 59.99 ceiling, and currency is never inferred or silently converted.
- Licensed and third-party-IP products are blocked before review.
- Missing or conflicting facts are visible and never fabricated.
- Re-running a crawl is resumable and does not duplicate candidates.
- Candidate approval is revision-specific and required for local import.
- An approved local import either passes the complete validation chain or restores the previous storefront.
- Shopify and publication state remain unchanged.
