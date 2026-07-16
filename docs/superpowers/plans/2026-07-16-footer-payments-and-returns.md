# Footer Payments and Seven-Day Returns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a seven-day returns promise and a responsive footer payment-method rail without enabling payment services.

**Architecture:** `HomePage` gains a local, presentational payment-mark list rendered from Simple Icons. `policies.ts` remains the policy source of truth and provides the formal seven-day return terms. CSS extends the existing footer instead of introducing another route or checkout integration.

**Tech Stack:** Next.js, React, TypeScript, Simple Icons, Node test runner, existing CSS.

## Global Constraints

- Customer-facing copy remains English and avoids `preview`, `test`, and `demo` wording.
- The seven-day policy begins after delivery and covers unused items returned in original condition after the customer contacts the store.
- Do not invent a return address, refund-processing time, shipping fee, tax/duty treatment, payment processor, payment method availability, or support channel.
- Payment marks are presentational only; do not add a checkout API, payment provider, external order, payment form, shipping promise, tax calculation, supplier variant, or Shopify identifier.
- Keep the generated catalog, crawler/import, and Shopify pipelines unchanged.
- Save new screenshots only under `output/playwright/` and do not stage them.

---

## File structure

- Modify `src/components/home-page.tsx`: add the assurance strip and the five non-interactive payment marks.
- Modify `src/app/globals.css`: add responsive assurance-strip and footer-rail layout rules.
- Modify `src/data/policies.ts`: replace inactive return-placeholder copy with the seven-day policy.
- Modify `tests/unit/home-page-preview.test.ts`: verify footer mark content and integration boundary.
- Create `tests/unit/returns-policy.test.ts`: verify the seven-day rule and absence of unsupported operational claims.
- Modify `design-qa.md`: record visual comparison results only after browser review.

### Task 1: Presentational footer assurance and payment rail

**Files:**
- Modify: `src/components/home-page.tsx`
- Modify: `src/app/globals.css`
- Modify: `tests/unit/home-page-preview.test.ts`

**Interfaces:**
- Consumes: `SimpleIcon` objects from `simple-icons` and existing footer style tokens.
- Produces: a non-interactive `paymentMethods` list with five `aria-label`led marks, plus a `7-day returns` assurance strip.

- [ ] **Step 1: Write the failing test**

```ts
test("the footer shows a seven-day returns assurance and five presentational payment marks", async () => {
  const { source } = await localPreviewCardSource();

  assert.match(source, /7-day returns/);
  assert.match(source, /Payment methods/);
  assert.match(source, /Payment options will be enabled when checkout goes live\./);
  for (const label of ["Visa", "Mastercard", "American Express", "PayPal", "Apple Pay"]) {
    assert.match(source, new RegExp(`label: "${label}"`));
    assert.match(source, new RegExp(`aria-label=\\{label\\}`));
  }
  assert.doesNotMatch(source, /stripe|checkout session|payment intent|payment-provider/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/unit/home-page-preview.test.ts`

Expected: FAIL because the home page contains neither the assurance strip nor payment marks.

- [ ] **Step 3: Write minimal implementation**

```tsx
import { siAmericanexpress, siApplepay, siMastercard, siPaypal, siVisa, type SimpleIcon } from "simple-icons";

const paymentMethods: Array<{ label: string; icon: SimpleIcon }> = [
  { label: "Visa", icon: siVisa },
  { label: "Mastercard", icon: siMastercard },
  { label: "American Express", icon: siAmericanexpress },
  { label: "PayPal", icon: siPaypal },
  { label: "Apple Pay", icon: siApplepay },
];

<section className="footer-assurance" aria-label="Returns policy">
  <span aria-hidden="true">•</span> 7-day returns
</section>
<footer className="site-footer" id="policies">{/* existing footer columns */}</footer>
<section className="payment-panel" aria-labelledby="payment-methods-heading">
  <div>
    <h2 id="payment-methods-heading">Payment methods</h2>
    <p>Payment options will be enabled when checkout goes live.</p>
  </div>
  <ul className="payment-icons" aria-label="Payment method marks">
    {paymentMethods.map(({ label, icon }) => (
      <li className="payment-icon" key={label} aria-label={label}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon.path} /></svg>
      </li>
    ))}
  </ul>
</section>
```

