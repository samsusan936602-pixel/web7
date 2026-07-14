# Multi-source Crawl Expansion Design

**Date:** 2026-07-14
**Status:** Approved
**Goal:** Collect at least 200 distinct, source-backed stationery product candidates from brand sites, retailers, and aggregators without weakening product identity, image quality, provenance, review, storefront, Shopify, or deployment gates.

## Scope

The first expansion covers the complete public Ferris Wheel Press catalog and qualified additional stationery sources. Eligible source types are official brand sites, retailers, and aggregators. Product types may include the existing eight storefront categories as well as other stationery products. Sold-out products, digital downloads, and gift cards may be collected as candidates, but their presence does not make them storefront-eligible.

The target of 200 applies to distinct candidate products, not approved or published products. Products that lack sufficient evidence remain `needs-input` or `blocked`. The crawler must not lower evidence standards to meet the target.

Shopify import, Shopify publication, public deployment, and storefront generation from unapproved candidates remain outside this work. No Shopify GIDs, product facts, inventory, specifications, variants, reviews, shipping promises, or authorization claims may be guessed or fabricated. Storefront UI remains English-only.

## Source and Evidence Architecture

The source registry will support explicit multi-source allowlists. Each source records:

- a stable source ID and source type (`official`, `retail`, or `aggregator`);
- exact allowed hostnames and product paths;
- one or more reviewed discovery entries;
- exact media host and path policies;
- robots and request-rate configuration; and
- a named parser adapter, with the generic parser available only as a fail-closed fallback.

Each source owns a separate discovery checkpoint, candidate namespace, and failure record. A source failure must not corrupt or prevent processing of another source.

Facts retain their exact source provenance. The system must not transplant a price, inventory state, specification, variant, review, or other fact from one source identity to another. Official, retail, and aggregator evidence may be compared, but conflicting facts remain unresolved.

Cross-source matching creates possible-duplicate groups. Automatic deterministic deduplication is allowed only when strong identity evidence agrees, such as the same brand plus SKU, GTIN, or canonical supplier identifier. Similar titles or images alone are insufficient. Candidate records from different sources are not merged merely to make a complete-looking product.

## Discovery Strategy

### Wave A: Ferris Wheel Press

The crawler will support the current cursor pagination exposed by the public Ferris Wheel Press `/collections/all` page. The live collection currently exposes approximately fourteen pages, while the existing crawler stops after the first page because it recognizes only `rel=next` pagination.

Pagination targets must be links actually present in the fetched page. A target must be HTTPS, remain on the exact allowlisted host and collection path, contain no credentials or fragment, use only reviewed bounded pagination parameters, and pass robots validation. The crawler must not invent or enumerate cursor values.

### Wave B: Additional sources

Additional brand sites, retailers, and aggregators undergo read-only qualification before onboarding. A source is eligible only if:

- robots permits the discovery and product paths;
- discovery is bounded through real collection pagination or a public allowed product sitemap;
- product identity is available from stable structured or embedded evidence;
- exact product and media paths can be allowlisted;
- requests can be rate-limited and resumed deterministically; and
- representative fixtures can be captured without credentials or private data.

The first implementation should qualify and onboard at least two additional sources. It must prefer sources compatible with the existing structured Shopify or JSON-LD extraction path, while keeping source-specific adapters for classification and exceptions.

Search results may be used during source qualification, but search-driven arbitrary URL crawling is not an accepted production discovery strategy.

## Data Flow

1. **Source qualification:** Verify robots, discovery entry, pagination or sitemap behavior, product-path boundaries, media hosts, and representative product evidence.
2. **Discovery:** Traverse only reviewed collection pages or public product sitemaps and emit canonical allowlisted product URLs.
3. **Extraction:** Use a source adapter backed by generic structured extraction. Unresolved, conflicting, truncated, or malformed evidence fails closed.
4. **Candidate storage:** Store immutable revisions under the owning source and supplier product identity, retaining field-level provenance.
5. **Duplicate grouping:** Compare strong identifiers across sources without merging unrelated or incomplete facts.
6. **Media collection:** Download only image URLs bound to the same product identity and allowed by the source media policy. Preserve decoded original bytes, SHA-256, dimensions, MIME type, and source URL.
7. **Review manifest:** Produce deterministic multi-source `reviewable`, `needs-input`, and `blocked` records. Crawl and manifest generation are not approval.

