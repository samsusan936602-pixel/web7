# Local Product Detail Copy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add restrained English descriptions and verified local details to every generated product detail page.

**Architecture:** A presentation-only helper will convert the existing generated product record into a category-specific description and an ordered list of factual detail rows. `LocalProductDetail` will render this view model without changing generated catalog data, crawler/import code, or the local cart protocol.

**Tech Stack:** Next.js, React, TypeScript, Node test runner, existing CSS.

## Global Constraints

- All new customer-facing copy is English.
- The product title and maker remain product-specific inputs to the copy.
- Do not invent materials, dimensions, compatibility, or other unsupported specifications.
- Details may use only existing generated-record fields or established local-cart behaviour.
- Never render source URLs, source links, supplier identifiers, supplier variants, or external product descriptions.
- Do not use `preview`, `test`, or `demo` in customer-facing output.
- Do not alter strict catalog, crawler/import, or Shopify pipelines.
- Preserve the existing gallery, price, stock status, cart action, and keyboard controls.

---

## File structure

- Create `src/commerce/catalog/local-product-detail-copy.ts`: converts a `LocalPreviewProduct` to local detail-page content.
- Create `tests/unit/local-product-detail-copy.test.ts`: verifies all eight category descriptions, factual details, and the fallback.
- Modify `src/components/local-product-detail.tsx`: renders the copy helper output.
- Modify `src/app/globals.css`: styles the description and detail-list additions in the existing product-detail layout.
- Modify `tests/unit/local-product-detail.test.ts`: protects the rendered local-detail contract and its prohibitions.

### Task 1: Local detail copy view model

**Files:**
- Create: `src/commerce/catalog/local-product-detail-copy.ts`
- Create: `tests/unit/local-product-detail-copy.test.ts`

**Interfaces:**
- Consumes: `LocalPreviewProduct` from `@/data/catalog.preview.generated`.
- Produces: `getLocalProductDetailCopy(product: LocalPreviewProduct): { description: string; details: Array<{ label: string; value: string }> }`.

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { getLocalProductDetailCopy } from "../../src/commerce/catalog/local-product-detail-copy";
import type { LocalPreviewProduct } from "../../src/data/catalog.preview.generated";

const product = (category: string, images = ["/one.jpg", "/two.jpg"]): LocalPreviewProduct => ({
  id: "one", source: "local", localVariantId: "local-one", category,
  title: "The Correspondence Piece", vendor: "Slow Paper", price: 20,
  currency: "USD", priceKind: "estimated", image: images[0], images,
  imageAlt: "The Correspondence Piece", sourceProductUrl: "https://example.com",
  inventoryLimit: 3, stockStatus: "low-stock",
});

test("local detail copy gives every storefront category a distinct English introduction", () => {
  for (const category of ["Fountain Pens", "Inks", "Ballpoint & Rollerball Pens", "Paper", "Desk Accessories", "Leather Accessories", "Stickers & Stamps", "Washi Tape"]) {
    const copy = getLocalProductDetailCopy(product(category));
    assert.match(copy.description, /The Correspondence Piece/);
    assert.match(copy.description, /Slow Paper/);
    assert.doesNotMatch(copy.description, /preview|test|demo/i);
  }
});

test("local detail copy exposes only local, verified detail rows", () => {
  assert.deepEqual(getLocalProductDetailCopy(product("Paper")).details, [
    { label: "Category", value: "Paper" },
    { label: "Maker", value: "Slow Paper" },
    { label: "Image views", value: "2" },
    { label: "Availability", value: "Few left" },
    { label: "Order limit", value: "3 per order" },
    { label: "Selection", value: "One default selection" },
  ]);
});

