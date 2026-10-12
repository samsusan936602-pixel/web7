### Task 1: Traverse bounded Ferris cursor pagination

**Files:**
- Modify: `scripts/catalog/crawler/discover.mjs`
- Modify: `scripts/catalog/crawler/discover.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/ferris-cursor-page-1.html`
- Create: `scripts/catalog/crawler/fixtures/ferris-cursor-page-2.html`

**Interfaces:**
- Consumes `source.pagination = { mode, queryKeys, maxPages, requireCursorAfterPageOne }`.
- `discoverProductUrls(...)` keeps its return shape and adds `checkpoint.nextPage` only when target-bounded traversal stops early.

- [ ] **Step 1: Add sanitized current-shape fixtures**

```html
<!-- page 1 -->
<a href="/products/alpha">Alpha</a>
<a href="/collections/all?page=2&amp;phcursor=eyJhbGciOiJIUzI1NiJ9.page2.signature">2</a>
<a href="/collections/all?page=14&amp;phcursor=eyJhbGciOiJIUzI1NiJ9.page14.signature">14</a>
```

```html
<!-- page 2 -->
<a href="/products/bravo">Bravo</a>
<a href="/collections/all?page=3&amp;phcursor=eyJhbGciOiJIUzI1NiJ9.page3.signature">3</a>
```

- [ ] **Step 2: Write RED tests**

```js
test('follows only the next numbered Shopify cursor supplied by the page', async () => {
  const cursorSource = { ...source, pagination: { mode: 'shopify-cursor',
    queryKeys: ['page', 'phcursor'], maxPages: 14, requireCursorAfterPageOne: true } };
  const pages = new Map([
    ['https://example.com/collections/all', await fixture('ferris-cursor-page-1.html')],
    ['https://example.com/collections/all?page=2&phcursor=eyJhbGciOiJIUzI1NiJ9.page2.signature', await fixture('ferris-cursor-page-2.html')],
    ['https://example.com/collections/all?page=3&phcursor=eyJhbGciOiJIUzI1NiJ9.page3.signature', '<a href="/products/charlie">C</a>']
  ]);
  const result = await discover({ source: cursorSource, fetchPage: async (url) => pages.get(url) });
  assert.deepEqual(result.productUrls, ['https://example.com/products/alpha',
    'https://example.com/products/bravo', 'https://example.com/products/charlie']);
});
```

Add one table test rejecting an extra `sort_by`, duplicate `page`, a 2049-character cursor, page zero, page above `maxPages`, and a direct jump from page 1 to page 3. Assert no rejected target is fetched. Add a robots test for an allowed initial page and denied cursor target.

- [ ] **Step 3: Verify RED**

Run: `node --test scripts/catalog/crawler/discover.test.mjs`

Expected: FAIL because the non-`rel=next` cursor is not followed.

- [ ] **Step 4: Implement minimal strict pagination**

```js
function pageNumber(url) {
  if (!url.searchParams.has('page')) return 1;
  const values = url.searchParams.getAll('page');
  if (values.length !== 1 || !/^[1-9]\d{0,3}$/.test(values[0])) return null;
  return Number(values[0]);
}

function allowedCollectionPage(href, base, source, expectedPage) {
  try {
    const decodedHref = href.replace(/&(?:amp|#0*38|#x0*26);/gi, '&');
    const allowed = resolveAllowedUrl(new URL(decodedHref, base).href, source);
    if (allowed.pathname !== source.collection || allowed.username || allowed.password || allowed.hash) return null;
    const policy = source.pagination;
    if (!policy) return allowed.href;
    const keys = [...allowed.searchParams.keys()];
    if (new Set(keys).size !== keys.length || keys.some((key) => !policy.queryKeys.includes(key))) return null;
    const page = pageNumber(allowed);
    if (page !== expectedPage || page > policy.maxPages) return null;
    const cursors = allowed.searchParams.getAll('phcursor');
    if (policy.requireCursorAfterPageOne && page > 1 && cursors.length !== 1) return null;
    if (cursors.length && !/^[A-Za-z0-9._~-]{1,2048}$/.test(cursors[0])) return null;
    return allowed.href;
  } catch { return null; }
}
```

Keep legacy `rel=next`. In cursor/page mode choose only an anchor validating for `currentPage + 1`. Stop at `maxPages`, a visited URL, missing next page, or after the current page reaches optional `productLimit`; in the last case store the validated next URL in `checkpoint.nextPage`.

- [ ] **Step 5: Verify GREEN**

Run: `node --test scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/source-registry.test.mjs`

Expected: PASS, zero failures.

- [ ] **Step 6: Independently review and commit**

Review HTML entity decoding, exact host/path/query, robots, cursor loops, `maxPages`, and amplification. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/discover.mjs scripts/catalog/crawler/discover.test.mjs scripts/catalog/crawler/fixtures/ferris-cursor-page-1.html scripts/catalog/crawler/fixtures/ferris-cursor-page-2.html
git commit -m "fix: traverse bounded Shopify cursor pages"
```

