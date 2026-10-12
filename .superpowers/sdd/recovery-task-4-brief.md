## Task 4: Require source-backed claims in the crawler review pipeline

**Files:**

- Modify: `scripts/catalog/crawler/extract-generic.mjs`
- Modify: `scripts/catalog/crawler/review.mjs`
- Modify: `scripts/catalog/crawler/media.mjs`
- Modify: `scripts/catalog/crawler/import-local.mjs`
- Modify corresponding `*.test.mjs` files
- Modify: `data/catalog/crawler-sources.json`

**Step 1 — add failing fixtures/tests**

Cover these failures: image-only candidate, product-page/image mismatch, unsupported option, unrecorded reuse right, and archive source masquerading as a retail source.

**Step 2 — extend candidate evidence**

Every candidate must retain canonical product ID and URL, title evidence, exact image URLs, option/variant evidence, specification evidence, rights basis, retrieval date, and source adapter. A product must never be created from an image result alone.

**Step 3 — keep crawl conduct conservative**

Respect robots directives, source rate limits, serial checkpoints, and source-specific terms. Add a source only after its use is reviewed. Do not broaden the registry merely to reach a count.

**Step 4 — verify and commit**

```powershell
npm run test:catalog-crawler
```

After independent review, stage only:

```powershell
git add scripts/catalog/crawler data/catalog/crawler-sources.json
git commit -m "feat: require source backed crawler evidence"
```

## Binding constraints

- Protect user edits and untracked files; no bulk staging.
- Do not recreate/redesign the site.
- No live crawl is required for Task 4; deterministic fixtures/tests only unless the plan explicitly requires otherwise.
- No Shopify import, publication, deployment, API calls, or guessed GIDs.
- Never infer absent SKU, price, currency, inventory, specifications, variants, rights, product identity, reviews, logistics, or authorization.
- Candidate/media data remains isolated until explicit revision-specific approval.
- A product page and exact image evidence are mandatory; image results alone are never products.
- Archive sources are inspiration/evidence domains, not retail product sources.
- Source registry remains conservative; do not add sources to reach category counts.
- UI remains English and zero inventory remains valid.
