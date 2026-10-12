# Footer Payment Rail Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the five presentational payment marks while reducing the home-page payment area to a compact footer identification rail.

**Architecture:** Preserve the existing payment-panel markup and accessible payment list; use CSS only to replace the five oversized card tiles with compact, divided logo slots. A source-level CSS regression test protects the compact sizing and prevents a payment integration surface from being introduced.

**Tech Stack:** Next.js, React, CSS, Node's built-in test runner, Playwright CLI.

## Global Constraints

- Keep the five existing named payment marks and their accessible labels.
- Payment marks remain presentational only: no payment collection, external checkout, shipping/tax promises, Shopify identifiers, corporate verification, company registration claims, or fabricated copyright owner.
- Keep the 142 generated local product cards and exactly eight fixed storefront tabs unchanged.
- Keep strict catalog/import/Shopify pipelines untouched, and browser-local checkout local only.
- Customer-facing UI remains English without preview, test, or demo wording.
- Preserve all existing tracked and untracked worktree changes. Never reset, clean, checkout, restore, bulk-stage, or commit from the mixed index.
- Save new screenshots only under `output/playwright/`, and do not stage them. Stage only exact task-owned paths; never stage `public`, `.superpowers`, `output`, or `test-results`.

---

## File Structure

- Create `tests/unit/footer-payment-rail.test.ts`: verifies that the payment CSS remains a five-slot compact rail rather than card-like containers.
- Modify `src/app/globals.css`: reduce the payment-panel spacing and convert `.payment-icon` to a 38px transparent slot with subtle dividers.
- Create `docs/superpowers/plans/2026-07-16-footer-payment-rail.md`: this implementation plan; leave it unstaged without explicit approval.

### Task 1: Define the compact payment-rail contract

**Files:**
- Create: `D:\codex-project\web7\.worktrees\slow-paper-crawler\tests\unit\footer-payment-rail.test.ts`
- Test: `D:\codex-project\web7\.worktrees\slow-paper-crawler\tests\unit\footer-payment-rail.test.ts`

**Interfaces:**
- Consumes: the payment CSS in `src/app/globals.css`.
- Produces: a failing test named `payment marks use compact divided slots instead of card tiles` that Task 2 makes pass.

- [ ] **Step 1: Write the failing CSS contract test**

Create the file with this exact content.

```ts
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";

const stylesheetPath = path.join(process.cwd(), "src/app/globals.css");

test("payment marks use compact divided slots instead of card tiles", async () => {
  const stylesheet = await readFile(stylesheetPath, "utf8");
  const paymentStart = stylesheet.indexOf(".payment-panel {");
  const paymentEnd = stylesheet.indexOf(".company-authorization", paymentStart);
  const paymentStyles = stylesheet.slice(paymentStart, paymentEnd);

  assert.notEqual(paymentStart, -1, "payment-panel styles must exist");
  assert.match(paymentStyles, /grid-template-columns: repeat\(5, minmax\(0, 1fr\)\)/);
  assert.match(paymentStyles, /\.payment-icon \{[\s\S]*min-height: 38px;/);
  assert.match(paymentStyles, /\.payment-icon \{[\s\S]*background: transparent;/);
  assert.match(paymentStyles, /\.payment-icon \+ \.payment-icon \{[\s\S]*border-left:/);
  assert.match(paymentStyles, /\.payment-icon svg \{[\s\S]*width: 32px;/);
  assert.doesNotMatch(paymentStyles, /min-height: 54px/);
  assert.doesNotMatch(paymentStyles, /border-radius: 8px/);
});
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `node --experimental-strip-types --test tests/unit/footer-payment-rail.test.ts`

Expected: FAIL because the current payment icons are 54px, rounded, filled tiles with 62px SVGs.

### Task 2: Convert payment tiles into the compact footer rail

**Files:**
- Modify: `D:\codex-project\web7\.worktrees\slow-paper-crawler\src\app\globals.css:925-980`
- Test: `D:\codex-project\web7\.worktrees\slow-paper-crawler\tests\unit\footer-payment-rail.test.ts`

**Interfaces:**
- Consumes: the existing `.payment-panel`, `.payment-icons`, and `.payment-icon` markup in `HomePage`; no JSX changes are needed.
- Produces: a 38px transparent five-slot rail with 32px maximum SVG marks and hairline separators, retaining current colors and labels.

- [ ] **Step 1: Replace the payment-panel and icon rules with the compact style**

Replace the existing `.payment-panel`, `.payment-icons`, `.payment-icon`, and `.payment-icon svg` declarations with the following rules. Keep the current `h2`, `> div`, and `p` rules unchanged.

```css
.payment-panel {
  display: grid;
  grid-template-columns: minmax(220px, 0.7fr) minmax(0, 1.3fr);
  gap: clamp(24px, 4vw, 56px);
  align-items: center;
  padding: 22px 0 48px;
  border-top: 1px solid var(--line);
}