Requests remain serialized per host with an explicit delay. The crawler may process sources independently but must not create unbounded cross-host concurrency. Ferris Wheel Press discovery always completes its bounded public collection. For each additional source, after the aggregate 200-candidate target is reached, the crawler completes the discovery page already in progress and then stops that source at a deterministic resumable checkpoint unless its reviewed source plan explicitly requires completing the bounded catalog.

## Image and Product Gates

Media authorization status is not a collection blocker. It must remain truthful as `unverified` unless independent evidence says otherwise.

Every image considered for approval must:

- be bound to the exact source product page and product identity;
- decode as a supported single-page image;
- preserve its original downloaded bytes and content hash;
- have a longest edge of at least 1600 pixels;
- contain no visible watermark after recorded human review;
- semantically depict the exact product after recorded human review;
- be distinct from the other approved product images; and
- retain complete source provenance.

Programmatic size and decode checks may mark an image technically eligible. They must not claim that a pending image is watermark-free or semantically approved. Low-resolution images remain blocked evidence rather than being upscaled or replaced with generated content.

Products with unknown categories, unsupported types, incomplete specifications, conflicting identities, or pending visual review remain `needs-input`. The target count never changes these outcomes.

## Checkpoints and Migration

Discovery strategy has an explicit version. When the Ferris discovery strategy changes, the runtime migration invalidates only the obsolete discovery traversal state. It preserves:

- the existing 27 completed product URLs;
- immutable candidate revisions;
- downloaded media and content hashes;
- crawl completion records that are still canonical and robots-allowed; and
- unrelated user files and worktree changes.

Before modifying runtime checkpoint state, the current ignored checkpoint is copied to a timestamped backup. The crawler then rescans collection pages with the new discovery version and deduplicates the existing product URLs. It must not repeat the completed 160-concept image audit.

## Failure Handling and Safety

- Robots is checked for initial discovery entries, every pagination or sitemap request, and every product URL, including checkpoint state.
- Every redirect is manually validated against the destination source policy before contact.
- Existing DNS, fake-IP fallback, public-address validation, IP pinning, timeout, bounded-body, image decode, path traversal, symlink, and atomic-write protections remain in force.
- A failed source or product is recorded with a sanitized deterministic error and can be retried from its checkpoint.
- Transient failures receive bounded retries. Persistent failures remain explicit; the crawler never fabricates missing evidence.
- Cross-source conflicts generate review reasons and do not select a convenient value automatically.
- Candidate and media paths remain source-scoped and content-addressed.

## TDD and Independent Review

Implementation follows red-green-refactor:

1. Add a failing discovery test reproducing the live Ferris cursor pagination shape and verify the expected RED failure.
2. Implement the minimum bounded pagination change and verify focused discovery tests.
3. Add failing checkpoint-version and migration tests proving that discovery is rescanned while completed candidate and media state is preserved.
4. Run the complete crawler test suite.
5. Submit the Ferris discovery task for independent spec and code-quality review, with special attention to URL validation, request amplification, cursor loops, robots, and checkpoint ownership.
6. For each additional source, capture bounded fixtures, write qualification and adapter tests first, confirm RED, then implement the minimum registry and adapter changes.
7. Independently review each source before proceeding to the next source. Critical and Important findings must be fixed and re-reviewed.
8. Run the complete crawler suite, manifest validation, and production-isolation checks before the live expanded crawl.

## Completion Criteria

The expansion is complete when:

- Ferris Wheel Press discovery traverses its bounded public catalog rather than stopping on the first page;
- at least two additional qualified sources are onboarded;
- at least 200 distinct candidate products are collected across the allowed source types;
- all candidate and media evidence retains exact source provenance;
- technical image eligibility and pending human visual review are reported separately;
- no unapproved candidate is generated into the storefront;
- no Shopify import, publication, deployment, or fabricated fact occurs;
- the complete crawler test suite passes; and
- each implementation task and the final branch receive independent clean review.
