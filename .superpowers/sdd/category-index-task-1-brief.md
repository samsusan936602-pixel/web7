### Task 1: Render a text-only category index

**Files:**
- Modify: `tests/unit/home-page-preview.test.ts`
- Modify: `src/components/home-page.tsx:57-75,244-259`
- Modify: `src/app/globals.css:293-336,622-636,1526-1528,1602-1624`

**Interfaces:**
- Consume the existing `storefrontCategories`, `activeCategory`, `setActiveCategory`, and `revealCategory` in `HomePage`.
- Produce eight accessible buttons in `.category-dock`, each with `aria-pressed` and a text label only.

**Requirements:**
- Preserve the eight fixed storefront tabs, their order, their English labels, and the existing click/focus behavior.
- Remove `categoryIcon` and do not render any category icon in `.category-dock`.
- The category navigation must be a wrapping text index. Do not use an enclosing card, heavy shadow, colored button fill, visible scrollbar, horizontal scrolling, scroll-snap, or clipped labels.
- The active category must use a slim oxblood underline and higher-contrast text. Hover and keyboard focus must remain visible.
- Do not change catalog/import/Shopify pipelines, local detail routes, checkout behavior, or unrelated storefront copy.
- Screenshot files may only be written under `output/playwright/` and must not be staged. Do not stage `.superpowers`.

**TDD:**
1. Add this source-level test to `tests/unit/home-page-preview.test.ts`:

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

2. Run `node --experimental-strip-types --test tests/unit/home-page-preview.test.ts` and confirm the new test fails because the existing dock still calls `categoryIcon(category)` and renders `<Icon ... />`.
3. Remove `categoryIcon` from `src/components/home-page.tsx`. Render the map as buttons with the existing `key`, `aria-pressed`, class selection, `onClick`, `onFocus`, and only `<span>{category}</span>` inside.
4. Update the CSS so `.category-dock` uses `display: flex`, `flex-wrap: wrap`, `gap: 0 30px`, `max-width: min(1320px, calc(100% - 36px))`, transparent background, no shadow, no border except a `border-bottom: 1px solid rgba(239, 229, 210, 0.16)`, and `overflow: visible`. `.category-tab` must use transparent background, `flex: 0 0 auto`, 42px minimum height, compact 13px bold sans-serif text, muted cream default color, and a 2px `::after` underline. Only `.category-tab.active::after` gets `background: var(--oxblood)`. Retain a 2px cream focus outline.
5. At max-width 640px keep flex wrapping, make the gap `0 20px`, use 38px minimum height/12px text, and remove all horizontal scrolling, touch pan, and scroll-snap rules.
6. Re-run the focused test and report GREEN evidence. Then run `npm run test:unit`, `npm run lint`, and `npx tsc --noEmit`.
7. Capture desktop and mobile page screenshots under `output/playwright/` if the existing dev server is available.

**Working-tree safety:**
- This shared worktree contains unrelated dirty and staged changes. Preserve all of them. Do not reset, restore, clean, bulk-stage, or commit. Use `apply_patch` for code changes.

**Report:** Write a detailed report to `.superpowers/sdd/category-index-task-1-report.md` covering implementation, RED/GREEN evidence, full test results, screenshots, changed files, and self-review. Return only status, one-line test summary, concerns, and the report path.