.payment-icons {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  width: min(100%, 520px);
  justify-self: end;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
}

.payment-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 38px;
  padding: 0 12px;
  border: 0;
  border-radius: 0;
  color: var(--paper);
  background: transparent;
}

.payment-icon + .payment-icon {
  border-left: 1px solid rgba(239, 229, 210, 0.16);
}

.payment-icon svg {
  width: 32px;
  max-height: 18px;
  fill: currentColor;
}

@media (max-width: 980px) {
  .payment-icons {
    justify-self: start;
  }
}

@media (max-width: 640px) {
  .payment-panel {
    gap: 18px;
    padding-bottom: 46px;
  }

  .payment-icons {
    width: 100%;
  }

  .payment-icon {
    padding-inline: 6px;
  }
}
```

- [ ] **Step 2: Run focused verification**

Run: `node --experimental-strip-types --test tests/unit/footer-payment-rail.test.ts tests/unit/home-page-preview.test.ts`

Expected: PASS with the payment-rail test and the existing five-mark/no-integration assertions green.

### Task 3: Render, validate, and stage only the owned implementation files

**Files:**
- Modify: none.
- Create (untracked only): `D:\codex-project\web7\.worktrees\slow-paper-crawler\output\playwright\footer-payment-rail-desktop.png`
- Create (untracked only): `D:\codex-project\web7\.worktrees\slow-paper-crawler\output\playwright\footer-payment-rail-mobile.png`

**Interfaces:**
- Consumes: the compact CSS from Task 2 and the existing local server at `http://127.0.0.1:3000`.
- Produces: visual evidence that all five marks are visible, compact, and subordinate to footer content at desktop and 390px widths.

- [ ] **Step 1: Render the desktop and mobile lower footer**

Run: `npx playwright screenshot --viewport-size="1440,1000" http://127.0.0.1:3000/#policies output/playwright/footer-payment-rail-desktop.png`

Expected: the footer shows a low-profile five-slot payment rail with no rounded card tiles.

Run: `npx playwright screenshot --viewport-size="390,844" http://127.0.0.1:3000/#policies output/playwright/footer-payment-rail-mobile.png`

Expected: all five marks fit in one scroll-free row and the page has no horizontal overflow.

- [ ] **Step 2: Run required verification commands**

Run: `npm run test:unit`

Expected: all unit tests pass.

Run: `npm run lint`

Expected: exit code 0.

Run: `npx tsc --noEmit`

Expected: exit code 0.

- [ ] **Step 3: Stage exact task-owned files only**

Run: `git add -- src/app/globals.css tests/unit/footer-payment-rail.test.ts`

Expected: only the named source and test file are added for this task. Do not stage the plan, specification, screenshots, or pre-existing worktree changes; do not commit from the mixed index.

## Self-Review

- Spec coverage: Task 1 locks the compact, divided, non-card payment rail; Task 2 supplies the desktop and mobile CSS; Task 3 covers visual QA, all required checks, and exact staging.
- Placeholder scan: clean. Every code step includes an exact path, complete code, command, and expected result.
- Type consistency: this change consumes existing class names only and adds no types, APIs, dependencies, payment state, or new JSX interfaces.
