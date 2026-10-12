# Authorization-neutral final fix report

Date: 2026-07-14

Base: `e3365694b3be00a302ef90ae346e7bb30a640479`

Reviewed code range: `a26f3de..928deba`

Task commit range: `928deba^..f9a33a6` (inclusive commits: `928deba`, `f9a33a6`)

## Outcome

All five final-review items were implemented without a live crawl, actual import, Shopify/API call, publication, deployment, guessed identifier, invented product fact, or product-data mutation.

1. `buildCandidateArtifact` applies the expanded semantic/watermark/reviewer predicate only to `rightsBasis: "unverified"`. Authorized candidates still require technical eligibility and an exact independent canonical rights reference. Unsupported and falsely verified claims remain `needs-input`.
2. Catalog validation and storefront generation share `UNVERIFIED_IMAGE_RIGHTS_NOTE`. Any product containing an unverified image must use `Image reuse authorization is unverified.`; authorized product notes remain unchanged.
3. Ferris media is restricted to exact HTTPS host `cdn.shopify.com` under `/s/files/`. The initial request and every redirect target are checked before contact. SSRF/DNS pinning, timeout, byte, decode, hash, destination, delay, and product/image binding controls remain in place. Sanitized host/path attempt, response, and rejection events plus the exact media policy snapshot persist in the crawl checkpoint; queries, credentials, and fragments are not recorded.
4. A temp-directory dry-run now generates three distinct fully decoded 1600x1200 JPEGs and exercises the real approval, catalog, image, and storefront validation wiring while proving the entire temp production tree is byte-for-byte unchanged.
5. The QA document labels `a26f3de..928deba` as the reviewed code implementation range and retains prior command evidence while adding the final focused and complete suite results.

## Strict TDD evidence

### Initial combined RED

Command:

```text
node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/validate-catalog.test.mjs scripts/catalog/generate-storefront.test.mjs
```

Output: exit `1`; `72` tests, `64` passed, `8` failed. Expected missing-behavior failures were:

- checkpoint media audit callback was absent, so the offline crawl recorded two failures and zero revisions;
- authorized image without unverified-only review fields remained `needs-input` instead of `reviewable`;
- unknown/lookalike/out-of-policy initial media URLs were contacted instead of rejected;
- the redirect left policy and eventually failed only as `Too many redirects`;
- the Ferris registry did not contain the CDN policy;
- the policy snapshot expectation lacked the reviewed media configuration;
- `resolveAllowedMediaUrl` was absent;
- contradictory `rightsNote` authorization copy was accepted for an unverified image.

### First combined GREEN attempt

Same command.

Output: exit `1`; `72` tests, `70` passed, `2` failed. The two failures exposed test/compatibility adjustments, not relaxed requirements:

- the temp test registry lacked the now-required media policy;
- the pre-existing SSRF redirect test used HTTP, so HTTPS-only media policy rejected it before the intended private-address assertion.

The fixture registry was given the exact reviewed policy, and the SSRF redirect remained policy-allowed HTTPS so the DNS safety assertion still exercised the private-address guard.

### Second combined GREEN attempt

Same command.

Output: exit `1`; `72` tests, `71` passed, `1` failed. `review.mjs` correctly rejected a media field added to its closed source-policy snapshot. The media policy was therefore kept in the reviewed source registry and downloader/checkpoint contract without broadening the independent approval policy schema.

### Dry-run integration RED

Command:

```text
node --test --test-name-pattern="local dry-run accepts" scripts/catalog/crawler/cli.test.mjs
```

Output: exit `1`; `1` test, `0` passed, `1` failed with `unverified image requires passed exact-product visual review and watermark review`. The test used descriptive review text where the real approval interface requires the exact `visualReview: "passed"` state.

### Dry-run integration GREEN

Same command.

Output: exit `0`; `1` test passed, `0` failed. The candidate then traversed the actual review manifest, approval, catalog validator, image validator, and storefront generator, and the before/after tree digest matched.

### First complete focused GREEN

Command:

```text
node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/validate-catalog.test.mjs scripts/catalog/generate-storefront.test.mjs
```

Output: exit `0`; `73` tests passed, `0` failed, skipped, cancelled, or todo.

### Auditable media-policy snapshot RED

