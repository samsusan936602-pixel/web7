# Task 1 Report

## Status

DONE

## Files changed

- `data/catalog/crawler-sources.json`
- `scripts/catalog/crawler/source-registry.mjs`
- `scripts/catalog/crawler/source-registry.test.mjs`
- `scripts/catalog/crawler/robots.mjs`
- `scripts/catalog/crawler/robots.test.mjs`

## RED evidence

- `node --test scripts/catalog/crawler/source-registry.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for the not-yet-created `source-registry.mjs`.
- `node --test scripts/catalog/crawler/robots.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for the not-yet-created `robots.mjs`.

## GREEN commands/results

- `node --test scripts/catalog/crawler/source-registry.test.mjs`: 6 passed, 0 failed.
- `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/robots.test.mjs`: 10 passed, 0 failed.
- Fresh pre-commit verification of the combined command: 10 passed, 0 failed.
- `git diff --check` and `git diff --cached --check`: clean.

## Commit hash

`a1aa79cf2c5cf765f61691df26eb3ea7942fad33`

## Self-review

- Exact URL authority is enforced, so subdomains, lookalike hosts, and non-default ports are rejected.
- Redirect locations are handled through the same URL gate and cross-host targets are rejected.
- Only the exact configured collection path and the `/products/` path boundary are accepted.
- Robots selection is deterministic: the most-specific user-agent group and longest matching path rule win, with `Allow` winning equal-length ties.
- No credentials or secrets were added; the registry contains only crawl policy configuration.
- The commit contains exactly the five Task 1 implementation/test/config files.

## Concerns

None.

## Review follow-up: robots pattern safety

Status: DONE

### RED evidence

- `node --test scripts/catalog/crawler/robots.test.mjs`: 4 passed, 3 failed.
- The focused failures showed literal prefix matching incorrectly allowed `/products/blue-ink?variant=123` for `/products/*?variant=`, incorrectly allowed `/products.json` for `/*.json$`, and treated an empty `User-agent:` as a specific match that suppressed wildcard fallback.

### GREEN command/result

- `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/robots.test.mjs`: 13 passed, 0 failed (exit 0; duration 163.4513 ms).
- `git diff --check` and `git diff --cached --check`: clean.

### Fix commit

`50692f109e61e1fff62feaefd5f0340a31ec4587`

### Follow-up self-review

- Robots patterns now support any number of standard `*` wildcards and a terminal `$` anchor.
- Matching uses a deterministic scanner rather than compiling untrusted robots text as regular expressions.
- Existing longest-rule selection and equal-length `Allow` precedence remain unchanged and covered.
- Empty `User-agent:` values are discarded and cannot become specific matches or suppress the `*` group.
- The focused commit contains only `robots.mjs` and `robots.test.mjs`.

### Follow-up concerns

None.

## Second review follow-up: literal rule specificity

Status: DONE

### RED evidence

- `node --test scripts/catalog/crawler/robots.test.mjs`: 7 passed, 2 failed (exit 1; duration 737.6189 ms).
- `Allow: /foo` lost incorrectly to `Disallow: /foo$` for `/foo` because `$` inflated raw pattern length.
- `Allow: /foo*` lost incorrectly to `Disallow: /foo**` for `/foobar` because a repeated `*` inflated raw pattern length.

### GREEN command/result

- `node --test scripts/catalog/crawler/source-registry.test.mjs scripts/catalog/crawler/robots.test.mjs`: 15 passed, 0 failed (exit 0; duration 344.99 ms).
- `git diff --check` and `git diff --cached --check`: clean.

### Fix commit

`ad434f8efc5dbe2138efa5027a4a412d85d646e9`

### Second follow-up self-review

- Specificity now counts only literal pattern characters, excluding every `*` and a terminal `$`.
- Longer literal matches still take precedence.
- Equal literal specificity still selects `Allow`, including conflicts whose raw patterns have different lengths solely because of control characters.
- Pattern matching, user-agent selection, and fail-open behavior when no rule matches are unchanged.
- The focused commit contains only `robots.mjs` and `robots.test.mjs`.

### Second follow-up concerns

None.
