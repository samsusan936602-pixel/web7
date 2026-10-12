# Local account, search, and checkout simulation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add local-only search, account, and checkout flows without enabling real authentication or payment.

**Architecture:** Client-side `/search` and `/account` routes use the existing catalog and cart providers. The checkout component retains its browser-local order model and adds simulated-payment feedback only.

**Tech Stack:** Next.js App Router, React client components, TypeScript, existing CSS tokens, Node built-in test runner.

---

### Task 1: Search route and header entry

**Files:** Create `src/app/search/page.tsx`, `src/components/search-page.tsx`, and `tests/unit/account-search-checkout-routes.test.ts`; modify `src/components/home-page.tsx`.

- [ ] Write a failing test asserting a `Link` to `/search`, a `SearchPage` route import, and an input with `placeholder="Search products"`.
- [ ] Run `node --experimental-strip-types --test tests/unit/account-search-checkout-routes.test.ts`; expect failure because the route does not exist.
- [ ] Implement a client page using `getStorefrontProducts(products, previewProducts)`, case-insensitive title/vendor/category matching, result count, no-results state, and existing product links.
- [ ] Re-run the test; expect pass.
- [ ] Commit `src/app/search/page.tsx`, `src/components/search-page.tsx`, header update, and test as `feat: add local catalog search`.

### Task 2: Local account route and header entry

**Files:** Create `src/app/account/page.tsx` and `src/components/account-page.tsx`; modify `src/components/home-page.tsx` and `tests/unit/account-search-checkout-routes.test.ts`.

- [ ] Extend the failing test to require `/account`, Sign in, Create account, and `This is a local demo` disclosure.
- [ ] Run the focused test; expect failure because `/account` does not exist.
- [ ] Implement a component-state-only account card with sign-in/register tabs, labeled email/password fields, email and required validation, accessible errors, and a success message that says no server account was created.
- [ ] Re-run the test; expect pass.
- [ ] Commit account route, component, header update, and test as `feat: add local account simulation`.

### Task 3: Explicit checkout simulation

**Files:** Modify `src/components/checkout-page.tsx` and `tests/unit/account-search-checkout-routes.test.ts`.

- [ ] Add failing test assertions for `Payment simulation`, `No real payment is collected or submitted.`, and `Simulated payment complete`.
- [ ] Run the focused test; expect failure because checkout only has a disabled no-payment radio control.
- [ ] Add a selected simulated card method, retain delivery validation and `completeLocalOrder`, and make confirmation state that payment and order records are local simulations.
- [ ] Re-run the test; expect pass.
- [ ] Commit checkout component and test as `feat: clarify simulated checkout payment`.

### Task 4: Responsive styling and verification

**Files:** Modify `src/app/globals.css` and `tests/unit/account-search-checkout-routes.test.ts`.

- [ ] Add failing assertions for `.utility-page`, `.account-card`, and a `max-width: 760px` single-column utility layout.
- [ ] Run the focused test; expect failure because utility styles do not exist.
- [ ] Add scoped utility-page, result-list, account-card, form, focus, and mobile single-column styles without changing product-grid styles.
- [ ] Run `node --experimental-strip-types --test tests/unit/account-search-checkout-routes.test.ts tests/unit/mobile-header.test.ts`; then lint four components and run `npm run build`; expect `/search` and `/account` in the static output.
- [ ] Capture `/search`, `/account`, and `/checkout` at desktop and mobile with Playwright; verify labels, local-only disclosures, and no real-payment claims.
- [ ] Commit styles and test as `style: polish local storefront utility flows`.

