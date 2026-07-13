# Product Image Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task by task. Use `superpowers:test-driven-development` for every behavior change and request an independent review after every task.

**Goal:** Remove all semantically false concept products from the storefront, add a machine-enforced exact-product evidence gate, preserve the archive material only as non-commerce inspiration, and rebuild category inventory only from reviewable real-product sources.

**Architecture:** Treat sellable catalog records and inspiration records as separate domains. The storefront generator consumes audited supplier products plus locally approved products only. A local product becomes eligible only when its product page, image, claims, rights, and semantic review are connected by stable IDs and validation succeeds. Empty categories remain truthful instead of being padded to a target count.

**Tech Stack:** Node.js ESM, JSON, TypeScript, Next.js 16, React 19, Node test runner, Playwright, Sharp-based image inspection, ESLint.

## Non-negotiable constraints

- Protect existing user edits and untracked files. Never use bulk staging such as `git add .`.
- Do not recreate the website or overwrite the existing visual system.
- Do not import, publish, or deploy Shopify products without a new explicit user approval.
- Never guess Shopify GIDs.
- Do not invent product identity, inventory, supplier claims, reviews, shipping promises, authorization, materials, specifications, or variants.
- A local SKU and store-set price may be created only as explicitly local fields; they do not make an unsupported product identity valid.
- Keep all storefront-facing UI in English.
- Do not restore “20 per category” by lowering the gate. Zero is an acceptable truthful count.

## Current baseline and defect

- Branch: `codex/slow-paper-crawler`
- Current storefront output: 161 records (1 audited supplier product + 160 invalid local concepts).
- Semantic audit: 160 reviewed, 0 pass, 160 reject.
- Evidence: `docs/qa/2026-07-13-product-image-semantic-audit.md` and the Figma board at https://www.figma.com/design/XpccQ70FcgOCDwT8lA75tY.
- Defect entry points:
  - `scripts/catalog/concepts/generate.mjs` manufactures product records from archive images.
  - `scripts/catalog/generate-storefront.mjs` merges every generated concept into the storefront.
  - `scripts/catalog/concepts/validate-concepts.mjs` requires only `visualReview: "passed"`; it has no exact-product check.
  - `tests/local-concept-batch.spec.ts` encodes the false “20 per category” success condition.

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

```powershell
git add data/catalog/concepts/semantic-review.json data/catalog/concepts/generated-products.json src/data/catalog.generated.ts scripts/catalog/concepts/generate.mjs scripts/catalog/concepts/generate.test.mjs scripts/catalog/generate-storefront.mjs scripts/catalog/generate-storefront.test.mjs tests/unit/catalog-queries.test.ts tests/local-concept-batch.spec.ts
git commit -m "fix: quarantine rejected concept products"
```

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
git add src/data/concept-catalog.schema.ts scripts/catalog/concepts/validate-semantic-review.mjs scripts/catalog/concepts/validate-semantic-review.test.mjs scripts/catalog/concepts/validate-concepts.mjs scripts/catalog/concepts/validate-concepts.test.mjs data/catalog/concepts/semantic-review.json
git commit -m "feat: enforce exact product image evidence"
```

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

**Step 3 — verify and commit**

```powershell
node --test scripts/catalog/concepts/generate.test.mjs
node -e "const p=require('./data/catalog/inspiration/products.json'); if(p.length!==160) process.exit(1)"
git add data/catalog/inspiration scripts/catalog/concepts/generate.mjs scripts/catalog/concepts/generate.test.mjs docs/qa/2026-07-13-product-image-semantic-audit.md
git commit -m "refactor: separate inspiration from storefront products"
```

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
git add scripts/catalog/crawler data/catalog/crawler-sources.json
git commit -m "feat: require source backed crawler evidence"
```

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
git add scripts/catalog/concepts/render-semantic-review.mjs scripts/catalog/concepts/render-semantic-review.test.mjs data/catalog/concepts/review-template.json docs/qa/2026-07-13-product-image-semantic-audit.md
git commit -m "feat: add reproducible semantic image review"
```

## Task 6: Rebuild inventory in reviewed category batches

Repeat this task for each category; do not batch all categories into one commit.

**Files per category:**

- Add reviewed candidates under `data/catalog/candidates/<source>/...`
- Add exact images under `public/products/<handle>/...`
- Update normalized/catalog review files
- Update `semantic-review.json`
- Regenerate `data/catalog/concepts/generated-products.json` and `src/data/catalog.generated.ts`
- Add focused unit and Playwright tests

**Batch gate:** title, description, options, specifications, product-page URL, image URL, and reuse rights must be evidenced. Local SKUs and prices must be clearly store-created. A single-product record has one `Default` variant; options exist only when the source proves meaningful choices.

Run the semantic validator before each batch commit. Do not claim “20 products” until 20 independently approved products actually exist.

## Task 7: Storefront and browser verification

**Files:**

- Modify: `tests/local-concept-batch.spec.ts`
- Modify: `tests/catalog-layout.spec.ts`
- Modify/add focused PDP tests as needed
- Create: `docs/qa/2026-07-13-product-image-recovery.md`

Verify desktop and 390×844 mobile layouts, real category counts, empty states, exact image loading, variant selection, bag persistence, English-only copy, no horizontal overflow, and product-image credits where required. A rejected/inspiration handle must return the intended not-found behavior.

## Task 8: Shopify export remains a separate approval gate

No Shopify import, publication, deployment, payment activation, or GID assignment is part of this plan. After local catalog QA passes, prepare a dry-run export and a reconciliation report only. Ask the user for explicit approval before any Shopify mutation.

## Final verification

Run from `D:\codex-project\web7\.worktrees\slow-paper-crawler`:

```powershell
git status --short
node --test scripts/catalog/concepts/*.test.mjs scripts/catalog/*.test.mjs
npm run test:catalog-crawler
npm run test:unit
node scripts/catalog/concepts/validate-semantic-review.mjs
node scripts/catalog/concepts/validate-concepts.mjs data/catalog/concepts/products.json
node scripts/catalog/validate-images.mjs
node scripts/catalog/validate-images.mjs --concepts
npm run lint
npx tsc --noEmit
npm run build
npx playwright test
npm audit --omit=dev
```

Acceptance requires zero rejected/unreviewed concepts in storefront output, truthful empty states, deterministic generation, a clean task-scoped diff, and no Shopify mutation.
