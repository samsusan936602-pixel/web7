# Catalog Index Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the category button rail with an accessible, wrapping editorial text index that has no horizontal scrollbar.

**Architecture:** Keep `storefrontCategories` and HomePage state unchanged. Simplify only the category-dock JSX and override its existing CSS in `globals.css`; category filtering continues to use the same buttons, click handler, focus handler, and `aria-pressed` state.

**Tech Stack:** Next.js, React, TypeScript, CSS, Node test runner.

## Global Constraints

- Preserve the eight fixed storefront tabs and their existing order.
- Do not change product catalog/import/Shopify pipelines, local product detail routes, checkout behavior, or storefront copy outside the category index.
- UI remains English and must not use preview/test wording.
- Do not write screenshots outside `output/playwright/` or stage screenshots.

---

### Task 1: Render a text-only category index

**Files:**
- Modify: `tests/unit/home-page-preview.test.ts`
- Modify: `src/components/home-page.tsx:57-75,244-259`
- Modify: `src/app/globals.css:293-336,622-636,1526-1528,1602-1624`

**Interfaces:**
- Consumes: `storefrontCategories`, `activeCategory`, `setActiveCategory`, and `revealCategory` already defined by `HomePage`.
- Produces: eight accessible buttons in `.category-dock`, each with `aria-pressed` and a text label only.

- [ ] **Step 1: Write the failing source-level test**

Add this test to `tests/unit/home-page-preview.test.ts`:

```ts
test("category navigation is a text-only index without a horizontal scroll rail", async () => {
  const { source } = await localPreviewCardSource();
  const dockStart = source.indexOf('<section className="category-dock"');
  const dockEnd = source.indexOf('</section>', dockStart);
  const dock = source.slice(dockStart, dockEnd);

  assert.match(dock, /storefrontCategories\.map/);
  assert.match(dock, /aria-pressed=\{activeCategory === category\}/);
  assert.match(dock, /onClick=\{\(\) => setActiveCategory\(category\)\}/);
  assert.match(dock, /<span>\{category\}<\/span>/);
  assert.doesNotMatch(dock, /<Icon /);
  assert.doesNotMatch(dock, /categoryIcon\(category\)/);
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run:

```powershell
node --experimental-strip-types --test tests/unit/home-page-preview.test.ts
```

Expected: FAIL in `category navigation is a text-only index without a horizontal scroll rail`, because the dock still renders `categoryIcon(category)` and `<Icon ... />`.

- [ ] **Step 3: Implement the minimal JSX change**

In `src/components/home-page.tsx`, remove the now-unused `categoryIcon` helper. In the category dock map, remove the icon declaration and the icon element while retaining the button and span:

```tsx
{storefrontCategories.map((category) => (
  <button
    key={category}
    aria-pressed={activeCategory === category}
    className={activeCategory === category ? "category-tab active" : "category-tab"}
    onClick={() => setActiveCategory(category)}
    onFocus={revealCategory}
  >
    <span>{category}</span>
  </button>
))}
```

Replace the category-dock/category-tab rules and their responsive overrides with a wrapping text index:

```css
.category-dock {
  position: relative;
  z-index: 2;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 30px;
  max-width: min(1320px, calc(100% - 36px));
  margin: -16px auto 0;
  padding: 20px 0 16px;
  border: 0;
  border-bottom: 1px solid rgba(239, 229, 210, 0.16);
  border-radius: 0;
  overflow: visible;
  background: transparent;
  box-shadow: none;
}

.category-tab {
  position: relative;
  flex: 0 0 auto;
  min-height: 42px;
  padding: 0;
  border: 0;
  color: rgba(239, 229, 210, 0.62);
  background: transparent;
  font-family: var(--font-sans);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
  transition: color 180ms ease;
}

.category-tab::after {
  position: absolute;
  right: 0;
  bottom: 2px;
  left: 0;
  height: 2px;
  content: "";
  background: transparent;
}

.category-tab.active,
.category-tab:hover:not(.active) {
  color: var(--paper);
  background: transparent;
}

.category-tab.active::after {
  background: var(--oxblood);
}

.category-tab:focus-visible {
  z-index: 1;
  color: var(--paper);
  outline: 2px solid rgba(239, 229, 210, 0.88);
  outline-offset: 5px;
}

@media (max-width: 640px) {
  .category-dock {
    gap: 0 20px;
    margin-top: -8px;
    padding-block: 16px 12px;
    overflow: visible;
    scroll-snap-type: none;
    touch-action: auto;
  }

  .category-tab {
    flex: 0 0 auto;
    min-height: 38px;
    font-size: 12px;
    scroll-snap-align: none;
  }
}
```

Remove now-obsolete category-dock/category-tab declarations from the older desktop/tablet/mobile media blocks so they do not reintroduce the grid or horizontal scroll rail.

- [ ] **Step 4: Run the focused test to verify it passes**

Run:

```powershell
node --experimental-strip-types --test tests/unit/home-page-preview.test.ts
```

Expected: PASS with four passing tests.

- [ ] **Step 5: Run complete verification and capture the index**

Run:

```powershell
npm run test:unit
npm run lint
npx tsc --noEmit
node -e "const {chromium}=require('playwright'); (async()=>{const browser=await chromium.launch({headless:true}); const page=await browser.newPage({viewport:{width:1440,height:1024}}); await page.goto('http://127.0.0.1:3000/',{waitUntil:'networkidle'}); await page.screenshot({path:'output/playwright/category-index-desktop.png'}); await page.setViewportSize({width:390,height:844}); await page.reload({waitUntil:'networkidle'}); await page.screenshot({path:'output/playwright/category-index-mobile.png'}); await browser.close()})().catch(error=>{console.error(error);process.exitCode=1})"
```

Expected: all commands exit 0; desktop and mobile captures show all categories without a browser horizontal scrollbar or clipped category labels.

- [ ] **Step 6: Stage only task-owned source, test, and documentation files**

Run:

```powershell
git add -- 'src/components/home-page.tsx' 'src/app/globals.css' 'tests/unit/home-page-preview.test.ts' 'docs/superpowers/specs/2026-07-16-catalog-index-navigation-design.md' 'docs/superpowers/plans/2026-07-16-catalog-index-navigation.md'
```

Expected: no `public`, `.superpowers`, `output`, or `test-results` path is staged.
