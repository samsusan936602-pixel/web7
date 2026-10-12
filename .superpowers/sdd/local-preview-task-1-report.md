# Local Preview Task 1 Report

Status: DONE

## Files changed

- `scripts/catalog/generate-local-preview.mjs`
- `scripts/catalog/generate-local-preview.test.mjs`
- `src/data/catalog.preview.generated.ts`
- `public/products/local-preview/` (72 generated images)
- `package.json`
- `src/components/home-page.tsx`
- `tests/unit/home-page-preview.test.ts`

## RED evidence

- `node --test scripts/catalog/generate-local-preview.test.mjs` initially failed because `generateLocalPreview` was not exported.
- The focused generator test then failed for price/currency-absent records before the deterministic estimate rule was added.
- The home-page focused test failed before `LocalPreviewProductCard` existed, then again before the card used the final plain price presentation and neutral unavailable-state copy.

## GREEN verification

- `node --test scripts/catalog/generate-local-preview.test.mjs` — 4 passed.
- `node --experimental-strip-types --test tests/unit/home-page-preview.test.ts` — 3 passed.
- `npm run catalog:preview-local` — generated 72 local records and images.
- `npm run test:unit` — 33 passed.
- `npm run lint` — passed without warnings after the final cleanup.
- `npx tsc --noEmit` — passed.
- Deterministic post-generation check — all 72 output images exist; every record has `priceKind: "estimated"`; largest category count is 20.

## Self-review

- The generator reads the review manifest and accepts only records with a recorded title, canonical HTTP(S) source URL, vendor, safe eligible image at least 1600px on its longest edge, and a matching closed category rule.
- Candidate media resolution is contained below the source/id revision directory and rejects traversal, missing files, symlinks, and non-regular files.
- Results sort by category/source/id and cap each category at 20 without padding.
- Strict catalog imports, normalized products, crawler candidates, and review manifest were not modified.
- Preview cards use a dedicated component, combine with audited results for filtering/counts, link only to the recorded source, and do not invoke `ProductCard`, cart code, product detail, stock, shipping, or checkout affordances.
- Internal data retains `priceKind: "estimated"`; the final requested card presentation renders the formatted amount plainly.

## Commit

`49bb4f30c4608c44b74644aa0d8abc4cfb80126d` — `feat: render local catalog preview`

## Concerns

- The manifest currently yields 72 matching records across seven categories; Paper has no matching record and categories are intentionally not padded.

## Follow-up containment fix

- Independent review identified that lexical containment still allowed an intermediate `media` directory symlink/junction to point outside the revision directory.
- RED: the real directory-link regression test created a Windows junction to an outside directory and the prior generator copied its image; the test failed with the external candidate in the result.
- GREEN: candidate media is now inspected component by component with `lstat`; any symbolic link/junction, non-directory intermediate component, missing path, or non-regular final file is rejected before copying.
- Verification: focused generator tests 5/5, `npm run catalog:preview-local` (72 records), `npm run test:unit` (33/33), `npm run lint`, and `npx tsc --noEmit` all passed.
- Commit: `df51ef1b06da485d455af005e1d8465fd7ad3a23` — `fix: contain local preview media`.

## Follow-up anchor containment fix

- RED: a real revisions-directory junction to an outside tree was accepted by the prior component walk; the focused generator test returned the external image record.
- GREEN: the no-link policy now validates the trusted candidate root and every path component through source, id, revisions, and nested candidate media before accepting a regular file.
- Verification: focused generator tests 6/6, `npm run catalog:preview-local` (72 records), `npm run test:unit` (33/33), `npm run lint`, and `npx tsc --noEmit` all passed.
- Commit: `cc6d94c732b9edeba71442d68838ddbb7c71981e` — `fix: anchor local preview media`.
