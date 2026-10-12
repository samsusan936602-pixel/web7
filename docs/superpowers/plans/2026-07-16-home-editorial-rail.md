# Home Editorial Rail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the oversized home-page editorial, journaling, and assurance blocks with one compact, responsive editorial rail that retains the established Slow Paper visual language.

**Architecture:** `HomePage` will render one `editorial-rail` section after the catalog rather than four independent high-padding sections. The rail keeps the existing licensed writing-desk photograph, pairs it with concise editorial copy, and presents the three approved assurances as a lightweight horizontal list. CSS owns the desktop two-column composition and its mobile single-column/vertical-list transition; no catalog, checkout, policy, or import pipeline code changes.

**Tech Stack:** Next.js App Router, React, TypeScript, Motion, `next/image`, CSS, Node's built-in test runner.

## Global Constraints

- Preserve the 142 generated local product cards and exactly eight fixed storefront tabs.
- Keep Paper limited to genuine sketchbook and swatchbook matches; do not change catalog/import/Shopify pipelines.
- Generated local product detail pages must not expose source links, supplier identifiers, supplier variants, or external descriptions.
- Browser-local checkout stays local only; do not add payment collection, external orders, shipping/tax promises, or Shopify identifiers.
- Customer-facing UI is English and must not contain preview, test, or demo wording.
- Reuse the existing licensed writing-desk image; do not introduce generated or stock imagery.
- Do not reset, clean, checkout, restore, bulk-stage, or commit from the mixed worktree. Stage only the exact task-owned source/test paths after implementation; do not stage `public`, `.superpowers`, `output`, or `test-results`.
- When visual work changes, render `/`, a generated local product page, and `/checkout` at `http://127.0.0.1:3000`, plus the home page at 390px. Save any new captures only under `output/playwright/` and leave them unstaged.

---

## File Structure

- Modify `tests/unit/home-page-preview.test.ts`: add source-level contract coverage for the single compact rail, its anchors, its three assurances, and removal of the retired oversized structures.
- Modify `src/components/home-page.tsx`: replace the four oversized post-catalog sections with semantic rail markup and remove icons that no longer have a consumer.
- Modify `src/app/globals.css`: replace retired section rules with tightly bounded editorial-rail desktop and mobile styles without changing unrelated catalog, checkout, policy, or footer rules.
- Create `docs/superpowers/plans/2026-07-16-home-editorial-rail.md`: this implementation plan; it is documentation only and must remain unstaged unless explicit approval is given.

### Task 1: Lock the compact-rail page contract

