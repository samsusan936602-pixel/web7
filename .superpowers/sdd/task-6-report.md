# Task 6 Report: Product Alignment and Combined Audit

## Outcome

Task 6 passed. The home page now selects the category of the first real catalog product, so the authorized Malibu Blush product is visible on initial load. Product cards use shared CSS subgrid tracks for media, title, price, description, and CTA alignment without adding any production catalog facts.

Browser plugin was not available in this Codex session. The task plan explicitly requires repository Playwright, so the audit used Playwright at `http://127.0.0.1:3008` with `NO_PROXY=127.0.0.1,localhost` to avoid the host proxy intercepting localhost.

## TDD Evidence

- RED: the first desktop test failed because the initial `Letter Writing` filter rendered no cards while the only real product belongs to `Desk Writing`.
- GREEN: after deriving the initial category from the first real product and separating the card content tracks, the desktop test passed.
- Regression: the final seven-test suite passed across four viewports, the kit fallback interaction, the fixture-source ownership check, and the forced grid-fallback alignment check.
- Adversarial data lives under `tests/fixtures` and is rendered through the exported production `ProductCard`. The Playwright server wrapper temporarily mounts the route, while global teardown removes that exact route directory; normal and production builds have no fixture route or fixture module in `src`.

## Flow Steps and Health

1. **Load `/` and identify the storefront — Healthy.** The SLOW PAPER home page and meaningful hero content render without a framework overlay.
2. **Reach the product area — Healthy.** The real “The Carousel Fountain Pen — Malibu Blush” card is present on initial load.
3. **Exercise the product CTA — Healthy.** “Add to bag” opens the shopping-bag drawer, and the drawer closes normally.
4. **Stress product-card layout — Healthy in tested Chromium.** Test-only `Product` inputs cover short/long titles, single/compare-at prices, in-stock/low-stock/sold-out/preorder behavior, intrinsic portrait/landscape sources, and four rendered option labels.
5. **Exercise the kit fallback — Healthy.** Switching to Journaling and selecting “Add kit to bag” adds the real Malibu product fallback to the drawer.

## Responsive and Alignment Evidence

- `1440x1000`: four cards share media, title, price, description, and CTA top positions within 2 px.
- `1024x768`: automated Chromium geometry found no horizontal overflow, card overlap, or scroll clipping in tested card regions.
- `768x1024`: the same automated geometry checks passed for the two-column reflow.
- `390x844`: the same automated geometry checks passed for the single-column reflow.
- Console errors and uncaught page errors: none in all test flows.

Screenshots generated in this run and manually opened to confirm the expected fixture state (not pixel-diff baselines):

- `output/playwright/task6/desktop-1440x1000.png`
- `output/playwright/task6/laptop-1024x768.png`
- `output/playwright/task6/tablet-768x1024.png`
- `output/playwright/task6/mobile-390x844.png`

## Combined Product Design Audit

### Strengths

- The product grid preserves the existing midnight editorial design and establishes a clear image → category/title → price → description → CTA reading order.
- Stock states remain attached to the image; automation confirms non-empty text, visibility, minimum 12px computed type, and no scroll clipping in Chromium.
- CTA placement stayed aligned in the captured Chromium fixture under the tested copy lengths.
- Responsive reflow is predictable: four, two, two, then one column.

### UX Risks

- With only one approved production product, category tabs other than Desk Writing intentionally produce empty product grids. A designed empty state should be added only when more catalog behavior is in scope.
- The kit builder falls back to the first real product because no approved Gift Set exists. The interaction works, but the visible kit copy and bag item are semantically different.

### Accessibility Risks

- Keyboard traversal, visible focus order, screen-reader announcements, zoom beyond the four viewport sizes, and contrast ratios were not fully audited in this screenshot-led pass.
- Several supporting labels use small type and muted color; automated layout checks confirm readability and clipping only, not WCAG contrast compliance.
- `aria-live` is present on the grid, but category-change announcements were not verified with assistive technology.

### Evidence Limits

- The adversarial fixtures validate the production card rendering path, not additional merchandise facts.
- Screenshots prove the Chromium rendering captured in this run; Safari/Firefox rendering was not tested.
- The CSS explicit-row fallback was forced and verified in Chromium; Safari, Firefox, older WebViews, and their native fallback behavior were not tested in this run.
- No claim of full WCAG compliance is made from screenshots or Playwright geometry alone.

## Verification

Gate run recorded at `2026-07-11 19:46 +08:00`. The combined PowerShell runner printed the following terminal evidence:

```text
> web7@1.0.0 lint
> eslint

> web7@1.0.0 build
> next build
✓ Compiled successfully in 7.6s
Finished TypeScript in 15.4s
✓ Generating static pages using 6 workers (11/11) in 2.3s

Running 5 tests using 1 worker
7 passed (1.0m)
found 0 vulnerabilities
EXIT_CODES lint=0 tsc=0 build=0 playwright=0 audit=0
```

The command was `npm run lint; npx tsc --noEmit; npm run build; npx playwright test tests/catalog-layout.spec.ts; npm audit`, with each `$LASTEXITCODE` captured separately. Screenshots remain local run artifacts rather than committed visual-regression baselines.

