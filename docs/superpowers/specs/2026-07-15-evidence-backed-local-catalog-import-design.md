# Evidence-backed local catalog import design

## Goal

Populate the SLOW PAPER local storefront with up to 20 evidence-complete products in each existing storefront category. Products come only from the 503 locally crawled candidate revisions. The result is a local catalog import and regenerated local storefront data; it does not call Shopify, publish, or deploy.

The existing categories are Fountain Pens, Inks, Ballpoint & Rollerball Pens, Paper, Desk Accessories, Leather Accessories, Refills & Converters, and Gift Sets. A category may contain fewer than 20 products when source evidence does not support more. No concepts or products from another category may fill a quota.

## Current constraint

Every crawled candidate is `needs-input`: its persisted category and source-backed specifications are absent, and image review fields are pending. Image rights are `unverified` for every candidate. The owner explicitly permits use of unverified image rights for this local catalog import, so rights are not an eligibility gate. The implementation must retain `rightsBasis: unverified` and must never claim a licence, authorization, or ownership that is not present.

## Design

### 1. Source-evidence enrichment

Extend the reviewed adapters and candidate builder to retain only explicit source facts needed for local catalog import:

- source product type or equivalent taxonomy value;
- source description and specifications, with field-level provenance;
- currency, price, SKU, variants, and availability when the source supplies them;
- source product and image URLs.

Add a closed mapping from reviewed source taxonomy strings to the eight existing storefront categories. Mapping is allowed only from a retained source taxonomy value. Titles, handles, image appearance, retailer navigation, and LLM inference cannot create or change a category. An unmapped value remains `needs-input`.

Specifications are retained only when the parser binds them to a source page or source-owned product JSON. Missing, malformed, conflicting, or unbound specifications keep the candidate out of import.

The enrichment crawl runs only against the reviewed source registry and existing candidate identities. It remains robots-aware, source-scoped, bounded, and checkpointed. It never writes Shopify or network-facing storefront state.

### 2. Image quality audit without rights gating

An importable product requires at least three distinct source-bound image hashes. Each image must decode successfully, have a longest edge of at least 1,600 pixels, match the exact product, and have no visible watermark after visual audit. Duplicate hashes, low-resolution images, images of another product, animated/multi-page images, and uncertain watermark decisions fail closed.

The review record distinguishes the review authority from image rights. The owner-authorized agent visual audit is recorded as such; it is never represented as a human review. The authority is configured outside candidate data and an absent or malformed authority fails closed. `rightsBasis: unverified` remains allowed by the owner decision, while invented authorization fields remain rejected.

### 3. Deterministic selection and local import

For each category, select at most 20 candidates that satisfy all source-evidence and image-quality gates. Sort ties deterministically by source, supplier product identity, and immutable revision. Persist an import selection report that explains included, omitted, and insufficient-category counts.

Use the existing local import transaction to create the normalized catalog, local media, and generated storefront module only after a dry run validates catalog, media, and generated storefront bytes. Candidate-only transport fields are stripped after their byte audit passes. The imported local products retain source URLs and unverified rights metadata internally; the English UI does not make unsupported licensing, stock, shipping, review, or checkout claims.

### 4. Storefront behavior

The existing category controls and product pages consume the regenerated local catalog. Categories show only their selected products; empty or underfilled categories state the truthful local-preview status rather than fabricating inventory. Product cards and product pages show only retained titles, descriptions, variants, prices, specifications, images, and availability evidence.

## Error handling

- An invalid source taxonomy, missing or conflicting specification evidence, absent currency/price/variant evidence, or fewer than three qualified image hashes keeps the candidate out of selection.
- A failed image audit does not delete the candidate or its source evidence; it records the rejection reason and leaves the product `needs-input`.
- A dry-run or import validation failure leaves the existing normalized catalog, generated storefront module, and media byte-for-byte unchanged.
- No stage falls back to guessed category, specification, identity, Shopify GID, inventory, review, logistics, authorization, or licence data.

## Tests and verification

TDD covers taxonomy mapping, source specification provenance, conflicting/missing evidence, image quality and audit authority, category caps, deterministic selection, empty categories, dry-run rollback, and storefront category rendering. Verification includes the crawler suite, unit tests, lint, TypeScript, production build, local manifest/import dry-run, production catalog/storefront hashes before and after intentional local import, and browser rendering of the populated category views.

## Non-goals

This work does not import Shopify products, call Shopify APIs, publish, deploy, create checkout, claim image authorization, or add products without source-backed category, specification, image, and product facts.
