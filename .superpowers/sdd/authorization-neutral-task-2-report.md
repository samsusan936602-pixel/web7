# Authorization-neutral product images — Task 2 report

## Status

Implemented and committed Task 2 from base `318171da8f9489d2b0cc76b2e027f6d86cedcc9e`.

Commit: `c77eefc feat: collect authorization neutral image evidence`

## Files committed

- `scripts/catalog/crawler/cli.test.mjs`
- `scripts/catalog/crawler/cli.mjs`
- `scripts/catalog/crawler/adapters/ferris-wheel-press.mjs`

No unrelated modified or untracked files were staged or committed. This report was deliberately written after the scoped commit and is not part of it.

## TDD RED

Tests were edited before any production file.

Command (exit code 1):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs
```

Exact output:

```text
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (5.6234ms)
✔ manifest cannot crawl, approve, or import (0.6669ms)
✔ import requires an explicit approval path (0.9748ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.613ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (0.8165ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.5972ms)
✖ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (5.4973ms)
✖ real candidate builder retains source facts and fails absent specifications and media closed (3.3278ms)
✖ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (3.7225ms)
✖ candidate builder keeps pending or low-resolution media out of review (1.5328ms)
✔ offline crawl resumes idempotently and records a per-product failure (2.141ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (2812.0612ms)
ℹ tests 12
ℹ suites 0
ℹ pass 8
ℹ fail 4
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4211.964

✖ failing tests:

test at scripts\catalog\crawler\cli.test.mjs:75:1
✖ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (5.4973ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected

    [
  -   'media:licensed',
      'media:own'
    ]

test at scripts\catalog\crawler\cli.test.mjs:102:1
✖ real candidate builder retains source facts and fails absent specifications and media closed (3.3278ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

  true !== false

test at scripts\catalog\crawler\cli.test.mjs:170:1
✖ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (3.7225ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  + actual - expected

  + 'needs-input'
  - 'reviewable'

test at scripts\catalog\crawler\cli.test.mjs:183:1
✖ candidate builder keeps pending or low-resolution media out of review (1.5328ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:

  false !== true
```

The failures were expected and demonstrated the four missing behaviors: status-independent media collection, no fabricated missing-rights reason for absent/unverified media, acceptance of reviewed unverified media, and explicit image-review failure for pending/blocked media.

## Implementation

- `orchestrateCrawl` now downloads images only when the parsed product has `mediaEligible: true`, preserving exact product/image URL bindings.
- `parseFerrisWheelPressProduct` sets `mediaEligible` only for a mapped category, resolved generic evidence and identity, and at least one source image. Licensed/collaboration observations do not participate in that decision.
- Candidate construction preserves exact image evidence, omits rights evidence for `unverified`, requires passed exact-product/no-watermark review metadata, and rejects unsupported or falsely verified rights claims.
- The default downloader remains sequential, waits the configured source delay before each image request, uses the bounded `downloadCandidateImage`, stores media below the candidate revisions directory, normalizes the path, records pending/unverified review state, and removes `mime` when adding `mimeType`.
- Media whose downloader status is `blocked` cannot become reviewable even if review metadata later says passed.

## TDD GREEN and final verification

Command (exit code 0):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
```

Exact final output:

```text
✔ parses the sanitized current public HTML shape and records licensed IP observations (45.3615ms)
✔ maps only the eight reviewed Ferris Wheel Press source types (3.3036ms)
✔ preserves generic supplier evidence without inventing specifications (20.6504ms)
✔ leaves an unreviewed source type in needs-input (5.7606ms)
✔ fails closed when generic evidence is conflicting or truncated (2.0657ms)
✔ records named IP and collaboration signals as non-blocking observations (1.0176ms)
✔ keeps licensed IP crawlable and records non-blocking observations (10.1824ms)
✔ keeps conflicting evidence fail-closed when the title also has an IP signal (1.7339ms)
✔ records vendor-only and tag-only collaboration evidence end to end (4.4616ms)
✔ matches IP only in the canonical product pathname, never query or fragment text (0.8149ms)
✔ keeps an invalid or partial source option matrix in needs-input (2.3574ms)
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (5.4341ms)
✔ manifest cannot crawl, approve, or import (1.6243ms)
✔ import requires an explicit approval path (1.8066ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.9179ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (2.9339ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.9702ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (2.7998ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (3.0194ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (1.9695ms)
✔ candidate builder keeps pending or low-resolution media out of review (2.4997ms)
✔ offline crawl resumes idempotently and records a per-product failure (5.016ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (3586.4639ms)
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4866.2991
```

Scoped whitespace verification also exited 0:

```powershell
git diff --check -- scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.mjs
```

Git printed only its existing LF-to-CRLF working-copy notices; it reported no whitespace errors.

## Self-review

- Confirmed `mediaEligible` is on the parsed adapter result and the public `classifyFerrisProduct` return API is unchanged.
- Confirmed eligibility requires mapped category, resolved generic evidence, title/product identity, and a non-empty source image list.
- Confirmed reviewed unverified media emits exact `image` evidence, no `rights` evidence, and no missing-rights reason.
- Confirmed pending review and low-resolution (`status: "blocked"`) media remain `needs-input` with `missing-source-image-review-evidence`.
- Confirmed authorized rights evidence is emitted only for a canonical reference URL distinct from both the source image and product URL.
- Confirmed normalized downloads contain `mimeType` but not `mime`.
- Confirmed the scoped staged diff contained exactly the three Task 2 files.
- Confirmed no live crawl, Shopify call, import, publication, deployment, or other external mutation was performed.

## Concerns

None.

## Review-finding fixes

Follow-up commit: `f959a0764eeaf7414da629457d11426cd801ca12 fix: secure candidate media acquisition`

### Findings addressed

1. Exported `assertSafeCandidateIdentity` from `candidate-store.mjs` and reused it in both candidate-store reads/writes and crawl orchestration before any media callback or candidate path construction. The canonical rule now also rejects trailing dot/space identifiers and Windows reserved device names. Regression coverage includes traversal, absolute, separator-containing, reserved, and trailing-dot unsafe IDs and verifies zero media calls and an empty filesystem sandbox.
2. Added an explicit `{ media, cleanup }` acquisition contract. Orchestration runs registered cleanup callbacks in reverse order after any failure before revision publication. `downloadCandidateImage` now reports whether its content-addressed winner was newly linked; the default downloader registers cleanup only for `created: true`, so pre-existing/shared winners are not deleted. The regression proves a second-image failure removes the newly acquired first image while preserving a pre-existing winner and an unrelated user file.

### Follow-up TDD RED

Command (exit code 1):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/media.test.mjs
```

Exact output:

```text
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (9.8412ms)
✔ manifest cannot crawl, approve, or import (0.851ms)
✔ import requires an explicit approval path (1.3212ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.8595ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (1.255ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (1.0763ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (6.8955ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (3.61ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (2.228ms)
✔ candidate builder keeps pending or low-resolution media out of review (2.5182ms)
✔ offline crawl resumes idempotently and records a per-product failure (10.7069ms)
✖ unsafe candidate identities fail before media contact or filesystem creation (136.3279ms)
✖ a later media failure cleans only newly acquired files (20.1881ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (5360.0512ms)
✔ rejects product-page and exact-image evidence mismatches before network contact (65.9033ms)
✔ rejects inherited image evidence before network contact (5.4072ms)
✔ preserves decoded original bytes and records sniffed quality evidence (370.759ms)
✔ keeps low-resolution originals as blocked candidate evidence (756.8683ms)
✔ validates DNS before contact and pins the validated address (324.9463ms)
✔ rejects reserved IPv4 and IPv6 DNS answers before contact (97.8665ms)
✔ validates every manual redirect before contacting its target (13.7891ms)
✔ bounds redirect hops (22.6441ms)
✔ timeout aborts stalled headers and stalled bodies and cleans partial files (116.6693ms)
✔ rejects traversal, absolute production destinations, and junction ancestors (318.2523ms)
✔ rejects a candidate root beneath a junction ancestor (167.058ms)
✔ loops on partial writes and verifies the stored temporary bytes (3042.1927ms)
✔ fully decodes corrupt image bytes and cleans them up (50.1207ms)
✔ publishes concurrent identical downloads without replacement (111.8406ms)
✖ reports whether a content-addressed winner was newly published (692.5352ms)
✔ rejects a pre-planted hash-name symlink or junction without touching its target (443.2921ms)
✔ cancels non-success response bodies before rejecting (27.7828ms)
✔ rejects multi-page images and removes candidate residue (181.5521ms)
✔ bounds declared and streamed bytes and cancels overflow (77.131ms)
ℹ tests 33
ℹ suites 0
ℹ pass 30
ℹ fail 3
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 7927.1271

✖ failing tests:

test at scripts\catalog\crawler\cli.test.mjs:217:1
✖ unsafe candidate identities fail before media contact or filesystem creation (136.3279ms)
  AssertionError [ERR_ASSERTION]: ../outside

  1 !== 0

      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:235:12)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: 1,
    expected: 0,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at scripts\catalog\crawler\cli.test.mjs:240:1
✖ a later media failure cleans only newly acquired files (20.1881ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  + actual - expected

    [
  +   'newly-acquired.jpg',
      'shared-winner.jpg',
      'user-notes.txt'
    ]

      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:269:10)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: [ 'newly-acquired.jpg', 'shared-winner.jpg', 'user-notes.txt' ],
    expected: [ 'shared-winner.jpg', 'user-notes.txt' ],
    operator: 'deepStrictEqual',
    diff: 'simple'
  }

test at scripts\catalog\crawler\media.test.mjs:206:1
✖ reports whether a content-addressed winner was newly published (692.5352ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  + actual - expected

  + undefined
  - true

      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/media.test.mjs:210:10)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: true,
    operator: 'strictEqual',
    diff: 'simple'
  }
```

These were the expected failures: unsafe identity reached `downloadMedia`, acquired media was orphaned after the second failure, and the downloader lacked new-vs-existing publication ownership.

### Follow-up GREEN and final verification

Command (exit code 0):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/candidate-store.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
```

Exact output:

```text
✔ parses the sanitized current public HTML shape and records licensed IP observations (71.965ms)
✔ maps only the eight reviewed Ferris Wheel Press source types (2.9302ms)
✔ preserves generic supplier evidence without inventing specifications (31.6324ms)
✔ leaves an unreviewed source type in needs-input (15.0219ms)
✔ fails closed when generic evidence is conflicting or truncated (1.6551ms)
✔ records named IP and collaboration signals as non-blocking observations (0.584ms)
✔ keeps licensed IP crawlable and records non-blocking observations (36.172ms)
✔ keeps conflicting evidence fail-closed when the title also has an IP signal (1.5556ms)
✔ records vendor-only and tag-only collaboration evidence end to end (11.1678ms)
✔ matches IP only in the canonical product pathname, never query or fragment text (2.2418ms)
✔ keeps an invalid or partial source option matrix in needs-input (2.1055ms)
✔ uses canonical JSON for stable content identity without mutating input (723.0569ms)
✔ preserves earlier revisions and idempotently resumes immutable publication (830.178ms)
✔ publishes concurrent identical revisions atomically without temporary residue (382.6658ms)
✔ rejects unsafe identities, non-JSON values, prototype keys, and symlink escape routes (164.8392ms)
✔ never overwrites a pre-planted revision artifact (466.0127ms)
✔ rejects symbols, non-enumerable properties, and accessors during canonicalization (2.5882ms)
✔ selects current deterministically from immutable verified revisions without pointers or locks (1221.2324ms)
✔ falls back to revision hash and uses Unicode code-unit ordering (573.7969ms)
✔ rejects hash-named symlink revision entries without reading or returning outside paths (560.9869ms)
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (8.5203ms)
✔ manifest cannot crawl, approve, or import (0.5186ms)
✔ import requires an explicit approval path (2.4479ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.7778ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (3.1572ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (3.1206ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (3.7764ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (1.9397ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (1.2109ms)
✔ candidate builder keeps pending or low-resolution media out of review (1.051ms)
✔ offline crawl resumes idempotently and records a per-product failure (1.3344ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (59.6145ms)
✔ a later media failure cleans only newly acquired files (15.1273ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (5154.2458ms)
✔ rejects product-page and exact-image evidence mismatches before network contact (72.4968ms)
✔ rejects inherited image evidence before network contact (58.3212ms)
✔ preserves decoded original bytes and records sniffed quality evidence (369.0402ms)
✔ keeps low-resolution originals as blocked candidate evidence (420.8371ms)
✔ validates DNS before contact and pins the validated address (286.3331ms)
✔ rejects reserved IPv4 and IPv6 DNS answers before contact (330.2078ms)
✔ validates every manual redirect before contacting its target (95.998ms)
✔ bounds redirect hops (73.5795ms)
✔ timeout aborts stalled headers and stalled bodies and cleans partial files (215.7469ms)
✔ rejects traversal, absolute production destinations, and junction ancestors (149.786ms)
✔ rejects a candidate root beneath a junction ancestor (75.0262ms)
✔ loops on partial writes and verifies the stored temporary bytes (3194.0332ms)
✔ fully decodes corrupt image bytes and cleans them up (42.8882ms)
✔ publishes concurrent identical downloads without replacement (103.2079ms)
✔ reports whether a content-addressed winner was newly published (293.0232ms)
✔ rejects a pre-planted hash-name symlink or junction without touching its target (115.2174ms)
✔ cancels non-success response bodies before rejecting (36.2211ms)
✔ rejects multi-page images and removes candidate residue (112.8084ms)
✔ bounds declared and streamed bytes and cancels overflow (64.8814ms)
ℹ tests 53
ℹ suites 0
ℹ pass 53
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 7338.9012
```

Scoped whitespace verification exited 0:

```powershell
git diff --check -- scripts/catalog/crawler/candidate-store.mjs scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/media.mjs scripts/catalog/crawler/media.test.mjs
```

Only Git's existing LF-to-CRLF working-copy notices were printed. Exactly the five listed fix files were staged and committed. No live crawl, Shopify/import/publication/deployment action, or unrelated filesystem mutation was performed.

### Follow-up concerns

None.

## Round-2 review fix: immutable partial evidence

Commit: `2238c2f` (`fix: preserve partial media evidence`)

### Design

Selected design B. Published content-addressed media is never removed during product failure handling. If a later image fails after one or more successful acquisitions, orchestration builds and atomically writes an immutable candidate revision forced to `needs-input` with `media-acquisition-failed`. The revision retains every successful image's exact product/image URLs, candidate path, MIME, dimensions, SHA-256, downloader eligibility, `rightsBasis: "unverified"`, and pending visual/semantic/watermark review. The original image error is then rethrown into the existing checkpoint path, so the original failure text is retained and the URL remains incomplete and retryable.

The stale `created` result field and unconditional cleanup callback contract were removed entirely.

### RED

Both concurrency scenarios were written before the production change. They were separated into independent subtests and verified with partial-artifact publication absent.

Command (exit code 1):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs
```

Exact output:

```text
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (5.6415ms)
✔ manifest cannot crawl, approve, or import (0.415ms)
✔ import requires an explicit approval path (0.6357ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.4428ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (0.5631ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.4226ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (2.1057ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (1.9496ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (47.6442ms)
✔ candidate builder keeps pending or low-resolution media out of review (1.4084ms)
✔ offline crawl resumes idempotently and records a per-product failure (1.1768ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (133.9166ms)
▶ a later media failure retains shared or replaced files and writes immutable partial evidence
  ✖ concurrent-adoption (299.0439ms)
  ✖ replacement (706.2781ms)
✖ a later media failure retains shared or replaced files and writes immutable partial evidence (1007.2725ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (9100.6143ms)
ℹ tests 16
ℹ suites 0
ℹ pass 13
ℹ fail 3
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 12948.3194

✖ failing tests:

test at scripts\catalog\crawler\cli.test.mjs:242:13
✖ concurrent-adoption (299.0439ms)
  AssertionError [ERR_ASSERTION]: concurrent-adoption

  0 !== 1

      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:286:12)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:242:5)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: 0,
    expected: 1,
    operator: 'strictEqual',
    diff: 'simple'
  }

test at scripts\catalog\crawler\cli.test.mjs:242:13
✖ replacement (706.2781ms)
  AssertionError [ERR_ASSERTION]: replacement

  0 !== 1

      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:286:12)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:242:5)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: 0,
    expected: 1,
    operator: 'strictEqual',
    diff: 'simple'
  }
```

The files themselves were retained in both cases, but RED showed that neither retained acquisition had the required immutable revision (`revisions.length` was 0 instead of 1).

### GREEN and final scoped regression

Command (exit code 0):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/candidate-store.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs
git diff --check HEAD^ HEAD -- scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/media.mjs scripts/catalog/crawler/media.test.mjs
```

Exact output:

```text
✔ parses the sanitized current public HTML shape and records licensed IP observations (63.2108ms)
✔ maps only the eight reviewed Ferris Wheel Press source types (2.7568ms)
✔ preserves generic supplier evidence without inventing specifications (19.4184ms)
✔ leaves an unreviewed source type in needs-input (26.9611ms)
✔ fails closed when generic evidence is conflicting or truncated (10.2839ms)
✔ records named IP and collaboration signals as non-blocking observations (1.0162ms)
✔ keeps licensed IP crawlable and records non-blocking observations (38.9071ms)
✔ keeps conflicting evidence fail-closed when the title also has an IP signal (1.4202ms)
✔ records vendor-only and tag-only collaboration evidence end to end (3.3974ms)
✔ matches IP only in the canonical product pathname, never query or fragment text (0.7093ms)
✔ keeps an invalid or partial source option matrix in needs-input (6.4365ms)
✔ uses canonical JSON for stable content identity without mutating input (634.2676ms)
✔ preserves earlier revisions and idempotently resumes immutable publication (538.3991ms)
✔ publishes concurrent identical revisions atomically without temporary residue (130.0228ms)
✔ rejects unsafe identities, non-JSON values, prototype keys, and symlink escape routes (48.1406ms)
✔ never overwrites a pre-planted revision artifact (235.9425ms)
✔ rejects symbols, non-enumerable properties, and accessors during canonicalization (1.8483ms)
✔ selects current deterministically from immutable verified revisions without pointers or locks (427.6955ms)
✔ falls back to revision hash and uses Unicode code-unit ordering (37.4106ms)
✔ rejects hash-named symlink revision entries without reading or returning outside paths (50.8982ms)
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (20.0722ms)
✔ manifest cannot crawl, approve, or import (2.4409ms)
✔ import requires an explicit approval path (0.9316ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.6539ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (0.7223ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.5651ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (3.1328ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (2.902ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (1.4325ms)
✔ candidate builder keeps pending or low-resolution media out of review (1.6979ms)
✔ offline crawl resumes idempotently and records a per-product failure (4.0216ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (53.6874ms)
▶ a later media failure retains shared or replaced files and writes immutable partial evidence
  ✔ concurrent-adoption (14.8868ms)
  ✔ replacement (7.8906ms)
✔ a later media failure retains shared or replaced files and writes immutable partial evidence (24.0255ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (3524.6326ms)
✔ rejects product-page and exact-image evidence mismatches before network contact (105.3075ms)
✔ rejects inherited image evidence before network contact (53.5231ms)
✔ preserves decoded original bytes and records sniffed quality evidence (371.4335ms)
✔ keeps low-resolution originals as blocked candidate evidence (182.5107ms)
✔ validates DNS before contact and pins the validated address (199.1526ms)
✔ rejects reserved IPv4 and IPv6 DNS answers before contact (193.5019ms)
✔ validates every manual redirect before contacting its target (46.3017ms)
✔ bounds redirect hops (26.9616ms)
✔ timeout aborts stalled headers and stalled bodies and cleans partial files (196.9312ms)
✔ rejects traversal, absolute production destinations, and junction ancestors (62.1109ms)
✔ rejects a candidate root beneath a junction ancestor (25.0017ms)
✔ loops on partial writes and verifies the stored temporary bytes (1782.4166ms)
✔ fully decodes corrupt image bytes and cleans them up (50.1785ms)
✔ publishes concurrent identical downloads without replacement (77.6481ms)
✔ rejects a pre-planted hash-name symlink or junction without touching its target (47.3872ms)
✔ cancels non-success response bodies before rejecting (7.8206ms)
✔ rejects multi-page images and removes candidate residue (44.5961ms)
✔ bounds declared and streamed bytes and cancels overflow (79.1542ms)
ℹ tests 54
ℹ suites 0
ℹ pass 54
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5253.3248
```

The scoped committed-diff whitespace check produced no output and exited 0.

### Round-2 self-review

- No production failure path unlinks a published content-addressed winner.
- Concurrently adopted and path-replaced media survive unchanged by crawler failure handling.
- Every successful acquisition retained after a later failure is bound in one immutable forced-`needs-input` revision.
- The revision records exact source/product URLs, dimensions, hash, MIME, unverified rights, and pending review state.
- The original `second image failed` checkpoint text remains intact and `completed` remains empty, preserving retry behavior.
- No live crawl, import, Shopify mutation, publication, or deployment occurred.
- Exactly `cli.mjs`, `cli.test.mjs`, `media.mjs`, and `media.test.mjs` were committed.

### Round-2 concerns

None.

## Final review fix: deterministic partial/retry ordering

Commit: `c6597a2` (`fix: order candidate retry revisions`)

`buildCandidateArtifact` now validates `parsed.source.retrievedAt` as a canonical ISO timestamp (`new Date(Date.parse(value)).toISOString() === value`) and copies that exact value to `sourceRevisionTimestamp`. Because both partial-failure and normal-success revisions use this builder, both paths receive the same validated ordering field without inventing wall-clock time.

### RED

Command (exit code 1):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs
```

Exact output:

```text
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (5.3617ms)
✔ manifest cannot crawl, approve, or import (0.6427ms)
✔ import requires an explicit approval path (0.9808ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.6224ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (0.8379ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.6643ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (2.9862ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (2.1655ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (1.4472ms)
✔ candidate builder keeps pending or low-resolution media out of review (1.1282ms)
✔ offline crawl resumes idempotently and records a per-product failure (3.3719ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (44.0699ms)
▶ a later media failure retains shared or replaced files and writes immutable partial evidence
  ✔ concurrent-adoption (39.5398ms)
  ✔ replacement (9.537ms)
✔ a later media failure retains shared or replaced files and writes immutable partial evidence (50.9303ms)
✖ a successful retry deterministically supersedes its immutable partial revision (118.7417ms)
✖ candidate builder rejects a non-canonical source retrieval timestamp (2.3201ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (3166.7825ms)
ℹ tests 18
ℹ suites 0
ℹ pass 16
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4694.9257

✖ failing tests:

test at scripts\catalog\crawler\cli.test.mjs:295:1
✖ a successful retry deterministically supersedes its immutable partial revision (118.7417ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  + actual - expected

  + undefined
  - '2026-07-14T00:00:00.000Z'

      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:327:10)
      at async Test.run (node:internal/test_runner/test:1313:7)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: '2026-07-14T00:00:00.000Z',
    operator: 'strictEqual',
    diff: 'simple'
  }

test at scripts\catalog\crawler\cli.test.mjs:336:1
✖ candidate builder rejects a non-canonical source retrieval timestamp (2.3201ms)
  AssertionError [ERR_ASSERTION]: Missing expected exception.
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/cli.test.mjs:339:10)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: /canonical.*timestamp/i,
    operator: 'throws',
    diff: 'simple'
  }
```

The real candidate-store retry regression wrote and read the partial revision before retrying. RED proved the partial artifact lacked `sourceRevisionTimestamp`; the separate validation regression proved a date-only, non-canonical timestamp was accepted.

### Focused GREEN

Command (exit code 0):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs
```

Exact output:

```text
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (6.3402ms)
✔ manifest cannot crawl, approve, or import (3.7713ms)
✔ import requires an explicit approval path (1.2146ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.7268ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (0.9576ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.6779ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (2.7052ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (4.0883ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (10.0763ms)
✔ candidate builder keeps pending or low-resolution media out of review (1.906ms)
✔ offline crawl resumes idempotently and records a per-product failure (1.5285ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (47.4984ms)
▶ a later media failure retains shared or replaced files and writes immutable partial evidence
  ✔ concurrent-adoption (23.2125ms)
  ✔ replacement (24.831ms)
✔ a later media failure retains shared or replaced files and writes immutable partial evidence (51.1467ms)
✔ a successful retry deterministically supersedes its immutable partial revision (97.9418ms)
✔ candidate builder rejects a non-canonical source retrieval timestamp (1.5316ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (3232.0737ms)
ℹ tests 18
ℹ suites 0
ℹ pass 18
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4936.4424
```

### Full scoped GREEN and review compatibility

Command (exit code 0):

```powershell
node --test scripts/catalog/crawler/cli.test.mjs scripts/catalog/crawler/media.test.mjs scripts/catalog/crawler/candidate-store.test.mjs scripts/catalog/crawler/adapters/ferris-wheel-press.test.mjs scripts/catalog/crawler/review.test.mjs
git diff --check -- scripts/catalog/crawler/cli.mjs scripts/catalog/crawler/cli.test.mjs
```

Exact output:

```text
✔ parses the sanitized current public HTML shape and records licensed IP observations (46.5202ms)
✔ maps only the eight reviewed Ferris Wheel Press source types (16.3481ms)
✔ preserves generic supplier evidence without inventing specifications (31.0178ms)
✔ leaves an unreviewed source type in needs-input (6.5878ms)
✔ fails closed when generic evidence is conflicting or truncated (8.0813ms)
✔ records named IP and collaboration signals as non-blocking observations (0.9975ms)
✔ keeps licensed IP crawlable and records non-blocking observations (11.4272ms)
✔ keeps conflicting evidence fail-closed when the title also has an IP signal (2.4199ms)
✔ records vendor-only and tag-only collaboration evidence end to end (4.6216ms)
✔ matches IP only in the canonical product pathname, never query or fragment text (0.6023ms)
✔ keeps an invalid or partial source option matrix in needs-input (1.8445ms)
✔ uses canonical JSON for stable content identity without mutating input (154.8787ms)
✔ preserves earlier revisions and idempotently resumes immutable publication (1015.9868ms)
✔ publishes concurrent identical revisions atomically without temporary residue (82.2136ms)
✔ rejects unsafe identities, non-JSON values, prototype keys, and symlink escape routes (61.0174ms)
✔ never overwrites a pre-planted revision artifact (79.8927ms)
✔ rejects symbols, non-enumerable properties, and accessors during canonicalization (2.268ms)
✔ selects current deterministically from immutable verified revisions without pointers or locks (277.5399ms)
✔ falls back to revision hash and uses Unicode code-unit ordering (153.8178ms)
✔ rejects hash-named symlink revision entries without reading or returning outside paths (71.9688ms)
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (4.4675ms)
✔ manifest cannot crawl, approve, or import (0.4723ms)
✔ import requires an explicit approval path (0.8115ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.4754ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (0.6087ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.5287ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (2.5193ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (4.0309ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (1.3765ms)
✔ candidate builder keeps pending or low-resolution media out of review (1.1594ms)
✔ offline crawl resumes idempotently and records a per-product failure (1.108ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (32.4192ms)
▶ a later media failure retains shared or replaced files and writes immutable partial evidence
  ✔ concurrent-adoption (33.6859ms)
  ✔ replacement (10.2943ms)
✔ a later media failure retains shared or replaced files and writes immutable partial evidence (45.2713ms)
✔ a successful retry deterministically supersedes its immutable partial revision (140.2175ms)
✔ candidate builder rejects a non-canonical source retrieval timestamp (1.4121ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (3177.9057ms)
✔ rejects product-page and exact-image evidence mismatches before network contact (43.6148ms)
✔ rejects inherited image evidence before network contact (41.2501ms)
✔ preserves decoded original bytes and records sniffed quality evidence (368.6557ms)
✔ keeps low-resolution originals as blocked candidate evidence (116.2365ms)
✔ validates DNS before contact and pins the validated address (84.0159ms)
✔ rejects reserved IPv4 and IPv6 DNS answers before contact (55.5995ms)
✔ validates every manual redirect before contacting its target (38.8598ms)
✔ bounds redirect hops (18.5196ms)
✔ timeout aborts stalled headers and stalled bodies and cleans partial files (70.6414ms)
✔ rejects traversal, absolute production destinations, and junction ancestors (26.6939ms)
✔ rejects a candidate root beneath a junction ancestor (18.6398ms)
✔ loops on partial writes and verifies the stored temporary bytes (977.4624ms)
✔ fully decodes corrupt image bytes and cleans them up (72.557ms)
✔ publishes concurrent identical downloads without replacement (106.9137ms)
✔ rejects a pre-planted hash-name symlink or junction without touching its target (142.6686ms)
✔ cancels non-success response bodies before rejecting (31.0283ms)
✔ rejects multi-page images and removes candidate residue (37.8296ms)
✔ bounds declared and streamed bytes and cancels overflow (19.3271ms)
✔ binds reviewable candidate source type and adapter to the reviewed policy snapshot (110.9799ms)
✔ rejects policy accessors without invoking them (3.6379ms)
✔ recursively preflights review records before reading candidate accessors or hooks (11.419ms)
✔ approval validation rejects a different source-policy snapshot (16.1401ms)
✔ requires nonempty exact complete variant and specification evidence (11.2846ms)
✔ requires persisted product image and evidence URLs to already be canonical hrefs (9.9856ms)
✔ requires independent canonical rights references bound to every image (3.3604ms)
✔ rejects inherited candidate fields and duplicate or extra image evidence (20.7225ms)
✔ fails incomplete, mismatched, unsupported, rights-free, and archive reviewable evidence closed (16.6488ms)
✔ builds a deterministic JSON-compatible manifest with evidence, reasons, and changes (43.7481ms)
✔ rejects malformed records instead of hiding invalid status or evidence (34.2957ms)
✔ accepts only explicitly included reviewable revisions bound to this manifest and source (13.9925ms)
✔ rejects missing, unknown, duplicate, blocked, needs-input, and stale revisions (126.7851ms)
✔ rejects modified manifests, candidates, wrong sources, and malformed approval signatures/shapes (78.8621ms)
✔ rejects candidate content or evidence presented under another artifact revision (5.5155ms)
✔ change summaries distinguish absent, null, addition, removal, and replacement (4.2811ms)
✔ rejects fabricated or cross-identity previous candidate artifacts (9.7515ms)
✔ approval rejects self-consistent manifests with malformed or duplicate normalized records and summaries (43.2718ms)
✔ uses locale-independent Unicode code-unit ordering in hashed collections (1.6716ms)
✔ manifest identity is reproducible from its canonical payload (13.0253ms)
ℹ tests 76
ℹ suites 0
ℹ pass 76
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4997.3329
warning: in the working copy of 'scripts/catalog/crawler/cli.mjs', LF will be replaced by CRLF the next time Git touches it
warning: in the working copy of 'scripts/catalog/crawler/cli.test.mjs', LF will be replaced by CRLF the next time Git touches it
```

The warnings are Git's existing working-copy line-ending notices; no whitespace error was reported.

### Final self-review

- Partial failure revision is current immediately after failure.
- Checkpoint remains failed/incomplete, so the URL is retryable.
- A later successful retry with a later canonical source timestamp becomes current deterministically through `readCurrentCandidate`.
- Both partial and normal candidates use the exact parsed source timestamp.
- Missing/non-canonical timestamps fail closed; no wall-clock timestamp is created.
- Review-manifest tests remain compatible (76/76 scoped tests passed).
- No live crawl, import, Shopify mutation, publication, or deployment occurred.
- Exactly `cli.mjs` and `cli.test.mjs` were committed.

### Final concerns

None.
