Plan: docs/superpowers/plans/2026-07-14-authorization-neutral-product-images.md
Base commit: ff7d5a2

### Task 1: Make licensed and collaboration signals non-blocking

**Files:**
- Modify: `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`
- Modify: `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`

- [ ] **Step 1: Replace blocking expectations with informational-signal expectations**

Change the licensed fixture and named-signal tests to require a mapped category and `reviewable` extraction while retaining the observations:

```js
test('keeps licensed IP crawlable and records non-blocking observations', async () => {
  const result = parseFerrisWheelPressProduct({
    html: await fixture('fwp-licensed-product.html'),
    pageUrl: 'https://ferriswheelpress.com/products/warner-bros-harry-potter-set',
    retrievedAt: '2026-07-13T00:00:00.000Z'
  });
  assert.equal(result.status, 'reviewable');
  assert.equal(result.category, 'Gift Sets');
  assert.equal(result.decision.reason, null);
  assert.equal(result.decision.observations.some(({ field }) => field === 'title'), true);
  assert.equal(result.decision.observations.some(({ signal }) => signal === 'collaboration'), true);
});
```

Keep the conflicting-evidence test fail-closed by expecting `needs-input` even when its title also contains an IP signal.

- [ ] **Step 2: Run the focused adapter test and confirm RED**

Run: `node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`

Expected: FAIL because licensed/collaboration evidence still produces `blocked` and `exclusions`.

- [ ] **Step 3: Replace exclusion classification with non-blocking observations**

Rename `exclusionsFor` to `observationsFor`, keep the existing evidence scan, and replace `classifyFerrisProduct` with:

```js
export function classifyFerrisProduct(evidence = {}) {
  const sourceType = typeof evidence.productType === 'string' ? evidence.productType : null;
  const observations = observationsFor(evidence);
  const category = TYPE_MAP.get(sourceType) ?? null;
  if (!category) {
    return { status: 'needs-input', category: null, sourceType, reason: 'unmapped-source-type', observations };
  }
  return { status: 'reviewable', category, sourceType, reason: null, observations };
}
```

Always apply unresolved generic-evidence fail-closed handling, rather than bypassing it for formerly blocked items.

- [ ] **Step 4: Run focused tests and confirm GREEN**

Run: `node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`

Expected: all adapter tests PASS; mapped licensed products are reviewable, unmapped or contradictory products remain `needs-input`.

- [ ] **Step 5: Independently review and commit Task 1**

Review only the two Task 1 files for accidental category widening or loss of generic-evidence failure handling.

```powershell
git diff --check -- scripts/catalog/crawler/adapters/ferris-wheel-press.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
git add -- scripts/catalog/crawler/adapters/ferris-wheel-press.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
git commit -m "feat: keep licensed products crawlable"
```
