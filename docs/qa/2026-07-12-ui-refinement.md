# Storefront UI Refinement QA — 2026-07-12

## Result

The final UI refinement gate passed in installed Chromium. Design QA found no actionable P0/P1/P2 findings. No production files were changed in Task 6.

## Commands and results

| Command | Exit | Result |
| --- | ---: | --- |
| `node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/generate-storefront.test.mjs scripts/catalog/generate-shopify-csv.test.mjs` | 0 | 27/27 passed. |
| `node scripts/catalog/validate-catalog.mjs` | 0 | 1 product, 2 variants, 5 images, zero validation errors. |
| `node scripts/catalog/validate-images.mjs` | 0 | 1 product, 5 images, zero missing provenance, duplicate hashes, or undersized images. |
| `node scripts/catalog/generate-storefront.mjs` (first run) | 0 | Generated 1 storefront product. |
| `node scripts/catalog/generate-shopify-csv.mjs` (first run) | 0 | Generated 1 Shopify draft product with the existing blocker. |
| `node scripts/catalog/generate-storefront.mjs` (second run) | 0 | Generated 1 storefront product. |
| `node scripts/catalog/generate-shopify-csv.mjs` (second run) | 0 | Generated 1 Shopify draft product with the existing blocker. |
| `git diff --exit-code -- src/data/catalog.generated.ts output/shopify-products.csv` | 0 | Deterministic; no generated diff. |
| `npm run test:unit` | 0 | 17/17 passed; existing module-type performance warnings only. |
| `npm run lint` | 0 | Passed. |
| `npx tsc --noEmit` | 0 | Passed. |
| `npm run build` | 0 | 11 static pages; real product route present, fixture route absent. |
| `npx playwright test --reporter=line` | 0 | Final post-change run: 61/61 installed-project tests passed in Chromium; fixture cleanup verified. |
| `npx playwright test tests/p0-visual.spec.ts --project=chromium --reporter=line` | 0 | 4/4 exact-viewport visual state tests passed. |
| `npx playwright test --project=chromium --reporter=line` | 0 | 60/60 explicit Chromium tests passed before the final 200% case was added; that case then passed in the exact-file 24/24 run and final unqualified 61/61 run. |
| `npx playwright test tests/p0-visual.spec.ts tests/ui-refinement.spec.ts --project=chromium --reporter=line` | 0 | Final exact Task 6 files passed 24/24. |
| `npx playwright test tests/ui-refinement.spec.ts --project=chromium -g "shopping bag hierarchy"` | 0 | 4/4 focused bag tests passed after test-contract corrections. |
| `npx playwright test tests/ui-refinement.spec.ts --project=chromium -g "200% layout-equivalent" --reporter=line` | 0 | 1/1 passed at a 640x900 CSS viewport, the layout-width equivalent of a 1280x900 desktop viewport at 200% page zoom. |
| `npm audit` | 0 | 0 vulnerabilities. |
| Production bundle/fixture scan (exact PowerShell/`rg` commands below) | 0 | Real handle in 9 files; zero fixture/invented-kit marker files; temporary fixture route absent. |

The deterministic generator sequence was run literally in this order:

```powershell
node scripts/catalog/generate-storefront.mjs
node scripts/catalog/generate-shopify-csv.mjs
node scripts/catalog/generate-storefront.mjs
node scripts/catalog/generate-shopify-csv.mjs
git diff --exit-code -- src/data/catalog.generated.ts output/shopify-products.csv
```

The production scan used these exact paths, fixed real-handle string, fixture/invented-kit regular-expression patterns, and temporary-route check:

```powershell
$roots = @(
  '.next/static/chunks',
  '.next/server/app',
  '.next/app-path-routes-manifest.json',
  '.next/prerender-manifest.json'
)
$real = rg -l --fixed-strings 'limited-edition-the-carousel-fountain-pen-malibu-blush' $roots 2>$null
$blocked = rg -l 'catalog-layout-test-only|Alignment Trap|FIXTURE-|Pen Pal Kit|Journaling Kit' $roots 2>$null
"real_handle_files=$(@($real).Count)"
"blocked_marker_files=$(@($blocked).Count)"
"fixture_route_present=$(Test-Path 'src/app/catalog-layout-test-only')"
if (@($blocked).Count -gt 0 -or (Test-Path 'src/app/catalog-layout-test-only')) { exit 1 }
```

Observed output was `real_handle_files=9`, `blocked_marker_files=0`, and `fixture_route_present=False`; the command exited `0`.

## Browser and viewport coverage

Chromium ran at 1440x1000, 1024x768, 768x1024, and 390x844. Required captures cover home/featured, empty category, PDP top/info, newsletter/editorial, empty/populated bag, zoom, and mobile first/last category. A focused reflow capture additionally used 640x900 CSS pixels, the effective layout width of a 1280x900 desktop viewport at 200% page zoom.

Firefox was not selected because its executable is not installed. WebKit is not configured. No behavior is claimed for either browser, and no browser was installed or downloaded.

## Evidence paths

- Immutable source: `output/playwright/p0/` (24 paths and SHA-256 values are recorded in root `design-qa.md`).
- Final browser captures: `output/playwright/ui-refinement-final/`.
- Same-canvas comparisons: `output/playwright/ui-refinement-comparisons/` (24 full views and 48 focused top/middle/bottom crops).

These are ignored local raster artifacts. Source screenshots were not overwritten; their hashes remained unchanged after capture.

## Interaction, focus, runtime, and reflow scope

Automated Chromium coverage exercised category keyboard traversal and visible focus, bag initial focus/Tab containment/Escape/opener restoration/removal focus, PDP thumbnail arrows, zoom focus containment/restoration, product navigation, Add, quantity/removal, and empty-state return. The corrected reflow test starts from the desktop 1280x900 reference and evaluates the same UI at 640x900 CSS pixels, which reproduces the effective layout width at 200% page zoom. It checks representative hero heading, body, and bag-control computed font sizes; bounded, non-hidden heading/body line wrapping; no document horizontal overflow; the persistent bag action inside the viewport; the primary Add action reachable by scrolling and unclipped once reached; `console.error`; and `pageerror`. Its focused screenshot is `output/playwright/ui-refinement-final/chromium-desktop-200-percent-layout-equivalent-reflow.png`.

This is layout-equivalent reflow evidence, not proof that Chromium's browser zoom control was invoked. Device-pixel rendering changes and text-only zoom were not exercised, so no claim is made for either.

Visual comparison and automated checks do not establish WCAG conformance. They do not replace assistive-technology, contrast instrumentation, or unexecuted-browser testing. No uncaught page/runtime error was observed in the explicit collection scope; Node color/module warnings and Next's smooth-scroll advisory are not page exceptions.

## Boundaries

No deployment, Shopify connection, import, publication, checkout enablement, payment flow, or external mutation was performed. The generated Shopify CSV remained a local draft artifact with its existing blocker.