Command:

```text
node --test --test-name-pattern="offline crawl runs" scripts/catalog/crawler/cli.test.mjs
```

Output: exit `1`; `1` test, `0` passed, `1` failed because `checkpoint.mediaPolicy` was `undefined` rather than the exact reviewed `[{ host: "cdn.shopify.com", pathPrefix: "/s/files/" }]` snapshot.

### Auditable media-policy snapshot GREEN

Same command.

Output: exit `0`; `1` test passed, `0` failed. The orchestrator now persists the exact policy and refuses to mix an existing checkpoint with a different reviewed policy.

### Final focused GREEN

Command:

```text
node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/validate-catalog.test.mjs scripts/catalog/generate-storefront.test.mjs
```

Output: exit `0`; `73` tests passed, `0` failed, skipped, cancelled, or todo; duration `19.36s` in the final run.

## Complete affected verification

Command:

```text
npm run test:catalog-crawler
```

Final output: exit `0`; `263` tests passed, `0` failed, skipped, cancelled, or todo; duration `71.72s`.

Command:

```text
node --test scripts/catalog/*.test.mjs scripts/catalog/concepts/*.test.mjs
```

Final output: exit `0`; `124` tests discovered, `123` passed, `1` skipped, `0` failed/cancelled/todo; duration `17.94s`. The only skip was the existing Windows `EPERM` denial for test-only final symlink creation.

Command:

```text
npm run lint
```

Output: exit `0`; ESLint completed with no reported diagnostics.

Command:

```text
git diff --cached --check
```

Output before the code commit: exit `0`; no whitespace errors. Git printed only the repository's CRLF conversion warnings while staging.

## Files and commits

Code commit `928deba` (`fix: close authorization neutral image review gaps`):

- `data/catalog/crawler-sources.json`
- `scripts/catalog/image-rights-policy.mjs`
- `scripts/catalog/crawler/source-registry.mjs`
- `scripts/catalog/crawler/source-registry.test.mjs`
- `scripts/catalog/crawler/media.mjs`
- `scripts/catalog/crawler/media.test.mjs`
- `scripts/catalog/crawler/cli.mjs`
- `scripts/catalog/crawler/cli.test.mjs`
- `scripts/catalog/validate-catalog.mjs`
- `scripts/catalog/validate-catalog.test.mjs`
- `scripts/catalog/generate-storefront.mjs`
- `scripts/catalog/generate-storefront.test.mjs`

QA documentation commit `f9a33a6` (`docs: record authorization neutral fix verification`):

- `docs/qa/2026-07-14-authorization-neutral-product-images.md`

This report is intentionally written at the requested `.superpowers/sdd` path and is not included in the reviewed code range.

## Self-review

- Re-read the binding final-fix brief after implementation and checked each of the five required fixes against the diff.
- Confirmed authorized images bypass only the unverified-only expanded review metadata; they still need `status: "eligible"`, a supported authorized basis, and a canonical independent reference distinct from the image and product URLs.
- Confirmed every redirect is set to manual handling by the existing transport and policy validation occurs before DNS resolution or transport contact on each hop.
- Confirmed audit events contain only fixed phase/reason values, hostname, pathname, and numeric HTTP status. Query strings used in tests contain synthetic secrets and are absent from the stored events.
- Confirmed the checkpoint records the exact media policy and rejects policy drift on resume.
- Confirmed the new catalog/storefront rights rule is centralized in one module and authorized notes pass through unchanged.
- Confirmed the dry-run uses three distinct generated byte streams, actual 1600x1200 decoded dimensions, exact hashes, actual validators, and a full before/after temp tree digest.
- Reviewed the exact staged file list before each commit. No unrelated modified or untracked file was staged, cleaned, reset, or committed.
- No live network request, crawl, import, Shopify/API mutation, publication, deployment, or production product-data write was performed.

## Concerns

- One complete catalog/concept test remains skipped on this Windows host because the OS denied creation of a test-only final symlink with `EPERM`; all runnable tests passed.
- The working tree contains numerous pre-existing unrelated modified and untracked files. They were preserved and remain outside both commits.
- Git continues to report repository line-ending conversion warnings for touched files; `git diff --cached --check` reported no content errors.
