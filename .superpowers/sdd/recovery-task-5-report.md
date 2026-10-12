# Recovery Task 5 Report: Reproducible Semantic Review

## Status

Implemented and verified. The deterministic local renderer creates a non-commerce HTML contact-sheet copy from existing recorded evidence without changing the completed 160-image audit or any decision input. No files were staged or committed.

## TDD evidence

Strict test-first development was used for every production behavior.

### RED

1. Sorting test failed because `render-semantic-review.mjs` did not exist (`ERR_MODULE_NOT_FOUND`).
2. Recorded-only row test failed because the initial row join leaked manifest fields such as `alt` and did not provide explicit missing labels.
3. HTML test failed because `renderReviewHtml` did not exist.
4. CLI determinism/input-preservation test failed because no requested output file was created.
5. Pending-template test failed because `review-template.json` did not exist.
6. Whitespace evidence test failed because whitespace-only product titles were rendered instead of `Unknown / not recorded`.
7. Independent-review image-path regression failed because the HTML emitted `/fixture.jpg`, which does not resolve when the HTML is opened directly.
8. Independent-review output-confinement regression failed because `--output semantic-review.json` exited successfully and overwrote the isolated test fixture.

Each failure was observed before the corresponding implementation change. The two independent-review regressions were added after the reviewer identified the defects.

### GREEN

Final focused result:

```text
tests 7
pass 7
fail 0
```

Covered behavior:

- stable product-handle/image-ID sorting;
- recorded-only normalized fields and explicit missing-evidence labels;
- no source-title inference from handle, image ID, URL, or alt text;
- whitespace-only evidence treated as missing;
- HTML escaping and deterministic A4 grid metadata;
- byte-identical repeated CLI output and unchanged decision inputs;
- recorded local images referenced relative to the generated HTML;
- output paths confined to `output/local-semantic-review/`;
- a `pending`, non-commerce template that fails the approval contract until a human completes it.

## Verification evidence

Fresh full concept-suite verification:

```text
tests 48
pass 48
fail 0
```

Additional verification:

- ESLint passed for the renderer and its test.
- `git diff --check` reported no content errors (only the existing Windows line-ending warning for the audit document).
- Two complete repository renders produced identical SHA-256 `80090D2A3910A3DA0F48A73255944F4B1E188B48AFDA9B490B28C44AA5993867`.
- `semantic-review.json` remained SHA-256 `7F3D6FF159585C190DC09F2E9A29E190BA6608B97DF64A952DF12C38832AB5F0`.
- Existing `audit-results.json` remained SHA-256 `85E71BFD66BFB5C5F14A6E4DB1E8936B51867FD023231F5DD282998D5E0E9C21`.
- The first generated image reference, `../../public/products/local-concepts/aged-frame-purse/met-468378-hero.jpg`, resolved to an existing repository asset.
- Git confirmed the generated artifact is ignored by the existing `output/` rule.

## Generated artifact

- `output/local-semantic-review/semantic-review-contact-sheets.html` (ignored, local, non-commerce)
- 160 review cards across 40 A4 landscape sheets
- 160 explicit `Unknown / not recorded` source-product-title labels because no source product title is recorded in the current evidence
- zero occurrences of `approved`

No existing contact sheet, audit result, `semantic-review.json`, or storefront file was overwritten.

## Files changed

- `scripts/catalog/concepts/render-semantic-review.mjs` — deterministic renderer, safe CLI, local image references, and output confinement.
- `scripts/catalog/concepts/render-semantic-review.test.mjs` — deterministic fixtures and RED/GREEN regression coverage.
- `data/catalog/concepts/review-template.json` — explicit pending/unreviewed, non-commerce decision contract template.
- `docs/qa/2026-07-13-product-image-semantic-audit.md` — local workflow, evidence rules, isolation, and human completion requirements.
- `.superpowers/sdd/recovery-task-5-report.md` — this implementation record; not part of the planned product commit.

All unrelated modified and untracked files were preserved. No `git add`, stage, commit, checkout, reset, or clean command was run.

## Self-review

- Visible card values are restricted to product title, handle, source product title, source product URL, observed image subject, image ID, and decision. The recorded local image path is used only to load the displayed image.
- Source titles are read only from explicit `sourceProductTitle` fields. The renderer does not consult alt text or transform handles/image IDs into titles.
- Missing text evidence uses the exact English label `Unknown / not recorded`; missing or pending decisions render as `Pending / unreviewed`.
- The renderer reads decision data and writes only the isolated HTML copy. It contains no approval creation or decision-file write path.
- The template uses `decision: "pending"`, empty reviewer/date/identity/evidence fields, and `null` exact-match fields. The existing validator rejects it until the full human contract is completed.
- The generated artifact has no storefront generator reference and stays under the ignored `output/` tree.

