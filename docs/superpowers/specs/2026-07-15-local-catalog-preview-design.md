# Local Catalog Preview Design

## Purpose

Render the already-crawled candidate records in the SLOW PAPER local storefront within the user's approved short preview window. This is a visual, local-only preview rather than a catalog import.

## Scope and boundaries

- Create a separate generated preview dataset from `data/catalog/review-manifest.json` and local candidate media.
- Preserve the audited catalog, normalized catalog, strict importer, crawl candidates, review manifest, and Shopify boundary unchanged.
- Include at most 20 preview records in each existing storefront category. Empty categories stay empty.
- Determine a preview category only from an explicit, closed title-keyword table. A record without a matching rule is omitted; the category is labelled heuristic in the generated data and UI.
- Select only candidates with a title, canonical product URL, and an eligible cached image at least 1600 pixels on its longest edge. The user approved a non-transactional estimate for the preview: all displayed prices are marked `Estimated preview price`, never presented as a source price. Use a recorded non-negative minor-unit amount divided by 100 when present, otherwise the deterministic category fallback; estimate CAD for Ferris Wheel Press and USD for Atlas Stationers or Truphae. Records are never marked source-price verified.
- Copy one selected cached source image per preview record into a generated local public preview directory. The generated dataset references only those local files.
- Each card says `Source details are being verified.` and labels its amount `Indicative price`. It is not linked to a product page, cannot be added to the bag, and makes no stock, shipping, checkout, availability, specifications, authorization, or rights claim.
- UI copy is English. There is no Shopify import, publication, deployment, GID construction, source recrawl, or batch staging of untracked files.

## Architecture

`generate-local-preview.mjs` reads the current manifest, applies closed preview category rules and source-fact gates, writes a small TypeScript dataset, and copies the selected local images under `public/products/local-preview/`. The home page reads that dataset alongside the existing audited catalog and displays visually distinct preview cards only in their selected category.

The preview dataset has its own `LocalPreviewProduct` type, including `priceKind: "estimated"`, preventing incomplete candidates from being coerced into `Product` or entering cart and product-detail code. The strict `import-local` pipeline remains the only path that can produce audited storefront products.

## Error handling and determinism

The generator validates the manifest shape, rejects unsafe relative media paths, copies only regular files inside a revision directory, and fails before writing if a selected file is unavailable. Selection is stable: records sort by category, source, and ID before applying the per-category cap. The generator replaces only its own output module and preview-media directory.

## Testing

Tests create a temporary manifest and candidate-media tree. They prove that the generator selects source-fact-complete records, omits incomplete/low-resolution/unmatched records, caps categories deterministically, writes local media paths, and never converts preview entries to audited products. A component-level unit test verifies the combined category count and preview-only interaction contract.

## Success criteria

The local homepage displays multiple sourced cards under categories from the existing crawl, clearly labels the data limitation without using preview/test wording, never exposes a transactional action for them, and retains the original audited catalog unchanged.
