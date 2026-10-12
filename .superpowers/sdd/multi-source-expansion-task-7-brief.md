### Task 7: Run live expanded crawl and record QA

**Files:**
- Modify: `docs/catalog/product-crawler.md`
- Create: `docs/qa/2026-07-14-multi-source-crawl-expansion.md`
- Runtime only, never stage: `data/catalog/crawler-checkpoints/**`, `data/catalog/candidates/**`, `data/catalog/review-manifest.*`, `data/catalog/duplicate-groups.json`

**Success:** Ferris collection completes; Atlas and Truphae each produce at least one candidate; verified current records total at least 200; normalized catalog and generated storefront hashes do not change.

- [ ] **Step 1: Capture baseline**

```powershell
git status --short --branch
Get-FileHash data/catalog/normalized/products.json,src/data/catalog.generated.ts -Algorithm SHA256
npm run test:catalog-crawler
```

Expected: tests PASS; unrelated dirty files stay untouched.

- [ ] **Step 2: Crawl complete Ferris collection**

```powershell
npm run catalog:crawl -- --source ferris-wheel-press
```

Retry only checkpoint failures. If a structural failure repeats, use systematic debugging and TDD; never reset candidate data or broaden policy ad hoc.

- [ ] **Step 3: Crawl both bounded retail sources**

```powershell
npm run catalog:crawl -- --source atlas-stationers
npm run catalog:crawl -- --source truphae
npm run catalog:manifest
```

Retry transient failures reasonably. Do not import, generate, publish, or deploy.

- [ ] **Step 4: Audit runtime evidence**

Record per-source discovered/completed/failures/candidates, image references, unique hashes, longest-edge pass/fail, candidate statuses, and duplicate-group count. Confirm every newly collected unverified image remains visual/semantic pending and is not described as watermark-free.

- [ ] **Step 5: Verify production isolation**

```powershell
npm run test:catalog-crawler
npm run test:unit
npm run build
Get-FileHash data/catalog/normalized/products.json,src/data/catalog.generated.ts -Algorithm SHA256
git status --short --branch
```

Expected: tests/build PASS; at least 200 candidates; hashes equal Step 1; runtime files unstaged; no Shopify or deployment action.

- [ ] **Step 6: Document QA and operating procedure**

QA must contain exact commands, exit codes, test totals, per-source counts, remaining failures, technical image eligibility versus pending human review, duplicate count, production hashes, and explicit no-import/no-publication confirmation. Operating docs list all three source IDs and explain complete-catalog versus target-bounded behavior.

- [ ] **Step 7: Final independent review and docs commit**

Review the whole branch and live evidence. Fix all Critical/Important findings with TDD and re-review. Never stage candidates, checkpoints, manifests, media, backups, `.superpowers/sdd`, `test-results`, or `tsconfig.tsbuildinfo`.

```powershell
git add -- docs/catalog/product-crawler.md docs/qa/2026-07-14-multi-source-crawl-expansion.md
git commit -m "docs: verify expanded multi-source crawl"
```

## Final Verification

Run from `D:\codex-project\web7\.worktrees\slow-paper-crawler`:

```powershell
npm run test:catalog-crawler
npm run test:unit
npm run lint
npx tsc --noEmit
npm run build
npm run catalog:manifest
git diff --check
git status --short --branch
```

Expected: every command succeeds; review manifest has at least 200 records; no unapproved candidate enters storefront generation; existing user changes remain unstaged; final review has zero open Critical/Important findings.
