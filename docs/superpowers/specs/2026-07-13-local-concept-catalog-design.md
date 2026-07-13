# Local Concept Catalog Design

**Status:** Proposed for review

## Goal

Create a local-only SLOW PAPER concept catalog with at least 20 products in
each of the eight existing storefront categories. It is a visual and
interaction prototype, not an offer to sell, a supplier catalog, or a Shopify
import.

## Fixed constraints

- The public interface remains English-only.
- The catalog contains 160 or more products across Fountain Pens, Inks,
  Ballpoint & Rollerball Pens, Paper, Desk Accessories, Leather Accessories,
  Refills & Converters, and Gift Sets.
- Every concept product has an internal `SP-LOCAL-...` SKU and a store-set USD
  price. These fields are never described as supplier SKUs, source prices,
  stock, sale prices, reviews, delivery promises, or availability facts.
- Each product has exactly one default selection unless the concept itself has
  a meaningful customer-facing choice. Fountain pens may have nib choices;
  ink may have bottle-size choices; paper may have format choices. A single
  product must not receive a decorative or unsupported picker.
- The site has no checkout, payment, shipping, customer support, Shopify
  import, Shopify API access, deployment, or publication work in this scope.
- Existing audited products and the approved-candidate importer remain
  unchanged. The new catalog must not relax their evidence, media, approval,
  transaction, or image-validation rules.
- Do not use third-party product, retailer, manufacturer, character, or brand
  imagery without an explicit commercial-reuse licence recorded in the local
  manifest. Licensed characters and collaboration products remain excluded.

## Product and image model

Concept records are stored separately from `data/catalog/normalized/products.json`.
They use generic SLOW PAPER editorial names and concise original descriptions;
they do not copy a retailer's title, description, specification table, or
variant naming. A generated storefront module merges the existing audited
catalog with the local concept catalog, retaining a distinct `catalogStatus`.

Each concept image is downloaded into a dedicated local concept-media folder
only after its licence has been checked. Its manifest records the source page,
direct asset URL, author or provider when supplied, licence identifier,
licence URL, retrieval time, SHA-256, dimensions, MIME type, local path, and
visual-review outcome. The allowed licence set is limited to explicit
commercial-reuse licences selected in the source register. Missing, ambiguous,
watermarked, low-resolution, duplicate, unsafe, or branded images are rejected.

No concept image is represented as an exact photograph of a real sourced
product. The interface labels the expanded inventory as a local concept
catalog, and selection controls use preview language rather than stock claims.

## Data flow and boundaries

```text
licensed source register
  -> image discovery and licence verification
  -> local concept image manifest and media files
  -> local concept product records
  -> deterministic concept-catalog generator
  -> merged storefront data
  -> local preview UI and preview bag

existing candidate crawler -> approval -> strict local importer -> audited catalog
```

The two flows share only read-only schema utilities where appropriate. A
failure or an unlicensed record in the concept pipeline cannot write to the
audited catalog, candidate store, importer journal, Shopify CSV, or existing
approved media directories.

## Storefront behavior

The category dock shows a product count for each populated category. Product
cards and product-detail pages use the selected concept image, store-set price,
and product-specific options. The add-to-bag path stays local and clearly
describes the bag as a preview; it never invokes checkout.

Audited products preserve their existing labels and evidence. Concept products
show a compact, accessible "Local concept preview" status in the same visual
system. There are no fake stock levels, scarcity messages, ratings, customer
reviews, discount comparisons, logistics claims, or external brand claims.

## Validation and test strategy

The implementation is test-first. Independent tests must prove that:

1. a concept product with a generated internal SKU, a store-set price, and one
   valid default variant passes validation;
2. a concept product is rejected if its category is unsupported, its SKU is not
   local, its price is absent, or its variant structure is inconsistent;
3. media is rejected unless it has a permitted commercial-reuse licence,
   source and licence URLs, valid dimensions/MIME/hash, a local file, and a
   completed visual review;
4. an unlicensed, ambiguous, duplicate, watermarked, branded, or too-small
   image cannot enter the generated catalog;
5. generation is deterministic and leaves the audited catalog untouched;
6. each of the eight categories reaches 20 products before the expanded
   preview is declared complete;
7. browser tests verify English concept status, sensible variant controls,
   local preview-bag copy, category counts, responsive cards, and no checkout
   affordance.

## Delivery sequence

1. Add the isolated schema, validator, source register, and deterministic
   generator with failing tests first.
2. Add the concept-preview status to the catalog domain, cards, detail page,
   and bag, preserving the current audited-product experience.
3. Curate and verify licensed high-resolution images in small source batches;
   build records per category until each has 20 valid entries.
4. Run catalog/image validation, deterministic generation checks, TypeScript,
   lint, production build, browser tests, and desktop/mobile visual review.

## Non-goals

- Obtaining merchandise, supplier authorisation, inventory, or fulfilment.
- Treating an accessible image URL as a licence.
- Copying source copy, offers, reviews, image assets, or trademarks.
- Exporting the concept catalog to Shopify or changing the existing Shopify
  draft CSV.
