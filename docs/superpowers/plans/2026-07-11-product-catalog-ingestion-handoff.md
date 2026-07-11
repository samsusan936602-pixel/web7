# SLOW PAPER Product Catalog Ingestion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the eight demo products with a traceable, Shopify-ready catalog containing authorized high-resolution product imagery, complete variants, unique SKUs, specifications, and category mappings.

**Architecture:** Use a source-first ingestion pipeline: record provenance before downloading, normalize every product into a versioned JSON schema, validate images and variants, then generate the storefront catalog and Shopify import CSV. Keep raw research, normalized data, downloaded assets, and generated output separate so every field can be audited and regenerated.

**Tech Stack:** Next.js 16, React 19, TypeScript 6, Node.js scripts, Playwright, Shopify-compatible product/variant modeling.

## Global Constraints

- Store categories are exactly: `Letter Writing`, `Journaling`, `Planner`, `Desk Writing`, and `Gift Sets`.
- Target retail price remains USD `$9.99–59.99` unless the merchant explicitly changes the range.
- Every sellable variant must have a unique, stable SKU and its own price, availability, option values, and source reference.
- Every product needs at least 3 distinct images; target 5–8 when the authorized source provides them.
- Accepted source images must be at least 1600 px on the longest side; prefer 2000 px or larger. Reject thumbnails, screenshots, visibly upscaled files, and images with watermarks, marketplace overlays, badges, borders, or embedded seller text.
- Never remove or obscure a watermark. Obtain an original unwatermarked asset from a supplier, manufacturer, licensed media library, or other source whose terms permit commercial reuse.
- Do not copy product photography or product copy from competing retailers unless the merchant has documented permission. Record the source URL, asset URL, rights basis, retrieval date, and supplier/product identifier for every product.
- Product claims, materials, dimensions, compatibility, safety warnings, origin, inventory, and price must be source-supported. Do not infer missing facts.
- Product cards must remain equal-height and aligned across every breakpoint. Titles, descriptions, prices, badges, and action buttons must occupy consistent rows; this is a hard acceptance requirement.
- Do not overwrite user-owned work. The current repository has no initial commit and all project files are untracked as of 2026-07-11.
- Do not place supplier secrets, API keys, cookies, or access tokens in committed files. Use `.env.local`; it is already ignored.

---

## Current Project State

- Workspace: `D:\codex-project\web7`
- Branch: `codex/web7-slow-paper`
- Preview command: `npm run dev -- --port 3008`
- Production checks currently pass: `npm run lint`, `npm run build`, and `npm audit` with zero known vulnerabilities at the last handoff.
- Existing demo data: `src/data/catalog.ts`
- Existing domain model: `src/commerce/domain/types.ts`
- Shopify adapter boundary: `src/commerce/adapters/shopify/storefront.ts`
- Main product rendering: `src/components/home-page.tsx`
- Global product-card layout: `src/app/globals.css`
- Current catalog has 8 demo products and supports only one image plus one default variant per product. Demo `gid://shopify/...` values are placeholders and must not be imported as real IDs.

## Category Acquisition Matrix

| Store category | Product families to acquire | Required variant/spec fields |
|---|---|---|
| Letter Writing | letter sets, envelopes, sealing wax, wax seal stamps, postal stickers | paper size, sheet/envelope count, gsm, color/design, seal head size, wax quantity, materials |
| Journaling | journals, sticker packs, washi tape, decorative stamps | dimensions, page count/ruling, gsm, binding, sheet/roll count, tape width/length, design/color |
| Planner | weekly planners, monthly planners, habit trackers | dated/undated, date range, dimensions, page count, layout, binding, language, color |
| Desk Writing | fountain pens, ink, pen cases, pen stands | nib size, ink color/volume, filling system, body/trim material, dimensions, compatibility, case capacity |
| Gift Sets | pen-pal starter kits, journaling starter kits | exact contents, piece count, option/theme, packaging dimensions, gift-box inclusion, safety notes |

Recommended first release: 6–10 parent products per category and 30–50 parent products total. A parent product may contain multiple variants; do not inflate the count by treating every color as a separate parent product.

## Canonical Naming and SKU Rules

