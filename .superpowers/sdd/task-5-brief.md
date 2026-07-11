## Task 5: Generate Storefront and Shopify Import Outputs

**Files:**
- Create: `scripts/catalog/generate-storefront.mjs`
- Create: `scripts/catalog/generate-shopify-csv.mjs`
- Create: `src/data/catalog.generated.ts`
- Generate: `output/shopify-products.csv`
- Modify: `src/data/catalog.ts`

**Interfaces:**
- Consumes: validated `data/catalog/normalized/products.json`.
- Produces: typed storefront data and a Shopify-compatible product/variant CSV.

- [x] **Step 1: Generate storefront data.**

The generator must use the first approved image as the card image, the lowest available variant price as the displayed starting price, and the first available variant as the default. Shopify GIDs remain absent/null until Shopify creates real records.

- [x] **Step 2: Generate Shopify rows.**

Emit one row per variant plus required additional image rows. Include handle, title, body HTML, vendor, category/type, tags, option names/values, SKU, weight, inventory policy, price, compare-at price, image source, image position, alt text, and publication state. Default publication state must be draft for the first import.

- [x] **Step 3: Switch the static site to generated data.**

`src/data/catalog.ts` should re-export generated products and category constants. Do not keep a second manually edited copy.

- [x] **Step 4: Regenerate deterministically.**

Run the generators twice and verify the second run produces no diff:

```powershell
node scripts/catalog/generate-storefront.mjs
node scripts/catalog/generate-shopify-csv.mjs
git diff --exit-code -- src/data/catalog.generated.ts output/shopify-products.csv
```

Expected: exit `0` after the second generation pass.
