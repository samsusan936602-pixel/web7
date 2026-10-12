## Task 1: Quarantine all failed concepts from storefront generation

**Files:**

- Create: `data/catalog/concepts/semantic-review.json`
- Modify: `scripts/catalog/concepts/generate.mjs`
- Modify: `scripts/catalog/generate-storefront.mjs`
- Modify: `scripts/catalog/concepts/generate.test.mjs`
- Modify: `scripts/catalog/generate-storefront.test.mjs`
- Modify: `tests/unit/catalog-queries.test.ts`
- Modify: `tests/local-concept-batch.spec.ts`

**Step 1 — write the failing tests**

Add a test proving a rejected concept is excluded and an explicitly approved concept can be included:

```js
test("storefront excludes concepts without semantic approval", () => {
  const concepts = buildConceptProducts([rawProduct()], [image()], [
    { productHandle: "midnight-fountain-pen", decision: "rejected" },
  ]);
  assert.deepEqual(concepts, []);
});
```

Update the browser expectations so Fountain Pens contains only the one audited product and all other categories render the existing empty state.

**Step 2 — prove RED**

Run:

```powershell
node --test scripts/catalog/concepts/generate.test.mjs scripts/catalog/generate-storefront.test.mjs
npx playwright test tests/local-concept-batch.spec.ts
```

Expected: the unit test fails because semantic decisions are ignored; the browser test fails because the 160 concepts are still present.

**Step 3 — implement the narrow containment fix**

Generate `semantic-review.json` from `audit-results.json`, preserving all 160 handles with `decision: "rejected"`, review date, and reason codes. Change `buildConceptProducts` to accept semantic reviews and return only explicitly approved records. Absence of a review is rejection by default. Do not delete the source archive data.

Change the CLI and storefront generator to load the semantic review file. Regenerate `data/catalog/concepts/generated-products.json` and `src/data/catalog.generated.ts`; expected storefront count is 1.

**Step 4 — prove GREEN**

Run the tests from Step 2 plus:

```powershell
npm run catalog:generate-concepts
node scripts/catalog/generate-storefront.mjs
npm run test:unit
```

**Step 5 — independent review and commit**

Review only the Task 1 diff for fail-closed behavior, preserved archive data, truthful category counts, and unrelated-file safety.

Only after review, stage exactly these task files:

```powershell
git add data/catalog/concepts/semantic-review.json data/catalog/concepts/generated-products.json src/data/catalog.generated.ts scripts/catalog/concepts/generate.mjs scripts/catalog/concepts/generate.test.mjs scripts/catalog/generate-storefront.mjs scripts/catalog/generate-storefront.test.mjs tests/unit/catalog-queries.test.ts tests/local-concept-batch.spec.ts
git commit -m "fix: quarantine rejected concept products"
```

## Binding constraints

- Protect existing user edits and untracked files. Never use bulk staging such as `git add .` or `git add -A`.
- Do not recreate the website or overwrite the existing visual system.
- Do not import, publish, or deploy Shopify products without a new explicit user approval.
- Never guess Shopify GIDs.
- Do not invent product identity, inventory, supplier claims, reviews, shipping promises, authorization, materials, specifications, or variants.
- Keep all storefront-facing UI in English.
- Do not restore “20 per category” by lowering the gate. Zero is an acceptable truthful count.
- Do not delete or migrate archive datasets in Task 1; that is Task 3.
- The 160-image semantic audit is complete and must not be repeated unless source data changes.