test("local detail copy has a minimal fallback for an unexpected category", () => {
  assert.match(getLocalProductDetailCopy(product("Unknown")).description, /The Correspondence Piece/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/unit/local-product-detail-copy.test.ts`

Expected: FAIL because `local-product-detail-copy` does not exist.

- [ ] **Step 3: Write minimal implementation**

```ts
import type { LocalPreviewProduct } from "@/data/catalog.preview.generated";

export type LocalProductDetailCopy = {
  description: string;
  details: Array<{ label: string; value: string }>;
};

const categoryIntroductions: Record<string, string> = {
  "Fountain Pens": "A considered fountain pen for unhurried notes and personal correspondence.",
  Inks: "An ink selection for letters, lists, and the everyday pleasure of putting pen to paper.",
  "Ballpoint & Rollerball Pens": "A writing instrument for the steady rhythm of daily notes and correspondence.",
  Paper: "A paper piece for notes, letters, and pages kept close to hand.",
  "Desk Accessories": "A desk accessory for an intentional, well-ordered writing space.",
  "Leather Accessories": "A leather accessory for keeping writing essentials close and considered.",
  "Stickers & Stamps": "A finishing detail for journals, letters, and small paper rituals.",
  "Washi Tape": "A paper accent for marking, layering, and personalising the page.",
};

export function getLocalProductDetailCopy(product: LocalPreviewProduct): LocalProductDetailCopy {
  const introduction = categoryIntroductions[product.category] ?? "A considered piece for a slower paper ritual.";
  return {
    description: `${product.title} by ${product.vendor}. ${introduction}`,
    details: [
      { label: "Category", value: product.category },
      { label: "Maker", value: product.vendor },
      { label: product.images.length === 1 ? "Image view" : "Image views", value: String(product.images.length) },
      { label: "Availability", value: product.stockStatus === "low-stock" ? "Few left" : "In stock" },
      { label: "Order limit", value: `${product.inventoryLimit} per order` },
      { label: "Selection", value: "One default selection" },
    ],
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node --experimental-strip-types --test tests/unit/local-product-detail-copy.test.ts`

Expected: PASS with 3 passing tests.

- [ ] **Step 5: Commit**

```bash
git add -- src/commerce/catalog/local-product-detail-copy.ts tests/unit/local-product-detail-copy.test.ts
git commit -m "feat: add local product detail copy"
```

### Task 2: Render and style local detail content

**Files:**
- Modify: `src/components/local-product-detail.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/unit/local-product-detail.test.ts`

**Interfaces:**
- Consumes: `getLocalProductDetailCopy(product)` from `@/commerce/catalog/local-product-detail-copy`.
- Produces: a local detail page showing the returned description and details in the existing `product-facts` article.

- [ ] **Step 1: Write the failing test**

```ts
test("the local product detail renders the local description and verified details", async () => {
  const component = await sourceAt(componentPath);

  assert.match(component, /getLocalProductDetailCopy\(product\)/);
  assert.match(component, /localProductCopy\.description/);
  assert.match(component, /localProductCopy\.details\.map/);
  assert.match(component, /detail\.label/);
  assert.match(component, /detail\.value/);
});

test("the local product detail never renders sources, supplier data, or prohibited customer wording", async () => {
  const route = await sourceAt(routePath);
  const component = await sourceAt(componentPath);

  for (const source of [route, component]) {
    assert.doesNotMatch(source, /sourceProductUrl/);
    assert.doesNotMatch(source, /target="_blank"/);
    assert.doesNotMatch(source, /fetch\s*\(|axios|XMLHttpRequest/);
    assert.doesNotMatch(renderedBody(source), /\bpreview\b|\btest\b|\bdemo\b/i);
  }
  assert.doesNotMatch(component, /supplier|variant picker|variant-picker/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/unit/local-product-detail.test.ts`

Expected: FAIL because the component does not consume or render `getLocalProductDetailCopy`.

- [ ] **Step 3: Write minimal implementation**

```tsx
import { getLocalProductDetailCopy } from "@/commerce/catalog/local-product-detail-copy";

export function LocalProductDetail({ product }: { product: LocalPreviewProduct }) {
  const localProductCopy = getLocalProductDetailCopy(product);
  // Keep existing gallery, cart, price, status, and keyboard code unchanged.
  return (
    <article className="product-facts">
      {/* existing breadcrumb, maker, title, price, availability, and CTA */}
      <p className="product-description">{localProductCopy.description}</p>
      <section className="product-source-facts" aria-labelledby="product-details-heading">
        <h2 id="product-details-heading">Details</h2>
        <dl>
          {localProductCopy.details.map((detail) => (
            <div key={detail.label}>
              <dt>{detail.label}</dt><dd>{detail.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </article>
  );
}
```

Add focused CSS alongside existing `.product-facts` and `.product-source-facts` rules:

```css
.product-description {
  max-width: 40rem;
  margin: 1.25rem 0 1.75rem;
  color: var(--muted-ink);
  font-size: 1.05rem;
  line-height: 1.65;
}

.product-source-facts dl > div {
  display: grid;
  grid-template-columns: minmax(8rem, 1fr) 2fr;
  gap: 1rem;
  padding: 0.8rem 0;
  border-top: 1px solid var(--line);
}
```

- [ ] **Step 4: Run focused tests to verify they pass**

Run: `node --experimental-strip-types --test tests/unit/local-product-detail-copy.test.ts tests/unit/local-product-detail.test.ts`

Expected: PASS with all local copy and local detail tests passing.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/local-product-detail.tsx src/app/globals.css tests/unit/local-product-detail.test.ts
git commit -m "feat: enrich local product details"
```

### Task 3: Verify the rendered storefront

**Files:**
- Modify: `design-qa.md` only if the visual result requires an updated QA record.
- Create: `output/playwright/local-product-detail-copy.png` only as an untracked visual artefact; do not stage it.

**Interfaces:**
- Consumes: completed local copy helper and product-detail component.
- Produces: verified local detail page with no source disclosure and no broken layout.

- [ ] **Step 1: Run all required static checks**

Run: `npm run test:unit`

Expected: PASS.

Run: `npm run lint`

Expected: PASS.

Run: `npx tsc --noEmit`

Expected: PASS.

- [ ] **Step 2: Run the local development server**

Run: `npm run dev`

Expected: Next.js serves `http://127.0.0.1:3000`.

- [ ] **Step 3: Visually inspect the three required routes**

Use Playwright to render:

```text
/
/products/local/ferris-wheel-press/6657698791518/
/checkout
```

Save any new screenshot only under `output/playwright/`. Confirm the local product route shows the description and six fact rows, while no source URL, source link, supplier identifier, or externally loaded product description is visible.

- [ ] **Step 4: Record visual QA when changed**

Append a concise dated entry to `design-qa.md` describing the verified local detail typography and factual list. Do not add customer-facing `preview`, `test`, or `demo` wording.

- [ ] **Step 5: Commit only task-owned QA documentation**

```bash
git add -- design-qa.md
git commit -m "docs: record local detail copy QA"
```