## Independent Review Remediation

- I1 fixed: fixtures now render actual `Product` inputs through `ProductCard`, including intrinsic portrait/landscape sources, a real `<del>` compare-at branch, real stock-state behavior, a disabled sold-out CTA, and four real option label pairs.
- I2 fixed: all viewports check document overflow, card intersections, clipping for title/price/description/options/status/CTA, state-label text and computed size, source and rendered image ratios with `object-fit: cover`, plus interaction and runtime errors.
- I3 fixed: explicit grid row sizes are the baseline fallback; `@supports (grid-template-rows: subgrid)` upgrades modern engines to shared tracks. Chromium confirms the upgrade branch; fallback engine behavior remains an explicit evidence limit.
- M1/M2 fixed: actual terminal excerpts and exit codes are recorded above, and screenshot wording now distinguishes manual observation from automated guarantees.

## Final Important-Finding Closure

- The fixture route and component were removed from the production app graph. A clean production build listed no test route, `rg` found zero fixture titles, SKUs, or route names in `.next/static/chunks`, and a production `next start` smoke check returned HTTP `404` for `/catalog-layout-test-only`.
- Playwright uses `reuseExistingServer: false` and supplies its test environment explicitly, preventing an ambient port-3008 process from silently becoming the test target.
- The fallback uses six explicit tracks sized for the supported maximum fixture (`auto 132px auto 110px 58px auto`). The fixture-only `force-grid-fallback` class disables subgrid so Chromium actually exercises the fallback. All six region tops aligned within 2 px and every region passed scroll-clipping checks.
- Final rerun: `npm run lint` exit 0; `npx tsc --noEmit` exit 0; Playwright `7 passed (1.0m)` exit 0; build compiled in 5.6s and TypeScript completed in 10.0s, exit 0; audit reported `found 0 vulnerabilities`, exit 0.

## Production Bundle Isolation Closure

- Playwright rerun: `7 passed (1.6m)` and `route_exists_after=False`.
- Clean production build: 10 static/SSG pages, with no `/catalog-layout-test-only` route.
- Bundle scan: `BUNDLE_FIXTURE_MATCHES=0` for the fixture heading, long title, `TEST-OPTIONS`, and route name under `.next/static/chunks`.
- Production request: `/catalog-layout-test-only` returned HTTP `404` on `next start` port 3009.
- Post-run workspace: neither `src/app/catalog-layout-test-only` nor `src/components/catalog-layout-fixture.tsx` exists; cleanup is scoped only to the fixed temporary route target.

## Fixture Ownership Safety Closure

- Mount refuses to start whenever the target directory already exists; it never deletes or overwrites a pre-existing directory, including one with a stale or forged marker.
- Each mount creates a random run ID and records schema, canonical source, exact expected filenames, and SHA-256 hashes in the target marker, with matching run state outside the target.
- Cleanup requires matching schema/run ID/target state, the exact expected file set, and unchanged hashes. Missing state, invalid marker, ownership mismatch, modified fixture files, or any extra file causes cleanup refusal and preserves the directory for inspection.
- Safety coverage passed: pre-existing unowned target preservation, verified owned cleanup, tampered-file preservation, extra-file preservation, and concurrent-start refusal without disturbing the owner.
- Integrated run result: `12 passed (1.2m)`, teardown reported `Fixture cleanup: owned-fixture-verified`, and `target_after=False`.
- Final production verification remained clean: build exit 0, `BUNDLE_FIXTURE_MATCHES=0`, audit found 0 vulnerabilities, and the temporary target was absent.

## Current-Run Binding Closure

- `playwright.config.ts` creates a fresh run ID during config evaluation, stores it in `metadata.catalogFixtureRunId`, and passes the identical value to the web server through `CATALOG_FIXTURE_RUN_ID`.
- The wrapper refuses to mount without that current ID. Global teardown reads the current ID from `FullConfig.metadata` and passes it explicitly to the isolated cleanup process.
- Cleanup now requires `expectedRunId`; it never falls back to the run ID found on disk. Marker and state must both match the current expected ID.
- Regression coverage proves that a complete fixture owned by an old run survives a new run's startup refusal and the new teardown attempt. The same test then proves the actual old owner can clean it.
- Final integrated result: `13 passed (56.5s)`, `Fixture cleanup: owned-fixture-verified`, `target_after=False`; TypeScript, production build, bundle scan, and audit all exited 0.

## Order-Independent Lifecycle Closure

- Lifecycle helpers now resolve source, target, and state paths from an explicit `workspaceRoot`; the live wrapper passes the repository root, while every lifecycle test passes its own unique OS temporary workspace.
- Each unit-test sandbox asserts that its resolved target remains inside that temporary root and is not the live `src/app/catalog-layout-test-only` path.
- Exact combined command with layout argument first ran lifecycle tests first and passed: `13 passed (1.4m)`, `target_after=False`.
- Reverse argument command also passed: `13 passed (1.2m)`, `target_after=False`. Playwright's deterministic file ordering remained lifecycle-first in both invocations, reproducing the previously failing order without touching the live mount.
- Final checks: lint, TypeScript, build, bundle scan, and audit all exited 0; production route list remained fixture-free and the temporary target was absent.
