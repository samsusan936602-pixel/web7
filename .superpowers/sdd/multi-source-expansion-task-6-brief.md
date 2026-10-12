### Task 6: Emit deterministic duplicate suggestions

**Files:**
- Create: `scripts/catalog/crawler/duplicate-groups.mjs`
- Create: `scripts/catalog/crawler/duplicate-groups.test.mjs`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- `buildDuplicateGroups(records)` returns `{ schemaVersion: 1, groups }`.
- Manifest command writes `data/catalog/duplicate-groups.json` without changing review-manifest schema.

- [ ] **Step 1: Write RED grouping tests**

```js
test('groups only exact normalized vendor and SKU across sources', () => {
  const records = [record('atlas-stationers', 'a', 'LAMY', 'L17EF'),
    record('truphae', 'b', ' lamy ', 'l17ef'), record('atlas-stationers', 'c', 'LAMY', 'OTHER')];
  assert.deepEqual(buildDuplicateGroups(records).groups, [{ key: 'lamy\u0000L17EF', members: [
    { source: 'atlas-stationers', id: 'a', revision: 'a'.repeat(64) },
    { source: 'truphae', id: 'b', revision: 'b'.repeat(64) }
  ] }]);
  assert.equal(records[0].candidate.product.title, 'Original a');
});
```

Add tests excluding empty/generic SKUs, same-source-only matches, vendor mismatches, inherited/accessor data, and grouping exact variant `supplierSku` values. Assert code-unit ordering and no mutation.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/duplicate-groups.test.mjs`

Expected: FAIL because the module is absent.

- [ ] **Step 3: Implement minimal non-merging groups**

Vendor normalization: `normalize('NFKC').trim().toLowerCase()`. SKU normalization: `normalize('NFKC').trim().toUpperCase()`. Accept only `^[A-Z0-9][A-Z0-9._/-]{1,127}$`. Collect product `sku` and variant `supplierSku`; emit groups only when at least two source IDs participate. Output only source/id/revision references.

- [ ] **Step 4: Wire manifest output**

Build groups from the same verified records passed to `buildReviewManifest`, write with `canonicalJson`, and prove `manifest` performs no crawl, approval, import, storefront generation, or Shopify call.

- [ ] **Step 5: Verify GREEN and full suite**

Run: `node --test scripts/catalog/crawler/duplicate-groups.test.mjs scripts/catalog/crawler/cli.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 6: Independently review and commit**

Review false merges, Unicode/SKU validation, source diversity, deterministic order, accessor safety, and non-mutation. Fix every Critical/Important finding and re-review.

```powershell
git add -- scripts/catalog/crawler/duplicate-groups.mjs scripts/catalog/crawler/duplicate-groups.test.mjs scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: report cross-source duplicate suggestions"
```