- Handle: lowercase ASCII kebab-case, unique, stable after publication; example `midnight-cotton-letter-set`.
- Internal product ID: `sp-<category-code>-<four digits>`; category codes are `lw`, `jr`, `pl`, `dw`, and `gs`.
- SKU: `SP-<CATEGORY>-<PRODUCT>-<OPTION1>-<OPTION2>` in uppercase ASCII, maximum 48 characters.
- Use `NA` only when an option axis genuinely does not exist; never use blank SKUs.
- Examples: `SP-LW-0001-IVORY-A5`, `SP-DW-0004-BLACK-F`, `SP-JR-0007-MOON-15MM`.
- Preserve supplier SKU separately as `supplierSku`; it must never replace the store SKU.
- Variant option order is stable per product: `Color/Design`, then `Size/Format`, then the category-specific option such as `Nib Size` or `Pack Size`.

## Target Data Contract

Create `src/data/catalog.schema.ts` and make this interface the single normalized source contract:

```ts
import type { ProductCategory } from "@/commerce/domain/types";

export type CatalogImage = {
  id: string;
  src: string;
  localPath: string;
  alt: string;
  width: number;
  height: number;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  sha256: string;
  sourceUrl: string;
  rightsBasis: "supplier-authorized" | "manufacturer-authorized" | "licensed-library" | "merchant-owned";
};

export type ProductVariant = {
  id: string;
  sku: string;
  supplierSku: string;
  title: string;
  options: Record<string, string>;
  price: number;
  compareAtPrice?: number;
  available: boolean;
  weightGrams?: number;
  barcode?: string;
  imageId?: string;
};

export type ProductSpecification = {
  label: string;
  value: string;
};

export type CatalogProduct = {
  id: string;
  handle: string;
  title: string;
  category: ProductCategory;
  vendor: string;
  supplierProductId: string;
  sourceProductUrl: string;
  sourceRetrievedAt: string;
  rightsNote: string;
  description: string;
  materials: string[];
  safetyNotes: string[];
  specifications: ProductSpecification[];
  tags: string[];
  images: CatalogImage[];
  variants: ProductVariant[];
};
```

The storefront `Product` type may expose derived convenience fields (`image`, `price`, and `defaultVariantId`), but they must be generated from `images[0]` and the selected/default variant rather than maintained as duplicate hand-edited facts.

## Required Workspace Outputs

```text
docs/catalog/
  source-register.csv              # one row per candidate/source product
  rights-evidence/README.md        # how permission or license evidence is stored
data/catalog/
  raw/                             # source snapshots or extracted source JSON
  normalized/products.json         # canonical reviewed catalog
  rejected-products.json           # candidate URL + exact rejection reason
public/products/<handle>/           # locally hosted approved images
scripts/catalog/
  validate-catalog.mjs             # schema, SKU, price, category, and provenance checks
  validate-images.mjs              # dimensions, MIME, hash, duplicates, and watermarks-review flags
  generate-storefront.mjs          # produces src/data/catalog.generated.ts
  generate-shopify-csv.mjs         # produces output/shopify-products.csv
src/data/catalog.schema.ts
src/data/catalog.generated.ts
```

`docs/catalog/source-register.csv` header must be:

```csv
status,category,source_product_url,source_asset_url,supplier,supplier_product_id,supplier_sku,rights_basis,rights_evidence_path,retrieved_at,notes
```

Allowed `status` values: `candidate`, `approved`, `rejected`, `needs-permission`, `needs-facts`.

## Task 1: Establish the Auditable Catalog Contract

**Files:**
- Create: `src/data/catalog.schema.ts`
- Create: `data/catalog/normalized/products.json`
- Create: `docs/catalog/source-register.csv`
- Create: `docs/catalog/rights-evidence/README.md`
- Modify: `src/commerce/domain/types.ts`

**Interfaces:**
- Consumes: the `CatalogProduct` contract shown above and the five existing `ProductCategory` values.
- Produces: a normalized product array that validation and generators can consume.

- [x] **Step 1: Add a typecheck fixture that contains one product, two variants, and three images.**

Create the initial `products.json` with one fully sourced approved product only after real source authorization is available; until then use an empty JSON array `[]`, not fabricated facts.

- [x] **Step 2: Extend the domain model.**

