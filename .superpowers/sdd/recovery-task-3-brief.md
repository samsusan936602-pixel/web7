## Task 3: Separate archive inspiration from commerce data

**Files:**

- Create: `data/catalog/inspiration/products.json`
- Create: `data/catalog/inspiration/image-manifest.json`
- Create: `data/catalog/inspiration/README.md`
- Modify: `scripts/catalog/concepts/generate.mjs`
- Modify: `scripts/catalog/concepts/generate.test.mjs`
- Modify: `docs/qa/2026-07-13-product-image-semantic-audit.md`

**Step 1 — write a failing separation test**

Prove that records with `sourceKind: "archive-inspiration"` cannot enter `buildConceptProducts`, even if their technical review passes.

**Step 2 — migrate without data loss**

Copy the 160 archive pairings and manifests into `data/catalog/inspiration/`, mark them non-commerce, and document their allowed use. Keep the original files until checksums and record counts match, then remove only in a dedicated, reviewed migration commit.

For this Task 3 commit, do not remove the original files. The new inspiration copies must preserve the existing evidence and clearly declare non-commerce status.

**Step 3 — verify and commit**

```powershell
node --test scripts/catalog/concepts/generate.test.mjs
node -e "const p=require('./data/catalog/inspiration/products.json'); if(p.length!==160) process.exit(1)"
```

After independent review, stage only:

```powershell
git add data/catalog/inspiration scripts/catalog/concepts/generate.mjs scripts/catalog/concepts/generate.test.mjs docs/qa/2026-07-13-product-image-semantic-audit.md
git commit -m "refactor: separate inspiration from storefront products"
```

## Binding constraints

- Protect existing user edits/untracked files; never bulk stage.
- Do not recreate or visually redesign the website.
- No Shopify import, publication, deployment, API use, or guessed GIDs.
- Do not invent product identity, inventory, claims, reviews, logistics, authorization, materials, specifications, or variants.
- UI remains English.
- Do not restore 20/category; zero remains truthful.
- Do not repeat the completed 160-image audit.
- Inspiration records are non-commerce evidence only and must never become sellable, even if technical image checks passed.
- Original `data/catalog/concepts/products.json` and `image-manifest.json` must remain present and unchanged in this Task 3 commit.