```css
.footer-assurance,
.payment-panel {
  width: min(1240px, calc(100% - 36px));
  margin-inline: auto;
}
.footer-assurance { padding: 18px 0; border-top: 1px solid var(--line); color: var(--paper); font-size: 12px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; }
.payment-panel { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(220px, 0.7fr) minmax(0, 1.3fr); gap: 28px; align-items: center; padding-top: 30px; border-top: 1px solid var(--line); }
.payment-panel > div { display: grid; gap: 8px; }
.payment-panel p { margin: 0; color: rgba(239, 229, 210, 0.66); font-size: 14px; }
.payment-icons { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; max-width: none; margin: 0; padding: 0; list-style: none; }
.payment-icon { width: auto; min-height: 54px; }
@media (max-width: 760px) { .payment-panel { grid-template-columns: 1fr; } .payment-icons { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
```

- [ ] **Step 4: Run focused test to verify it passes**

Run: `node --experimental-strip-types --test tests/unit/home-page-preview.test.ts`

Expected: PASS with the existing home-page tests plus the new footer contract test.

- [ ] **Step 5: Commit**

```bash
git add -- src/components/home-page.tsx src/app/globals.css tests/unit/home-page-preview.test.ts
git commit -m "feat: add footer payment marks"
```

### Task 2: Formal seven-day returns policy

**Files:**
- Modify: `src/data/policies.ts`
- Create: `tests/unit/returns-policy.test.ts`

**Interfaces:**
- Consumes: the exported `policies` array.
- Produces: a Returns and Refunds policy whose content defines the approved rule and omits unsupported operations.

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { policies } from "../../src/data/policies.ts";

test("returns policy defines a seven-day, condition-based return rule without invented operations", () => {
  const returnsPolicy = policies.find((policy) => policy.slug === "returns");
  assert.ok(returnsPolicy);
  const copy = [returnsPolicy.summary, ...returnsPolicy.sections.map((section) => section.body)].join(" ");

  assert.match(copy, /7 days/i);
  assert.match(copy, /unused/i);
  assert.match(copy, /original condition/i);
  assert.match(copy, /contact the store/i);
  assert.doesNotMatch(copy, /return address|refund within|return shipping is free|taxes|duties/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --experimental-strip-types --test tests/unit/returns-policy.test.ts`

Expected: FAIL because the current policy explicitly says no return window is active.

- [ ] **Step 3: Write minimal implementation**

```ts
{
  slug: "returns", title: "Returns and Refunds", status: "7-day returns", lastReviewed,
  summary: "Unused items may be returned within 7 days of delivery in their original condition.",
  sections: [
    { heading: "Seven-day returns", body: "You may request a return within 7 days of delivery for an unused item in its original condition." },
    { heading: "Before sending an item", body: "Contact the store with your order details before returning an item. A return address and return instructions will be provided after the request is reviewed." },
    { heading: "Items that cannot be returned", body: "Used, altered, or damaged items are not eligible for return unless they arrived damaged or incorrect." },
  ],
}
```

- [ ] **Step 4: Run focused test to verify it passes**

Run: `node --experimental-strip-types --test tests/unit/returns-policy.test.ts`

Expected: PASS with one passing policy test.

- [ ] **Step 5: Commit**

```bash
git add -- src/data/policies.ts tests/unit/returns-policy.test.ts
git commit -m "feat: define seven-day returns policy"
```

### Task 3: Verify the complete storefront

**Files:**
- Modify: `design-qa.md` only when a visual QA entry is required.
- Create: `output/playwright/footer-payments-home.png` only as an untracked screenshot.

**Interfaces:**
- Consumes: completed footer and policy changes.
- Produces: visual proof that the desktop and mobile footer retain readable payment marks and a truthful return statement.

- [ ] **Step 1: Run required code checks**

Run: `npm run test:unit`

Expected: PASS.

Run: `npm run lint`

Expected: PASS.

Run: `npx tsc --noEmit`

Expected: PASS.

- [ ] **Step 2: Render the required routes**

Run: `npm run dev`

Use Playwright to render `/`, `/products/local/ferris-wheel-press/6657698791518/`, and `/checkout`. Capture the home footer at desktop and 390px mobile widths. Save screenshots only beneath `output/playwright/`.

- [ ] **Step 3: Perform visual QA and update the record**

Compare the payment rail against the supplied payment-method screenshot at the same desktop state. Verify five readable marks, a clean footer divider, no clipping, and mobile wrap. Append the result to `design-qa.md`; do not claim a payment integration exists.

- [ ] **Step 4: Commit task-owned QA documentation only**

```bash
git add -- design-qa.md
git commit -m "docs: record footer payments QA"
```