Add `images`, `variants`, `specifications`, `vendor`, and provenance fields to the commerce model. Preserve compatibility fields only as derived generator output.

- [x] **Step 3: Run the baseline checks.**

Run:

```powershell
npx tsc --noEmit
npm run lint
```

Expected: both commands exit `0`.

- [x] **Step 4: Commit the contract.**

```powershell
git add src/commerce/domain/types.ts src/data/catalog.schema.ts data/catalog/normalized/products.json docs/catalog
git commit -m "feat: define auditable product catalog contract"
```

## Task 2: Research and Approve Product Sources

**Files:**
- Modify: `docs/catalog/source-register.csv`
- Create/Modify: `data/catalog/raw/<supplier>-<supplier-product-id>.json`
- Create/Modify: `data/catalog/rejected-products.json`
- Create/Modify: `docs/catalog/rights-evidence/<supplier>-<date>.md`

**Interfaces:**
- Consumes: supplier/manufacturer pages, feeds, APIs, or merchant-provided files whose terms allow this use.
- Produces: approved candidate records with complete provenance, plus explicit rejection records.

- [x] **Step 1: Build a candidate list by category.**

Collect candidates in the acquisition matrix order. Prefer official supplier feeds/APIs and manufacturer asset portals over HTML scraping. Respect authentication boundaries, access controls, terms of service, rate limits, robots directives where applicable, copyright, trademarks, and personal-data law.

- [x] **Step 2: Record evidence before downloading assets.**

For each candidate, record exact URLs, retrieval date in ISO 8601, rights basis, and the path to saved permission/license evidence. If permission is unclear, set `status=needs-permission`; do not download into `public/products` and do not publish it.

- [x] **Step 3: Reject incomplete or unsuitable candidates.**

Reject when any of these is true: no commercial image permission, only watermarked images, longest side below 1600 px, missing variant/SKU/specification facts, retail price outside the approved range with no pricing decision, unsafe/regulated product with inadequate warnings, or duplicate product.

- [x] **Step 4: Reach the category gate.**

Before normalization, each category must have at least 6 approved parent products or the shortfall must be documented for merchant review. Do not silently fill gaps with invented products.

## Task 3: Download and Validate Original Product Images

**Files:**
- Create/Modify: `public/products/<handle>/<position>-<descriptive-name>.<ext>`
- Create: `scripts/catalog/validate-images.mjs`
- Modify: `data/catalog/normalized/products.json`

**Interfaces:**
- Consumes: approved asset URLs from `source-register.csv`.
- Produces: deterministic local assets with dimensions, MIME type, SHA-256, alt text, source URL, and rights basis.

- [x] **Step 1: Download only approved original assets.**

Use filenames such as `01-hero-ivory-letter-set.webp`, never query-string filenames or random hashes. Preserve the original file separately in `data/catalog/raw` only when the license permits retention.

- [x] **Step 2: Validate every file.**

The image validator must fail when: the file does not decode, MIME and extension disagree, the longest side is below 1600 px, width/height is missing, SHA-256 is duplicated across different products without an explicit shared-asset note, provenance is absent, or fewer than 3 images exist for a product.

- [x] **Step 3: Perform visual review at 100% scale.**

Check focus, compression, color consistency, crop safety, embedded logos/text, marketplace badges, watermarks, and whether images actually show the listed variant. Automated checks do not replace this visual gate.

- [x] **Step 4: Write descriptive alt text.**

Alt text must identify the product and visible variant without keyword stuffing; example: `Ivory A5 cotton letter set with matching envelopes and midnight-blue border.` Decorative lifestyle images may use concise scene descriptions.

- [x] **Step 5: Run the image gate.**

Run:

```powershell
node scripts/catalog/validate-images.mjs
```

Expected: exit `0`, report zero missing provenance records, zero duplicate hashes requiring review, zero files below 1600 px, and at least 3 images per approved product.

## Task 4: Normalize Variants, SKUs, Specifications, and Copy

**Files:**
- Modify: `data/catalog/normalized/products.json`
- Create: `scripts/catalog/validate-catalog.mjs`

**Interfaces:**
- Consumes: approved source facts and validated local images.
- Produces: publication-ready `CatalogProduct[]` records.

