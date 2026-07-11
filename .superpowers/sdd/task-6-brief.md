## Task 6: Preserve Product Alignment and Complete Visual QA

**Files:**
- Modify if required: `src/components/home-page.tsx`
- Modify if required: `src/app/globals.css`
- Create: `tests/catalog-layout.spec.ts`

**Interfaces:**
- Consumes: generated product data with variable title lengths, prices, badges, and images.
- Produces: aligned product cards and responsive evidence.

- [x] **Step 1: Add adversarial layout fixtures.**

Ensure the test catalog includes representative short/long titles, single/multiple prices, sold-out/low-stock states, portrait/landscape source images, and products with the maximum supported option count.

- [x] **Step 2: Assert row alignment.**

At desktop width, compare bounding boxes for card media, title row, price row, description row, and CTA row. Allow no more than 2 px vertical variance among cards in the same grid row.

- [x] **Step 3: Verify responsive layouts.**

Run Playwright at `1440×1000`, `1024×768`, `768×1024`, and `390×844`. Confirm no horizontal overflow, no clipped title/price, no image distortion, no card overlap, and readable variant/state labels.

- [x] **Step 4: Run the full gate.**

```powershell
npm run lint
npx tsc --noEmit
npm run build
npx playwright test tests/catalog-layout.spec.ts
npm audit
```

Expected: all commands exit `0`; Playwright reports all four viewports passed; audit reports zero known vulnerabilities.
