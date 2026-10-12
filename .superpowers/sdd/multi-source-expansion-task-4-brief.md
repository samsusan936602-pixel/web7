### Task 4: Onboard Atlas with target-bounded discovery

**Files:**
- Modify: `data/catalog/crawler-sources.json`
- Modify: `scripts/catalog/crawler/source-registry.mjs`
- Modify: `scripts/catalog/crawler/source-registry.test.mjs`
- Modify: `scripts/catalog/crawler/cli.mjs`
- Modify: `scripts/catalog/crawler/cli.test.mjs`

**Interfaces:**
- Adds `completionPolicy: 'complete-catalog' | 'target-bounded'`.
- Target-bounded sources use `productLimit = Math.max(0, 200 - existingCandidateCount)` and always fetch their first collection page.

- [ ] **Step 1: Write RED registry and budget tests**

Assert the exact Atlas record below. In CLI tests, with 205 verified existing candidates assert one Atlas collection page is fetched, every product on it is returned, a validated `nextPage` is stored, and no second page is contacted. With 150 candidates, assert traversal stops after the first completed page that makes aggregate discovered candidates at least 200. Discovered URLs alone must not count as verified candidates.

- [ ] **Step 2: Verify RED**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs`

Expected: FAIL because Atlas/policies are absent.

- [ ] **Step 3: Add exact Atlas record**

```json
{
  "id": "atlas-stationers",
  "host": "www.atlasstationers.com",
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
  "pagination": { "mode": "page", "queryKeys": ["page"], "maxPages": 276, "requireCursorAfterPageOne": false },
  "media": [
    { "host": "cdn.shopify.com", "pathPrefix": "/s/files/" },
    { "host": "www.atlasstationers.com", "pathPrefix": "/cdn/shop/files/" },
    { "host": "www.atlasstationers.com", "pathPrefix": "/cdn/shop/products/" }
  ]
}
```

Add these exact Ferris fields:

```json
"discoveryVersion": 2,
"completionPolicy": "complete-catalog",
"pagination": { "mode": "shopify-cursor", "queryKeys": ["page", "phcursor"], "maxPages": 14, "requireCursorAfterPageOne": true }
```

Validate plain closed discovery records, unique query keys, `maxPages` from 1 through 1000, `delay >= 750`, and source types `official`, `retail`, `aggregator`, plus legacy `archive`.

- [ ] **Step 4: Implement verified candidate counting and adapter dispatch**

Count only candidates returned by `readCurrentCandidate`; skip only the existing exact `no verified candidate revisions for <source>/<id>` case after `readCurrentCandidate` has verified that the revisions directory is empty or contains only its real `media` directory. Set the Task 4 CLI source set exactly to `new Set(['ferris-wheel-press', 'atlas-stationers'])`; map `shopify-retailer` to the Task 3 parser. For target-bounded sources pass remaining target to discovery; always process one page and retain `nextPage` when stopping.

- [ ] **Step 5: Verify GREEN and full suite**

Run: `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/discover.test.mjs`

Run: `npm run test:catalog-crawler`

Expected: all PASS.

- [ ] **Step 6: Independently review and commit**

Review target accounting, exact host/media paths, checkpoint resume, request budgets, robots, namespace isolation, and zero Shopify/storefront writes. Fix every Critical/Important finding and re-review.

```powershell
git add -- data/catalog/crawler-sources.json scripts/catalog/crawler/source-registry.mjs scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
git commit -m "feat: onboard Atlas catalog discovery"
```

