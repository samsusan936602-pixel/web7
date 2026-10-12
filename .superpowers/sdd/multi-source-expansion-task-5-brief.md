### Task 5: Onboard Truphae independently

**Files:**
- Modify: `data/catalog/crawler-sources.json`
- Modify: `scripts/catalog/crawler/source-registry.test.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:** Reuses `shopify-retailer`, target-bounded discovery, and source-scoped checkpoints unchanged.

- [ ] **Step 1: Write RED policy and isolation tests**

Assert the exact record below. Run offline Atlas and Truphae crawls with distinct temporary roots; the same numeric Shopify product ID must create distinct source-scoped candidates, and a Truphae failure must leave Atlas checkpoint bytes unchanged.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected: FAIL because Truphae is absent.

- [ ] **Step 3: Add exact Truphae record**

```json
{
  "id": "truphae",
  "host": "www.truphaeinc.com",
  "sourceType": "retail",
  "adapter": "shopify-retailer",
  "robots": "/robots.txt",
  "collection": "/collections/all",
  "productPrefix": "/products/",
  "delay": 1000,
  "concurrency": 1,
  "genericFallback": true,
  "discoveryVersion": 1,
  "completionPolicy": "target-bounded",
  "pagination": { "mode": "page", "queryKeys": ["page"], "maxPages": 108, "requireCursorAfterPageOne": false },
  "media": [
    { "host": "cdn.shopify.com", "pathPrefix": "/s/files/" },
    { "host": "www.truphaeinc.com", "pathPrefix": "/cdn/shop/files/" },
    { "host": "www.truphaeinc.com", "pathPrefix": "/cdn/shop/products/" }
  ]
}
```

Expand the exact CLI source set to `new Set(['ferris-wheel-press', 'atlas-stationers', 'truphae'])`.

- [ ] **Step 4: Verify GREEN and full suite**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/shopify-retailer.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 5: Independently review and commit**

Review paths, isolation, request budget, adapter reuse, and exclusion of review/rating/shipping copy from product evidence. Fix every Critical/Important finding and re-review.

```powershell
git add -- data/catalog/crawler-sources.json scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: onboard Truphae catalog discovery"
```