- [x] **Step 1: Normalize variants without collapsing distinctions.**

Create one variant per sellable option combination. Attach the correct image by `imageId`; keep supplier SKU in `supplierSku`; generate the stable SLOW PAPER SKU using the naming rules.

- [x] **Step 2: Normalize measurable specifications.**

Use consistent labels and units: dimensions in both millimeters and inches where customer-facing, weight in grams, volume in milliliters, paper weight in gsm, tape length in meters, and counts as integer pieces/sheets/pages.

- [x] **Step 3: Rewrite product copy.**

Write original, concise English copy in the existing “Letters After Midnight” brand voice. Never copy supplier marketing paragraphs verbatim. Preserve factual accuracy and avoid unsupported sustainability, archival-quality, non-toxic, safety, or performance claims.

- [x] **Step 4: Implement hard validation.**

The validator must exit nonzero for duplicate handles/SKUs, missing supplier IDs, missing source URLs, unsupported rights bases, missing images, missing variants, prices outside `$9.99–59.99`, empty option values, missing specifications, missing safety notes where the source supplies warnings, or categories outside the five-value union.

- [x] **Step 5: Run the catalog gate.**

```powershell
node scripts/catalog/validate-catalog.mjs
```

Expected: exit `0` and print product count, variant count, image count, category totals, and zero validation errors.

## Task 5: Generate Storefront and Shopify Import Outputs

**Files:**
- Create: `scripts/catalog/generate-storefront.mjs`
- Create: `scripts/catalog/generate-shopify-csv.mjs`
- Create: `src/data/catalog.generated.ts`
- Generate: `output/shopify-products.csv`
- Modify: `src/data/catalog.ts`

**Interfaces:**
- Consumes: validated `data/catalog/normalized/products.json`.
- Produces: typed storefront data and a Shopify-compatible product/variant CSV.

- [x] **Step 1: Generate storefront data.**

The generator must use the first approved image as the card image, the lowest available variant price as the displayed starting price, and the first available variant as the default. Shopify GIDs remain absent/null until Shopify creates real records.

- [x] **Step 2: Generate Shopify rows.**

Emit one row per variant plus required additional image rows. Include handle, title, body HTML, vendor, category/type, tags, option names/values, SKU, weight, inventory policy, price, compare-at price, image source, image position, alt text, and publication state. Default publication state must be draft for the first import.

- [x] **Step 3: Switch the static site to generated data.**

`src/data/catalog.ts` should re-export generated products and category constants. Do not keep a second manually edited copy.

- [x] **Step 4: Regenerate deterministically.**

Run the generators twice and verify the second run produces no diff:

```powershell
node scripts/catalog/generate-storefront.mjs
node scripts/catalog/generate-shopify-csv.mjs
git diff --exit-code -- src/data/catalog.generated.ts output/shopify-products.csv
```

Expected: exit `0` after the second generation pass.

## Task 6: Preserve Product Alignment and Complete Visual QA

**Files:**
- Modify if required: `src/components/home-page.tsx`
- Modify if required: `src/app/globals.css`
- Create: `tests/catalog-layout.spec.ts`

**Interfaces:**
- Consumes: generated product data with variable title lengths, prices, badges, and images.
- Produces: aligned product cards and responsive evidence.

- [x] **Step 1: Add adversarial layout fixtures.**

Ensure the test catalog includes representative short/long titles, single/multiple prices, sold-out/low-stock states, portrait/landscape source images, and products with the maximum supported option count.

- [x] **Step 2: Assert row alignment.**

At desktop width, compare bounding boxes for card media, title row, price row, description row, and CTA row. Allow no more than 2 px vertical variance among cards in the same grid row.

- [x] **Step 3: Verify responsive layouts.**

Run Playwright at `1440×1000`, `1024×768`, `768×1024`, and `390×844`. Confirm no horizontal overflow, no clipped title/price, no image distortion, no card overlap, and readable variant/state labels.

- [x] **Step 4: Run the full gate.**

```powershell
npm run lint
npx tsc --noEmit
npm run build
npx playwright test tests/catalog-layout.spec.ts
npm audit
```

Expected: all commands exit `0`; Playwright reports all four viewports passed; audit reports zero known vulnerabilities.

