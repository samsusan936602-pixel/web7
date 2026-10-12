Plan: docs/superpowers/plans/2026-07-14-authorization-neutral-product-images.md
Base commit: 8b0e5a47ba1e1c228f8f1a580176a72886b011f7

### Task 5: Document, regress, and audit the policy change

**Files:**
- Modify: `docs/catalog/product-crawler.md`
- Create: `docs/qa/2026-07-14-authorization-neutral-product-images.md`

- [ ] **Step 1: Update the operator documentation**

Replace the licensed-product blocking paragraph with an English-only explanation that licensed/collaboration signals are informational; `unverified` rights do not prevent collection or local storefront use; image approval still requires exact product identity, at least 1600 pixels on the longest edge, no visible watermark, distinct decoded files, provenance, and recorded human review. State that a crawl/manifest is not approval and that Shopify import/publication remains prohibited without separate explicit approval.

- [ ] **Step 2: Run the complete crawler suite**

Run: `npm run test:catalog-crawler`

Expected: all crawler tests PASS with zero failures.

- [ ] **Step 3: Run complete catalog and concept regressions without repeating the 160-image audit**

```powershell
node --test scripts/catalog/*.test.mjs scripts/catalog/concepts/*.test.mjs
node scripts/catalog/concepts/validate-semantic-review.mjs
node scripts/catalog/concepts/validate-concepts.mjs --allow-empty
```

Expected: all tests PASS; semantic validation reports the existing 160 decisions without regenerating or manually re-auditing them; generated concept products remain empty.

- [ ] **Step 4: Run application verification**

```powershell
npm run test:unit
npm run lint
npx tsc --noEmit
npm run build
npx playwright test
```

Expected: unit tests, lint, typecheck, build, and Playwright all complete with zero failures. The storefront remains English-only and preserves truthful empty categories.

- [ ] **Step 5: Record reproducible QA evidence**

Create `docs/qa/2026-07-14-authorization-neutral-product-images.md` containing the exact commands, exit codes, pass counts, policy assertions, unchanged 160-review counts, Git commit range, and confirmation that no live crawl, Shopify call, import, publication, or deployment occurred.

- [ ] **Step 6: Independently review documentation and commit Task 5**

```powershell
git diff --check -- docs/catalog/product-crawler.md docs/qa/2026-07-14-authorization-neutral-product-images.md
git add -- docs/catalog/product-crawler.md docs/qa/2026-07-14-authorization-neutral-product-images.md
git commit -m "docs: audit authorization neutral image workflow"
```
