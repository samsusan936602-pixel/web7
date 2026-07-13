# SLOW PAPER Product Image Semantic Audit

**Audit date:** 2026-07-13

**Scope:** all 160 locally generated concept products

**Decision rule:** a storefront product image must depict the exact named product being offered. Inspiration images, archive analogues, containers, components, and generic examples fail even when their licence and technical quality are acceptable.

## Result

- Reviewed: **160**
- Exact-product passes: **0**
- Rejected: **160**
- Existing manifest records marked `visualReview: "passed"`: **160**
- Storefront action: **quarantine every local concept until replacement evidence passes a new semantic gate**

The existing `visualReview` value is not a valid ecommerce approval. It covered licence, watermark, branding, resolution, and crop suitability, but never proved that the photographed object was the product named on the page.

## Category findings

| Category | Reviewed | Pass | Finding |
| --- | ---: | ---: | --- |
| Fountain Pens | 20 | 0 | Pen knives, styli, boxes, nibs, and components; not exact fountain pen products. |
| Inks | 20 | 0 | Inkwells and museum vessels; not bottles or packages of ink offered for sale. |
| Ballpoint & Rollerball Pens | 20 | 0 | Reed pens and historical styli; not exact ballpoint or rollerball products. |
| Paper | 20 | 0 | Manuscripts, books, fans, and pattern samples; not exact retail paper products. |
| Desk Accessories | 20 | 0 | Museum objects with loose thematic relationships; no exact sellable-product match. |
| Leather Accessories | 20 | 0 | Textile, beaded, and degraded objects; not exact leather retail products. |
| Refills & Converters | 20 | 0 | Historical tools and generic parts; not exact refill or converter SKUs. |
| Gift Sets | 20 | 0 | Boxes, inkstands, and single objects; not complete gift sets. |

## Root cause

The concept authoring data invents SLOW PAPER titles, product identities, prices, variants, and local SKUs around archive imagery. The image manifest contains 147 Metropolitan Museum of Art records and 13 Wikimedia Commons records. None is an exact source product page proving that the photographed object is the offered product. `scripts/catalog/concepts/generate.mjs` then converts these pairings into purchasable-looking storefront records, and `scripts/catalog/generate-storefront.mjs` merges all of them into `src/data/catalog.generated.ts`.

Two representative official records demonstrate the mismatch:

- Met object `210036` is officially a **Pen knife (part of a set)**, but the storefront presented the image as a fountain pen.
- Met object `250602` is officially a **Stylus**, but the storefront presented the image as a fountain pen.

## Evidence

- Item-level decisions: `output/audits/2026-07-13-product-image-review/audit-results.json`
- Contact sheets: `output/audits/2026-07-13-product-image-review/*.png`
- Local audit report: `output/audits/2026-07-13-product-image-review/audit-report.md`
- Editable Figma board: https://www.figma.com/design/XpccQ70FcgOCDwT8lA75tY
- Figma root section: node `2:2`, containing eight category cards and all 160 thumbnails.

## Replacement approval gate

A product may return to the storefront only when all conditions are true:

1. A canonical source product page identifies the same product.
2. The image shows that exact product and, when material, the selected variant.
3. Title, options, materials, specifications, and variant claims are source-backed.
4. Commercial reuse or merchant/manufacturer authorization is recorded.
5. The file passes watermark, third-party branding, resolution, crop, and hash checks.
6. A reviewer records an explicit semantic approval after viewing the product page and image together.

Category resemblance, visual inspiration, and an open archive licence are not sufficient.

## Archive inspiration separation

The 160 rejected product-image pairings and their 160 manifest records are preserved under `data/catalog/inspiration/` as non-commerce audit and visual-research evidence. Each copied record declares `sourceKind: "archive-inspiration"` and `nonCommerce: true`; the concept generator rejects explicitly classified raw records and referenced manifest images before semantic approval is considered.

The copied records retain the original fields so the failed pairings, provenance, and audit history remain mechanically traceable. Preserved product-like titles, prices, descriptions, specifications, options, and image labels are evidence of the rejected dataset, not verified commerce facts. They must not be used for storefront generation, product feeds, inventory, variants, SKUs, advertising, checkout, merchant imports, or publication. Technical review status and archive licensing do not override this prohibition.

The original concept files remain in place for this task. Their eventual removal requires a separate reviewed migration after record-count and deterministic content comparisons confirm no evidence was lost.

## Reproducible local review sheets

Run the deterministic renderer from the repository root:

```powershell
node --test scripts/catalog/concepts/render-semantic-review.test.mjs
node scripts/catalog/concepts/render-semantic-review.mjs
```

The renderer reads `products.json`, `image-manifest.json`, and `semantic-review.json` without modifying them. It writes an English, print-ready HTML contact-sheet copy to the ignored local path `output/local-semantic-review/semantic-review-contact-sheets.html`. Any `--output` override remains confined to that fixed directory under the current workspace. The renderer rejects lexical, real-path, and file-identity aliases with its inputs; hard-linked outputs; and symlink or junction components in the output path.

Before rendering, the command requires unique product handles, image IDs, and review keys; matching product/image ownership; and an explicit product reference to each reviewed image. Every recorded `localPath` must be a relative workspace-contained path to an existing regular file with no symlink or junction component. The local path is rewritten only as a relative reference from the generated HTML, allowing the sheet to display the repository asset when opened directly. A web-root `src` is never used as a fallback.

Output creation is fail-closed on Windows: the renderer writes and flushes a uniquely created same-directory temporary file, creates a new final filename only when it is absent, and removes the temporary name. An identical rerender is a no-op. If the generated bytes differ from an existing output, the command refuses replacement and leaves the prior file unchanged; choose a new filename inside `output/local-semantic-review/` or remove a known generated local copy deliberately. This avoids relying on destructive cross-platform replacement semantics. The output is non-commerce review material and is not an input to storefront generation.

Each card displays the recorded product title and handle, recorded source product title, source product URL, observed image subject, image ID, and decision beside the recorded local image. A missing source product title or other missing text evidence is shown as `Unknown / not recorded`; the renderer never derives a title from a handle, image ID, URL, alt text, or image appearance. Only canonical HTTP or HTTPS source-product URLs without embedded credentials are clickable. Other recorded URL text remains inert.

`data/catalog/concepts/review-template.json` is a non-commerce starting contract for a future human review. Its decision is `pending`, identity and reviewer fields are empty, and exact-match fields are `null`. In that state it deliberately fails the semantic approval validator. A reviewer must compare the source product page and image together and complete the full decision contract; rendering never creates or changes an approval decision.
