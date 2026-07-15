# Local Catalog Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render a local-only, non-transactional preview of eligible crawled candidate products without changing the strict catalog import pipeline.

**Architecture:** A Node generator emits an isolated preview module and local preview-media directory from the immutable review manifest. The home page combines the display-only preview products with the existing audited products while keeping preview entries outside cart and product-detail flows.

**Tech Stack:** Node.js ESM, Node test runner, Next.js 16, React 19, TypeScript.

## Global Constraints

- Do not modify `data/catalog/normalized/products.json`, `src/data/catalog.generated.ts`, the strict importer, crawler candidates, or the review manifest.
- Select only a title, canonical product URL, and eligible local image with longest edge at least 1600px as already recorded in the manifest. Render every price as exactly `Estimated preview price`, never as a source price. Use recorded non-negative minor-unit amount / 100 when present; otherwise use deterministic category fallbacks. Estimate CAD for Ferris Wheel Press and USD for Atlas Stationers or Truphae.
- Use a closed, deterministic title-keyword mapping for a preview-only category; unmatched records are omitted.
- Cap each existing storefront category at 20; do not pad categories.
- Every preview card displays exactly `Source details are being verified.` plus `Indicative price`, contains no preview/test wording, and provides no add-to-bag, product-detail, stock, shipping, checkout, rights, or authorization claim.
- UI text is English. Do not import, publish, deploy, or interact with Shopify.
- Preserve existing user changes and stage only task-owned files.

---

### Task 1: Generate and render the isolated local preview

**Files:**
- Create: `scripts/catalog/generate-local-preview.mjs`
- Create: `scripts/catalog/generate-local-preview.test.mjs`
- Create: `src/data/catalog.preview.generated.ts`
- Modify: `package.json`
- Modify: `src/components/home-page.tsx`
- Modify: `tests/unit/home-page-preview.test.ts`

**Interfaces:**
- Produces `LocalPreviewProduct` records with `id`, `category`, `title`, `vendor`, `price`, `currency`, `image`, `imageAlt`, and `sourceProductUrl`.
- The home page consumes `previewProducts` and must render them only via a preview-specific card.

- [ ] **Step 1: Write failing generator tests**

```js
test("selects a local preview image and caps deterministic preview products", async () => {
  const result = await generateLocalPreview({ root, manifestPath, outputPath, publicPath, cap: 1 });
  assert.deepEqual(result.products.map((product) => product.id), ["ferris-wheel-press:first"]);
  assert.equal(result.products[0].image, "/products/local-preview/ferris-wheel-press/first.jpg");
  assert.equal(await stat(path.join(publicPath, "ferris-wheel-press", "first.jpg")).then(() => true), true);
});

test("omits candidates with incomplete source facts, low-resolution media, or no closed title match", async () => {
  const result = await generateLocalPreview({ root, manifestPath, outputPath, publicPath, cap: 20 });
  assert.equal(result.products.length, 1);
});
```

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/generate-local-preview.test.mjs`

Expected: FAIL because `generate-local-preview.mjs` does not exist.

- [ ] **Step 3: Implement the minimal isolated generator**

```js
export const PREVIEW_NOTICE = "Local preview — source facts may be incomplete.";
export const PREVIEW_CATEGORIES = Object.freeze([
  ["Fountain Pens", [/\\bfountain pen\\b/i]],
  ["Inks", [/\\bink\\b/i]],
  ["Ballpoint & Rollerball Pens", [/\\b(ballpoint|rollerball)\\b/i]],
  ["Paper", [/\\b(notebook|journal|paper)\\b/i]],
  ["Desk Accessories", [/\\b(inkwell|pen stand|desk)\\b/i]],
  ["Leather Accessories", [/\\bleather\\b/i]],
  ["Refills & Converters", [/\\b(refill|converter)\\b/i]],
  ["Gift Sets", [/\\b(gift set|pen set)\\b/i]],
]);
```

Read the current manifest only. For each record, accept only exact recorded title, source URL, and a local `eligible` image whose longest edge is at least 1600. Emit `priceKind: "estimated"`; use a recorded non-negative minor-unit amount / 100 when present, otherwise use category fallbacks: Fountain Pens 95, Inks 25, Ballpoint & Rollerball Pens 35, Paper 20, Desk Accessories 45, Leather Accessories 55, Refills & Converters 15, Gift Sets 80. Map `ferris-wheel-press` to CAD and `atlas-stationers`/`truphae` to USD. Resolve `candidatePath` inside the record revision directory; reject traversal and missing files. Sort `[category, source, id]`, cap each category, copy one image to `public/products/local-preview/<source>/<id><extension>`, and generate the module. Add `catalog:preview-local` to `package.json`.

- [ ] **Step 4: Verify GREEN**

Run: `node --test scripts/catalog/generate-local-preview.test.mjs`

Expected: PASS.

- [ ] **Step 5: Write failing home-page behavior test**

```ts
test("keeps a local preview product outside transactional product cards", () => {
  expect(renderHomePreview({ audited: [], preview: [previewProduct] })).toContain("Source details are being verified.");
  expect(renderHomePreview({ audited: [], preview: [previewProduct] })).not.toContain("Add to bag");
});
```

- [ ] **Step 6: Implement preview card integration**

Add a dedicated `LocalPreviewProductCard` to `home-page.tsx`. Render a local image, title, category, the exact notice `Source details are being verified.`, exactly `Indicative price` with the estimated amount, and an external `View source` link with `target="_blank"` and `rel="noreferrer"`. Do not call cart code or `ProductCard` for preview data. Filter audited and preview products by the active category and use their combined count. Add the component-level test using the project’s existing test pattern.

- [ ] **Step 7: Run focused verification and generate current preview assets**

Run:

```powershell
node --test scripts/catalog/generate-local-preview.test.mjs
npm run catalog:preview-local
npm run test:unit
npm run lint
npx tsc --noEmit
```

Expected: all tests pass; the generator reports nonzero preview products when current source facts permit them; TypeScript and lint pass.

- [ ] **Step 8: Render and inspect the homepage**

Run the local dev server and use Playwright to load `/`, activate each populated category, and save `output/playwright/local-catalog-preview.png`. Verify the preview notice, source link, English copy, and absence of add-to-bag action on preview cards.

- [ ] **Step 9: Commit task-owned files only**

```bash
git add docs/superpowers/specs/2026-07-15-local-catalog-preview-design.md docs/superpowers/plans/2026-07-15-local-catalog-preview.md scripts/catalog/generate-local-preview.mjs scripts/catalog/generate-local-preview.test.mjs src/data/catalog.preview.generated.ts src/components/home-page.tsx tests/unit/home-page-preview.test.ts package.json public/products/local-preview
git commit -m "feat: render local catalog preview"
```