## Independent review

The first independent review found two high-severity issues: broken direct-file image references and an unrestricted output override. Both were reproduced with failing tests and fixed. A follow-up independent review reported no remaining findings and confirmed the fixes, focused tests, ignored default output, lack of storefront linkage, and clean diff.

## Concerns

No blocking concerns remain.

The renderer is intended for a trusted local workspace, with no network, browser, Shopify, Figma, live crawl, publication, or deployment behavior.

## Root review remediation

A later root review required stronger filesystem safety and two concrete coverage additions. All Critical, Important, and requested Minor items were addressed without staging or committing.

### Additional RED waves

The following failures were observed before their production changes:

1. Invalid `columns` and `rows` values reached layout arithmetic and CSS instead of failing early.
2. `javascript:`, `data:`, `file:`, credential-bearing HTTPS, and non-canonical URLs were rendered as clickable links.
3. A manifest web-root `src` was accepted as a local image fallback.
4. Duplicate product handles, image IDs, and product/image review keys were accepted.
5. Reviews could reference missing products/images, an image owned by another product, or an image absent from the product's recorded `imageIds`.
6. Absolute and traversal local image paths could escape the workspace; missing image files surfaced only a raw filesystem error.
7. A Windows junction in the recorded image path was followed and accepted.
8. Callers could override the renderer's output root.
9. Direct same-path, hard-link, real-path, and file-identity output aliases could overwrite an input.
10. Windows junctions in an output ancestor or at the final output path were followed.
11. Rendering a row without a recorded local image produced a placeholder-like `img src`.
12. The direct writer destructively replaced existing bytes and did not provide a flushed create-new boundary.

The final-file symbolic-link test was attempted on Windows and skipped only because the OS returned `EPERM`; ancestor and final junction tests both ran and passed on Windows.

### Additional GREEN behavior

- layout dimensions are integers bounded from 1 through 8 before multiplication or interpolation;
- exact four-card and five-card pagination/index boundaries are covered;
- output rows are invariant to products/images/reviews input ordering, while duplicate sort keys fail closed;
- only canonical credential-free HTTP(S) source-product URLs become links; unsafe recorded URL text remains inert;
- structure validation requires unique identities and exact product/image relationships before rendering;
- local images must be relative workspace-contained existing regular files with no symlink/junction component;
- no web-root image fallback or missing-evidence string can enter `img src`;
- output is fixed to `cwd/output/local-semantic-review/` and checks lexical paths, real paths, file identity, hard links, and reparse components against all inputs;
- the Windows-safe writer creates a same-directory unique `wx` temporary file, writes, flushes, closes, atomically creates an absent final name through a hard link, and cleans the temporary name;
- identical rerenders are no-ops; changed-content replacement fails closed and preserves the existing output with no temporary residue.

Node does not provide a uniformly guaranteed destructive atomic replacement primitive on Windows. The implementation therefore uses the explicitly permitted fail-closed create-new strategy instead of backup-and-replace: changed generated bytes require a new output filename or deliberate removal of a known local generated copy.

### Root-review concerns

No blocking root-review concern remains. File-link creation itself is unavailable in this Windows environment without additional privilege (`EPERM`), so that one test records an explicit platform skip; equivalent junction ancestor/final-output and hard-link defenses execute normally.

### Final root-review verification evidence

Fresh focused result after all remediation:

```text
tests 33
pass 32
fail 0
skipped 1 (Windows file-symlink creation denied with EPERM)
```

Fresh full concept-suite result:

```text
tests 74
pass 73
fail 0
skipped 1 (the same explicit platform limitation)
```

Exact executed safety evidence:

- Windows junction creation succeeded for recorded-image ancestors, output ancestors, final output paths, and real-path input aliases; each unsafe case was rejected.
- Hard-link creation succeeded; an output with `nlink > 1` was rejected without changing the linked input.
- A direct same-path output/input alias was rejected with the input bytes unchanged.
- Changed generated content was refused; the prior output remained byte-identical and the output directory contained no `.tmp` residue.
- The real output was a regular non-symbolic file with `nlink=1`; the directory contained only `semantic-review-contact-sheets.html`.
- Two real repository renders completed with deterministic SHA-256 `80090D2A3910A3DA0F48A73255944F4B1E188B48AFDA9B490B28C44AA5993867`.
- Products, image manifest, semantic review, and existing audit-results SHA-256 values were unchanged across rendering.
- The generated output contained 160 cards, 40 sheets, 160 explicit missing source-title labels, and zero occurrences of `approved`.
- The first generated relative image reference resolved to an existing regular repository file.
- ESLint passed, `git diff --check` found no content errors, Git confirmed the output is ignored, and a repository search found no storefront linkage.
