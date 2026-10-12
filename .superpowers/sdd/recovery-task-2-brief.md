## Task 2: Replace the weak visual flag with an exact-product evidence contract

**Files:**

- Modify: `src/data/concept-catalog.schema.ts`
- Create: `scripts/catalog/concepts/validate-semantic-review.mjs`
- Create: `scripts/catalog/concepts/validate-semantic-review.test.mjs`
- Modify: `scripts/catalog/concepts/validate-concepts.mjs`
- Modify: `scripts/catalog/concepts/validate-concepts.test.mjs`
- Modify: `data/catalog/concepts/semantic-review.json`

**Step 1 — define the contract in a failing type/unit test**

```ts
export type ProductImageMatchReview = {
  productHandle: string;
  imageId: string;
  decision: "approved" | "rejected";
  reviewer: string;
  reviewedAt: string;
  exactProductMatch: boolean;
  exactVariantMatch: boolean;
  sourceProductUrl: string;
  sourceImageUrl: string;
  observedSubject: string;
  rejectionReasons: string[];
};
```

Required approval invariants:

- `decision === "approved"`
- `exactProductMatch === true`
- `exactVariantMatch === true` when variants differ visually
- source product URL equals the product record source
- source image URL equals the image manifest source
- reviewer and timestamp are present
- no rejection reasons on an approval

**Step 2 — prove RED**

```powershell
node --test scripts/catalog/concepts/validate-semantic-review.test.mjs scripts/catalog/concepts/validate-concepts.test.mjs
```

**Step 3 — implement fail-closed validation**

Reject an approval when any invariant is missing or conflicting. Retain `visualReview` only as a technical image-quality result and rename it in the next data migration to `technicalReview` to prevent semantic ambiguity.

**Step 4 — prove GREEN and commit**

```powershell
node --test scripts/catalog/concepts/validate-semantic-review.test.mjs scripts/catalog/concepts/validate-concepts.test.mjs
node scripts/catalog/concepts/validate-semantic-review.mjs
```

After independent review, stage only:

```powershell
git add src/data/concept-catalog.schema.ts scripts/catalog/concepts/validate-semantic-review.mjs scripts/catalog/concepts/validate-semantic-review.test.mjs scripts/catalog/concepts/validate-concepts.mjs scripts/catalog/concepts/validate-concepts.test.mjs data/catalog/concepts/semantic-review.json
git commit -m "feat: enforce exact product image evidence"
```

## Binding constraints

- Protect existing user edits and untracked files. Never use bulk staging.
- Do not recreate the website or overwrite its visual system.
- No Shopify import, publish, deploy, API use, or guessed GIDs.
- Do not invent product identity, inventory, supplier claims, reviews, shipping promises, authorization, materials, specifications, or variants.
- Keep storefront UI English.
- Zero is a valid category count; do not weaken the gate to reach 20/category.
- Do not delete or migrate archive datasets; that is Task 3.
- Do not repeat the completed 160-image semantic audit.
- Task 2 must keep all 160 current decisions rejected; adding contract fields records the existing audit outcome and must not approve anything.
