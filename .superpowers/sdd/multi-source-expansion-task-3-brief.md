### Task 3: Add a source-neutral Shopify retail adapter

**Files:**
- Create: `scripts/catalog/crawler/adapters/shopify-retailer.mjs`
- Create: `scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`
- Create: `scripts/catalog/crawler/fixtures/atlas-product.html`
- Create: `scripts/catalog/crawler/fixtures/truphae-product.html`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- `parseShopifyRetailProduct({ html, pageUrl, retrievedAt })` returns the shape consumed by `buildCandidateArtifact`.
- CLI maps adapter names to parser functions; candidates use `parsed.supplier.name` as vendor.

- [ ] **Step 1: Add sanitized fixtures and RED tests**

Fixtures use explicit `TEST-` SKUs and invented positive IDs. Each has canonical product URL, vendor, type, one variant, and two same-product `/cdn/shop/files/` images. Atlas fixture vendor/type: `Imperfect Concepts`/`Notebook`; Truphae: `LAMY`/`Fountain Pen`.

```js
test('parses stable retail identity without approving images', async () => {
  const result = parseShopifyRetailProduct({ html: await fixture('atlas-product.html'),
    pageUrl: 'https://www.atlasstationers.com/products/test-notebook', retrievedAt: '2026-07-14T04:00:00.000Z' });
  assert.equal(result.supplier.name, 'Imperfect Concepts');
  assert.equal(result.category, 'Paper');
  assert.equal(result.mediaEligible, true);
  assert.equal(result.product.images.length, 2);
});
```

Add tests for conflicting roots, noncanonical identity, missing vendor, unknown product type, malformed variants, and unrelated Product-node images.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

Expected: FAIL because the adapter is absent.

- [ ] **Step 3: Implement the adapter**

Use `extractGenericProduct`, positive canonical supplier IDs, the existing unresolved-evidence rules, and per-image identity binding. Use this map only:

```js
const TYPE_MAP = new Map([
  ['Fountain Pen', 'Fountain Pens'], ['Rollerball Pen', 'Ballpoint & Rollerball Pens'],
  ['Ballpoint Pen', 'Ballpoint & Rollerball Pens'], ['Fountain Pen Ink', 'Inks'], ['Ink', 'Inks'],
  ['Notebook', 'Paper'], ['Paper Goods', 'Paper'], ['Inkwell', 'Desk Accessories'],
  ['Leather Pen Case', 'Leather Accessories'], ['Leather Product', 'Leather Accessories'],
  ['Fountain Pen Converter', 'Refills & Converters'], ['Refill', 'Refills & Converters'],
  ['Pen and Ink Gift Set', 'Gift Sets'], ['Gift Set', 'Gift Sets'], ['Pen & Ink Set', 'Gift Sets']
]);
```

Unknown types remain `needs-input`; missing/conflicting identity or zero bound images disables media. Preserve variants and generic evidence; leave specifications empty.

- [ ] **Step 4: Make candidate vendor source-neutral**

Replace the hard-coded vendor with `parsed.supplier.name`. Reject missing/non-string supplier name before writing. Do not use the retail-site name as product brand.

- [ ] **Step 5: Verify GREEN**

Run: `node --test scripts/catalog/crawler/adapters/shopify-retailer.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected: PASS.

- [ ] **Step 6: Independently review and commit**

Review identity conflicts, per-image binding, vendor truthfulness, unknown categories, source-local IDs, and no invented specs. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/adapters/shopify-retailer.mjs scripts/catalog/crawler/adapters/shopify-retailer.test.mjs scripts/catalog/crawler/fixtures/atlas-product.html scripts/catalog/crawler/fixtures/truphae-product.html scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: add source-neutral Shopify retail parsing"
```