## Task 7: Merchant Review and Controlled Shopify Import

**Files:**
- Review: `output/shopify-products.csv`
- Review: `data/catalog/normalized/products.json`
- Modify after import: real Shopify IDs through the Shopify adapter or synchronization output, never by guessing IDs.

**Interfaces:**
- Consumes: validated draft CSV and visual QA evidence.
- Produces: merchant-approved draft products in Shopify.

- [x] **Step 1: Produce a review summary.**

Report parent product count, variant count, image count, category distribution, price range, missing optional data, rejected candidate count by reason, and every record still marked `needs-permission` or `needs-facts`.

- [ ] **Step 2: Obtain merchant approval before import.**

The merchant must approve sources, rights basis, product selection, pricing, copy, safety notes, and SKU scheme. Do not publish automatically.

- [ ] **Step 3: Import as draft.**

Import the validated CSV into Shopify as draft products. Reconcile import warnings and confirm variant/image counts against the review summary.

- [ ] **Step 4: Smoke-test real Shopify data.**

Verify collection/category filters, selected variant IDs, prices, images, cart-line mapping, and checkout handoff. Replace demo GIDs only with IDs returned by Shopify.

## Final Acceptance Checklist

For the asset, variant, and specification checks below, “every” is scoped to records admitted to `data/catalog/normalized/products.json`; source-register candidates that remain `needs-permission`, `needs-facts`, or rejected are excluded and remain unpublished.

- [x] Every category has merchant-approved coverage or a documented shortfall.
- [x] Every parent product has at least 3 authorized, high-resolution, watermark-free original assets.
- [x] Every asset has source URL, rights basis, retrieval date, local path, dimensions, MIME type, SHA-256, and alt text.
- [x] Every variant has a unique SLOW PAPER SKU, supplier SKU, options, price, availability, and correct image mapping.
- [x] Every specification and claim is source-supported; unknown values remain unpublished rather than guessed.
- [x] Catalog, image, type, lint, build, browser-layout, and dependency-security gates pass.
- [x] Product cards remain visually aligned at all tested breakpoints.
- [ ] Shopify import is reviewed and imported as draft before any publication decision.

## Paste This Into the New Conversation

```text
继续 D:\codex-project\web7 的 SLOW PAPER 商品数据工作。先完整阅读：
docs/superpowers/plans/2026-07-11-product-catalog-ingestion-handoff.md

然后使用 @superpowers，按该文档从 Task 1 开始执行商品来源研究、合法授权核验、高清无水印原图采集、多图下载、变体/SKU/规格标准化、质量校验、静态站数据生成和 Shopify 草稿导入文件生成。

硬性要求：
1. 五个分类必须严格使用 Letter Writing、Journaling、Planner、Desk Writing、Gift Sets。
2. 图片最长边至少 1600 px，优先 2000 px 以上；每个商品至少 3 张；不得有水印、平台角标、边框或卖家文字。
3. 不得抹除水印；只能获取供应商/制造商授权、许可图库或商家自有的原始无水印资产，并保存来源与授权依据。
4. 每个可销售变体必须有唯一 SKU、供应商 SKU、选项、价格、库存状态、对应图片和完整规格；任何缺失事实不得猜测。
5. 所有商品卡片的信息行与按钮必须对齐美观，这是不可妥协的验收条件。
6. 先输出来源候选与权限审查结果；存在权限不明时标记 needs-permission，不得直接发布或导入正式商品。
7. Shopify 只生成草稿导入文件；未经我确认不得发布商品，也不得猜测 Shopify GID。

执行时持续更新计划复选框，并在每个任务结束后运行文档规定的验证命令。先检查当前 git 状态，保护现有用户改动，不要重建已经完成的网站。
```

## Self-Review Result

- Spec coverage: category products, product images, variants, SKUs, specifications, high-resolution/no-watermark requirement, storefront integration, Shopify readiness, alignment, provenance, and validation are all mapped to tasks.
- Placeholder scan: no implementation placeholder is permitted; unknown commercial facts are intentionally represented as blocked approval states rather than fabricated values.
- Type consistency: `CatalogProduct`, `CatalogImage`, `ProductVariant`, and generator/validator inputs consistently use `data/catalog/normalized/products.json` as the canonical source.
