# Authorization-neutral Task 1 report

## Implementation summary

- Renamed the licensed/collaboration evidence collector from `exclusionsFor` to `observationsFor` while retaining the existing field scan, URL-path normalization, and signal rules.
- Made the eight explicitly reviewed Ferris Wheel Press source types `reviewable` even when licensed or collaboration observations are present.
- Preserved `needs-input` for unmapped source types and for unresolved, missing-title, or missing-product-ID generic evidence.
- Preserved observations on unresolved parser decisions.
- Updated focused adapter coverage for licensed fixtures, named IP, vendor/tag collaboration, canonical-path matching, and contradictory evidence.

## TDD evidence

### RED

Command:

```powershell
node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
```

Relevant output (exit 1):

```text
tests 11
pass 4
fail 7
actual: 'blocked'
expected: 'reviewable'
```

The failures showed that licensed/collaboration evidence still returned `blocked`, that conflicting licensed evidence bypassed `needs-input`, and that classifier results did not expose `observations`.

### GREEN

Command:

```powershell
node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
```

Relevant output (exit 0):

```text
tests 11
pass 11
fail 0
```

Final pre-commit verification commands:

```powershell
node --test scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
git diff --check -- scripts/catalog/crawler/adapters/ferris-wheel-press.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
```

Relevant output: all 11 tests passed, 0 failed; `git diff --check` exited 0 with only Git's LF-to-CRLF working-copy warnings.

## Files changed

- `scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs`
- `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`

This report is intentionally not part of the Task 1 implementation commit.

## Commit

`318171d feat: keep licensed products crawlable`

## Self-review

- Confirmed `TYPE_MAP` remains exactly the same eight reviewed source types; no category widening occurred.
- Confirmed the existing evidence fields (`title`, `vendor`, `tags`, `url`), IP/collaboration patterns, and canonical URL pathname inspection are unchanged.
- Confirmed mapped products retain their category and become `reviewable`, while unmapped products remain `needs-input` with observations.
- Confirmed unresolved generic evidence is always fail-closed, including when IP signals are also present.
- Confirmed only the two requested implementation/test files were staged and committed; unrelated modified and untracked user files were preserved.

## Concerns

None. Git emitted LF-to-CRLF working-copy warnings during diff/staging operations, but `git diff --check` passed and no whitespace errors were reported.