**Files:**
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\tests\unit\home-page-preview.test.ts`
- Test: `D:\codex-project\web7\.worktrees\slow-paper-crawler\tests\unit\home-page-preview.test.ts`

**Interfaces:**
- Consumes: the full `src/components/home-page.tsx` source returned by `localPreviewCardSource()`.
- Produces: a failing regression test named `the home page uses one compact editorial rail after the catalog` that Task 2 makes pass.

- [ ] **Step 1: Write the failing test**

Append this test after the category-navigation test. Keep the existing tests unchanged.

```ts
test("the home page uses one compact editorial rail after the catalog", async () => {
  const { source } = await localPreviewCardSource();

  assert.match(source, /<motion\.section className="editorial-rail"[\s\S]*id="letters"/);
  assert.match(source, /id="journaling"/);
  assert.match(source, /id="kits"/);
  assert.match(source, /className="editorial-rail-assurances"/);
  for (const assurance of ["Privacy by design", "Honest store status", "Source-backed product facts"]) {
    assert.match(source, new RegExp(assurance));
  }

  for (const retiredStructure of [
    'className="letters-section"',
    'className="kit-section"',
    'className="journaling-section"',
    'className="trust-section"',
    'className="journal-grid"',
    'className="kit-builder"',
  ]) {
    assert.doesNotMatch(source, new RegExp(retiredStructure));
  }
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `node --experimental-strip-types --test tests/unit/home-page-preview.test.ts`

Expected: FAIL in `the home page uses one compact editorial rail after the catalog`, because `editorial-rail` does not yet exist in `HomePage`; all pre-existing assertions remain green.

### Task 2: Consolidate the post-catalog markup into the editorial rail

**Files:**
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\src\components\home-page.tsx:10-20`
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\src\components\home-page.tsx:270-365`
- Test: `D:\codex-project\web7\.worktrees\slow-paper-crawler\tests\unit\home-page-preview.test.ts`

**Interfaces:**
- Consumes: the `editorial-rail` contract from Task 1 and the existing `reveal()` animation helper.
- Produces: one `<motion.section className="editorial-rail" id="letters">` with `#journaling` and `#kits` in meaningful visible content, a reusable existing image URL, and `.editorial-rail-assurances` holding exactly the three existing assurance messages.

- [ ] **Step 1: Remove the three no-longer-used editorial icon imports**

In the `@phosphor-icons/react` import, delete only `Notebook`, `PenNib`, and `SealCheck`. Keep `CaretRight`, `ShieldCheck`, `Truck`, and `Package`, because the compact rail continues to use them.

```ts
  MagnifyingGlass,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBagOpen,
  Truck,
```

- [ ] **Step 2: Replace the four post-catalog sections with this single section**

Replace everything from `<motion.section className="letters-section"` through the closing `</motion.section>` of the trust section with the following JSX. Preserve the newsletter section immediately after it.

```tsx
      <motion.section className="editorial-rail" id="letters" {...reveal()}>
        <div className="editorial-rail-main">
          <div className="editorial-rail-copy">
            <p className="editorial-rail-kicker">For letters, journals, and daily notes</p>
            <h2 id="journaling">Make room for the page.</h2>
            <p>
              Choose the thought worth keeping, then give it a clear surface and a writing tool that feels comfortable in hand.
            </p>
            <a href="#shop" className="text-link">
              Browse the collection
              <CaretRight size={17} weight="bold" />
            </a>
          </div>

          <figure className="editorial-rail-image" id="kits">
            <Image
              src="https://images.unsplash.com/photo-1774891937561-da8dd95bd9c9?auto=format&fit=crop&w=1200&q=85"
              alt="Writing materials arranged on a desk"
              width={900}
              height={720}
            />
            <figcaption>A simple writing ritual</figcaption>
          </figure>
        </div>

        <div className="editorial-rail-assurances" aria-label="Store assurances">
          <div>
            <ShieldCheck size={22} weight="regular" aria-hidden="true" />
            <div>
              <h3>Privacy by design</h3>
              <p>Nonessential analytics and marketing remain off.</p>
            </div>
          </div>
          <div>
            <Truck size={22} weight="regular" aria-hidden="true" />
            <div>
              <h3>Honest store status</h3>
              <p>Browser-local order records only. Payment, shipping, and support are unavailable.</p>
            </div>
          </div>
          <div>
            <Package size={22} weight="regular" aria-hidden="true" />
            <div>
              <h3>Source-backed product facts</h3>
              <p>Materials, specifications, variants, availability, and source notes are shown only when recorded.</p>
            </div>
          </div>
        </div>
      </motion.section>
```

- [ ] **Step 3: Run the focused test to verify the markup passes**

Run: `node --experimental-strip-types --test tests/unit/home-page-preview.test.ts`

Expected: PASS with six tests, including `the home page uses one compact editorial rail after the catalog`.

### Task 3: Style the rail for a compact desktop composition and a readable mobile stack

**Files:**
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\src\app\globals.css:355-365`
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\src\app\globals.css:718-887`
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\src\app\globals.css:1568-1576`
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\src\app\globals.css:1655-1663`
- Test: `D:\codex-project\web7\.worktrees\slow-paper-crawler\tests\unit\home-page-preview.test.ts`

**Interfaces:**
- Consumes: `.editorial-rail`, `.editorial-rail-main`, `.editorial-rail-copy`, `.editorial-rail-image`, and `.editorial-rail-assurances` emitted by Task 2.
- Produces: a two-column editorial row and three-column compact assurance strip above 981px, then a single-column rail and vertical assurance list at 980px and below.

- [ ] **Step 1: Change the shared section selector to use the new rail**

Replace the retired selector names in the shared max-width/padding rule with only the live sections.

```css
.shop-section,
.editorial-rail,
.newsletter-section,
.site-footer {
  max-width: 1240px;
  margin: 0 auto;
  padding: clamp(64px, 8vw, 96px) clamp(18px, 4vw, 48px);
}
```

- [ ] **Step 2: Replace the retired letters, kit, journal, and trust rules with these rail rules**

Delete the rules for `.letter-panel`, `.letter-copy`, `.letter-stack`, `.kit-section`, `.kit-control`, `.kit-builder`, `.editorial-lead`, `.kit-details`, `.editorial-copy`, `.wide`, `.journal-grid`, and `.trust-section`. Insert the following rules in their place, keeping the existing `.text-link` rule.

```css
.editorial-rail {
  display: grid;
  gap: 24px;
  padding-top: clamp(64px, 8vw, 96px);
  padding-bottom: clamp(64px, 8vw, 96px);
}

.editorial-rail-main {
  display: grid;
  grid-template-columns: minmax(0, 0.84fr) minmax(360px, 1.16fr);
  align-items: center;
  gap: clamp(32px, 6vw, 92px);
  padding-bottom: 28px;
  border-bottom: 1px solid rgba(239, 229, 210, 0.15);
}

.editorial-rail-copy {
  display: grid;
  justify-items: start;
  gap: 20px;
  max-width: 500px;
}

.editorial-rail-kicker,
.editorial-rail-image figcaption {
  margin: 0;
  color: var(--moon);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.editorial-rail-copy h2 {
  margin: 0;
  font-family: var(--font-display), Georgia, serif;
  font-size: clamp(42px, 5.4vw, 68px);
  font-weight: 600;
  line-height: 0.98;
}

.editorial-rail-copy > p:not(.editorial-rail-kicker) {
  max-width: 46ch;
  margin: 0;
  color: rgba(239, 229, 210, 0.72);
  font-size: 16px;
  line-height: 1.65;
}

.editorial-rail-image {
  display: grid;
  gap: 12px;
  margin: 0;
}

.editorial-rail-image img {
  width: 100%;
  aspect-ratio: 16 / 10;
  border: 1px solid rgba(239, 229, 210, 0.14);
  border-radius: var(--radius);
  object-fit: cover;
}

.editorial-rail-assurances {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

.editorial-rail-assurances > div {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  gap: 12px;
  min-width: 0;
  padding: 6px 0;
}

.editorial-rail-assurances svg {
  color: var(--moon);
}

.editorial-rail-assurances h3,
.editorial-rail-assurances p {
  margin: 0;
}

.editorial-rail-assurances h3 {
  font-family: var(--font-display), Georgia, serif;
  font-size: 21px;
  font-weight: 600;
  line-height: 1.08;
}

.editorial-rail-assurances p {
  margin-top: 6px;
  color: rgba(239, 229, 210, 0.66);
  font-size: 13px;
  line-height: 1.5;
}
```

- [ ] **Step 3: Replace obsolete responsive selectors with the rail selectors**

At the `@media (max-width: 980px)` block, use the following grid override in place of the retired journal/trust/letters/kit selectors.

```css
  .product-grid,
  .newsletter-section,
  .site-footer,
  .editorial-rail-main,
  .editorial-rail-assurances {
    grid-template-columns: 1fr;
  }

  .editorial-rail-main {
    gap: 30px;
  }
```

At the `@media (max-width: 640px)` block, use this shared selector and add the following compact spacing adjustments.

```css
  .shop-section,
  .editorial-rail,
  .newsletter-section,
  .site-footer {
    padding-inline: 18px;
  }

  .editorial-rail {
    gap: 20px;
  }

  .editorial-rail-main {
    padding-bottom: 22px;
  }

  .editorial-rail-copy h2 {
    font-size: clamp(42px, 14vw, 58px);
  }

  .editorial-rail-assurances {
    gap: 14px;
  }
```

- [ ] **Step 4: Run the focused test and static checks**

Run: `node --experimental-strip-types --test tests/unit/home-page-preview.test.ts`

Expected: PASS with six tests.

Run: `npm run lint`

Expected: exit code 0.

Run: `npx tsc --noEmit`

Expected: exit code 0.

### Task 4: Verify the compact layout in the browser without altering product or checkout behavior

**Files:**
- Modify: none.
- Create (untracked only): `D:\codex-project\web7\.worktrees\slow-paper-crawler\output\playwright\home-editorial-rail-desktop.png`
- Create (untracked only): `D:\codex-project\web7\.worktrees\slow-paper-crawler\output\playwright\home-editorial-rail-mobile.png`

**Interfaces:**
- Consumes: the completed rail markup and styles from Tasks 2-3 and the existing local server at `http://127.0.0.1:3000`.
- Produces: visual evidence that the post-catalog area is compact, readable, responsive, and does not disturb generated local products or local-only checkout.

- [ ] **Step 1: Start the development server if it is not already serving the worktree**

Run: `npm run dev`

Expected: Next.js reports a local URL including `http://127.0.0.1:3000` or `http://localhost:3000`. Keep this process running only for browser checks.

- [ ] **Step 2: Capture and inspect the desktop home page**

Run: `npx playwright screenshot --viewport-size="1440,1000" http://127.0.0.1:3000 output/playwright/home-editorial-rail-desktop.png`

Expected: the catalog is followed by one bounded two-column editorial row and a single short three-item assurance line; there are no oversized quote slabs, three tall journal cards, or three tall assurance cards.

- [ ] **Step 3: Capture and inspect the mobile home page**

Run: `npx playwright screenshot --viewport-size="390,844" http://127.0.0.1:3000 output/playwright/home-editorial-rail-mobile.png`

Expected: copy appears before the image, the assurance entries form a readable vertical list, no horizontal overflow occurs, and the header remains usable.

- [ ] **Step 4: Check an existing generated local detail page and checkout**

Run: `npx playwright screenshot --viewport-size="1440,1000" http://127.0.0.1:3000/products/local/ferris-wheel-press/4816979066974 output/playwright/home-editorial-rail-local-detail.png`

Expected: the generated local detail page does not show source URLs, supplier names, supplier variants, or external descriptions.

Run: `npx playwright screenshot --viewport-size="1440,1000" http://127.0.0.1:3000/checkout output/playwright/home-editorial-rail-checkout.png`

Expected: checkout continues to communicate browser-local order records only and does not collect payment or offer external ordering.

- [ ] **Step 5: Run the required full test suite**

Run: `npm run test:unit`

Expected: all unit tests pass.

Run: `npm run lint`

Expected: exit code 0.

Run: `npx tsc --noEmit`

Expected: exit code 0.

- [ ] **Step 6: Stage only implementation-owned source and test files after the checks pass**

Run: `git add -- src/components/home-page.tsx src/app/globals.css tests/unit/home-page-preview.test.ts`

Expected: only the three named task files are added to the index. Do not stage this plan, any image in `output/playwright/`, or any pre-existing worktree change. Do not commit because the worktree index contains preserved staged work unrelated to this task.

## Self-Review

- Spec coverage: Task 1 prevents the return of the four oversized structures; Task 2 creates the exact compact composition, preserves all three approved assurance messages and meaningful anchors, and reuses an existing image; Task 3 sets the desktop and 390px layouts; Task 4 validates home, generated local detail, and checkout while enforcing the required full validation sequence and staging boundary.
- Placeholder scan: clean. Each source/test change has exact paths, code, a command, and an expected result; no deferred work or undefined helper references remain.
- Type and interface consistency: Task 1's `editorial-rail` and `editorial-rail-assurances` class contracts match Task 2 markup and Task 3 CSS exactly. Task 2 only uses already-imported React components and retained icons; no new TypeScript interfaces or runtime APIs are introduced.
