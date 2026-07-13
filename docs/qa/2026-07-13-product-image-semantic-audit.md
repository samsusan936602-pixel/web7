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
