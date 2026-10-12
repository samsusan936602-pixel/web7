## Task 5: Make semantic review reproducible

**Files:**

- Create: `scripts/catalog/concepts/render-semantic-review.mjs`
- Create: `scripts/catalog/concepts/render-semantic-review.test.mjs`
- Create: `data/catalog/concepts/review-template.json`
- Modify: `docs/qa/2026-07-13-product-image-semantic-audit.md`

Generate contact sheets that show product title, handle, source product title, source product URL, observed image subject, image ID, and decision. The script must never auto-approve. Reviewers compare the product page and image together, then write the decision file.

```powershell
node --test scripts/catalog/concepts/render-semantic-review.test.mjs
node scripts/catalog/concepts/render-semantic-review.mjs
```

After independent review, stage only:

```powershell
git add scripts/catalog/concepts/render-semantic-review.mjs scripts/catalog/concepts/render-semantic-review.test.mjs data/catalog/concepts/review-template.json docs/qa/2026-07-13-product-image-semantic-audit.md
git commit -m "feat: add reproducible semantic image review"
```

## Binding constraints

- Protect user edits/untracked files; no bulk staging.
- Do not recreate/redesign the website.
- Do not repeat or change the completed 160-image audit in this task.
- The renderer may consume current data to prove deterministic output, but must not rewrite semantic-review.json or audit-results.json and must never auto-approve.
- Review template decisions default to an explicitly unreviewed/pending state, never approved.
- Show only recorded evidence; do not invent source product titles, observed subjects, rights, product identities, or reviewer identities.
- If a source product title is unavailable, render an explicit unknown/missing label rather than inferring one.
- No Shopify/network/live crawl/publication/deployment.
- Generated review artifacts must remain local/non-commerce and must not enter storefront generation.
- All visible generated review text is English.
