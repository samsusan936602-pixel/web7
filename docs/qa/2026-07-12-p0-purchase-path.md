# P0 Purchase Path QA — 2026-07-12

## Result

The local Chromium engineering gate passed. Firefox is configured but was not executable in this environment because its Playwright browser binary is absent. No browser was installed or downloaded. WebKit was not configured because no installed binary was available to smoke-test. No production CSS or application code changed.

## Commands and exit codes

| Command | Exit | Evidence |
| --- | ---: | --- |
| `npx playwright test tests/p0-visual.spec.ts --project=chromium --reporter=line` | 0 | 4/4 visual viewport tests passed. |
| `npx playwright test tests/p0-visual.spec.ts --project=firefox --reporter=line` | 1 | All four cases were blocked at launch: `firefox-1532/firefox/firefox.exe` does not exist. This is not a Firefox product-behavior result. |
| `node --test scripts/catalog/validate-catalog.test.mjs scripts/catalog/validate-images.test.mjs scripts/catalog/generate-storefront.test.mjs scripts/catalog/generate-shopify-csv.test.mjs` | 0 | 27/27 passed. |
| `node scripts/catalog/validate-catalog.mjs` | 0 | 1 product, 2 variants, 5 images, 0 validation errors. |
| `node scripts/catalog/validate-images.mjs` | 0 | 1 product, 5 images, 0 missing provenance, duplicates, or undersized images. |
| `node scripts/catalog/generate-storefront.mjs` | 0 | Generated 1 storefront product. |
| `node scripts/catalog/generate-shopify-csv.mjs` | 0 | Generated 1 draft product with 1 blocker. |
| `node scripts/catalog/generate-storefront.mjs` (second run) | 0 | Generated 1 storefront product. |
| `node scripts/catalog/generate-shopify-csv.mjs` (second run) | 0 | Generated 1 draft product with 1 blocker. |
| `git diff --exit-code -- src/data/catalog.generated.ts output/shopify-products.csv` | 0 | Second generation introduced no diff. |
| `npm run test:unit` | 0 | 15/15 passed; Node emitted existing module-type performance warnings. |
| `npm run lint` | 0 | Passed. |
| `npx tsc --noEmit` | 0 | Passed. |
| `npm run build` | 0 | Passed; output listed `/products/[handle]` and the real product path, with no fixture route. |
| `npx playwright test --project=chromium --reporter=line` | 1 | Initial diagnostic run exposed Playwright collecting Node `*.test.ts`; browser specs had not failed. |
| `npx playwright test --project=chromium --reporter=line` (after `testMatch`) | 0 | 37/37 browser tests passed; owned fixture cleanup verified. |
| `npm audit` | 0 | 0 vulnerabilities. |
| `npx playwright test tests/p0-visual.spec.ts --project=chromium --reporter=line` (strengthened clipping review) | 0 | 4/4 passed, including the synthetic ancestor-crop probe. |
| `npx playwright test --project=chromium --reporter=line` (strengthened clipping review) | 0 | 37/37 passed; owned fixture cleanup verified. |
| `npm run lint` (strengthened clipping review) | 0 | Passed. |
| `npx tsc --noEmit` (strengthened clipping review) | 0 | Passed. |

The default unqualified `npx playwright test` remains expected to attempt both named projects. It was not represented as green locally because Firefox cannot launch here. The passing local full browser command was intentionally Chromium-only.

## Browser and viewport coverage

Chromium was executed at 390×844, 768×1024, 1024×768, and 1440×1000. Each viewport covered home, real PDP, zoom dialog, empty category, empty bag, and populated bag. Checks assert no document horizontal overflow, clipped primary action, offscreen or overlapping drawer controls, or distorted product images.

Primary-action clipping checks first scroll the action into view, require a non-null bounding box fully inside the viewport within 1px, retain the action's own horizontal/vertical scroll-dimension checks, and compare its rectangle with the client/padding rectangle of every `overflow: auto`, `clip`, `hidden`, or `scroll` ancestor. A synthetic control cropped by an `overflow:hidden` ancestor runs inside the existing mobile case and proves the helper rejects ancestor cropping without adding a fifth visual test. The strengthened assertions pass the current home, empty-category, populated-bag, and PDP actions without a production change.

Firefox has a named project but no executed behavior coverage in this run. WebKit has neither configured nor executed coverage because installed support could not be proved without an external install.

## Screenshot artifacts

Screenshots are ignored, current-run artifacts under `output/playwright/p0/`, named `{browser}-{viewport}-{state}.png`. The Chromium run produced:

- `chromium-{mobile,tablet,laptop,desktop}-home.png`
- `chromium-{mobile,tablet,laptop,desktop}-pdp.png`
- `chromium-{mobile,tablet,laptop,desktop}-zoom.png`
- `chromium-{mobile,tablet,laptop,desktop}-empty-category.png`
- `chromium-{mobile,tablet,laptop,desktop}-empty-bag.png`
- `chromium-{mobile,tablet,laptop,desktop}-populated-bag.png`

No Firefox or WebKit screenshots were produced.

## Keyboard and focus observations

Automated Chromium coverage verified empty-category Browse returns focus and scroll context to the catalog; bag Close receives initial focus; Escape closes the bag and restores trigger/Add-button focus; forward and reverse Tab stay in the bag; externally displaced focus is recovered; PDP thumbnails support Enter and arrow keys; and zoom traps focus, closes on Escape, and restores focus to Zoom.

## Production-output isolation

A scan of `.next/static/chunks`, `.next/server/app`, `.next/app-path-routes-manifest.json`, and `.next/prerender-manifest.json` found the real PDP handle in 9 files and zero matches for the fixture route/heading, fixture SKU marker, or invented kit names. `src/app/catalog-layout-test-only` was absent after cleanup. Development cache/trace output was excluded because Playwright intentionally compiles the temporary owned test fixture in the dev server; it is not production route output.

## Evidence limits and disclosures

These screenshots are not pixel-diff baselines and visual inspection cannot establish full WCAG conformance. Automated geometry checks do not prove readability, contrast, assistive-technology behavior, or correctness in unexecuted browsers. Smooth scrolling can make scroll-position assertions timing-sensitive; the existing test waits for Playwright's settled visibility/focus result, but no claim of zero flakiness across slower machines is made. Current-run screenshots and Playwright traces are ignored local artifacts rather than committed evidence.

No Shopify import or publication was performed. No deployment was performed. Checkout was not enabled or exercised; the local bag explicitly presents checkout as disabled.
