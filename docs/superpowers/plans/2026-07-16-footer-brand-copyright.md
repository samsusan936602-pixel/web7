# Footer Brand Copyright Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a compact, brand-only copyright sign-off below the presentational payment rail.

**Architecture:** Keep the sign-off in the existing homepage footer flow as a single semantic paragraph after the payment panel. A narrowly scoped CSS rule will align it to the same content column while keeping it understated at desktop and 390px widths. The existing source-inspection unit test protects the exact copy and prevents credential claims from being introduced.

**Tech Stack:** Next.js, React, CSS, Node.js built-in test runner, TypeScript.

---

### Task 1: Brand-only footer sign-off

**Files:**
- Modify: `src/components/home-page.tsx:360-373`
- Modify: `src/app/globals.css:926-1010`
- Test: `tests/unit/home-page-preview.test.ts:76-91`

- [ ] **Step 1: Write the failing footer contract**

  In the existing `the footer shows a seven-day returns assurance and five presentational payment marks` test, append the following assertions after the payment-mark loop:

  ```ts
  assert.match(source, /&copy; 2026 SLOW PAPER\. All rights reserved\./);
  assert.doesNotMatch(source, /certified|registered company|verified business|business registration/i);
  ```

- [ ] **Step 2: Run the focused test and verify it fails**

  Run:

  ```powershell
  node --experimental-strip-types --test tests/unit/home-page-preview.test.ts
  ```

  Expected: FAIL because the brand copyright line is not yet present in the homepage source.

- [ ] **Step 3: Add the smallest semantic markup and visual rule**

  Immediately after the closing `</section>` for `.payment-panel` in `src/components/home-page.tsx`, add:

  ```tsx
  <p className="footer-copyright">&copy; 2026 SLOW PAPER. All rights reserved.</p>
  ```

  Add this CSS after the `.payment-panel` rules in `src/app/globals.css`:

  ```css
  .footer-copyright {
    width: min(1240px, calc(100% - 36px));
    margin: 0 auto;
    padding: 0 0 32px;
    color: rgba(239, 229, 210, 0.56);
    font-size: 12px;
    line-height: 1.4;
    letter-spacing: 0.04em;
  }
  ```

  Keep the sign-off outside `.payment-panel`; do not add a badge, company suffix, registration number, certification copy, link, payment action, or integration.

- [ ] **Step 4: Run the focused test and verify it passes**

  Run:

  ```powershell
  node --experimental-strip-types --test tests/unit/home-page-preview.test.ts
  ```

  Expected: PASS with the existing footer-payment assertions and the new brand-only copyright contract.

- [ ] **Step 5: Verify the application and visual behavior**

  Run:

  ```powershell
  npm run test:unit
  npm run lint
  npx tsc --noEmit
  ```

  Expected: all commands exit with code 0. Then render `/`, one generated local product detail route, and `/checkout` at `http://127.0.0.1:3000`; inspect the homepage footer again at 390px. Save only new screenshots under `output/playwright/`, leave them unstaged, and confirm there is no horizontal overflow.

- [ ] **Step 6: Stage only task-owned code and test paths**

  Run:

  ```powershell
  git add -- 'src/components/home-page.tsx' 'src/app/globals.css' 'tests/unit/home-page-preview.test.ts'
  git diff --cached --check
  git status --short -- 'src/components/home-page.tsx' 'src/app/globals.css' 'tests/unit/home-page-preview.test.ts'
  ```

  Expected: only the exact implementation and test paths are staged for this task; do not stage plans, specifications, screenshots, `public`, `.superpowers`, `output`, or `test-results`.
