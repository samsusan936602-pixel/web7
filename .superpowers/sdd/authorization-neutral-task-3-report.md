# Authorization-neutral Task 3 report

## Status

Complete. Implemented and committed validation for reviewed `rightsBasis: "unverified"` manifest images while preserving the existing authorized-image fixture shape and exact rights-reference validation.

## Commit

`7aaa5efd50e9c400f3503a142baa20075a05292c feat: validate reviewed unverified product images`

Only these files were staged and committed:

- `scripts/catalog/crawler/review.mjs`
- `scripts/catalog/crawler/review.test.mjs`

The report itself is intentionally left outside that exact scoped commit.

## Implementation

- Requires canonical exact product-page image evidence for every reviewable image before evaluating its rights basis.
- Accepts `unverified` images without rights evidence only when `visualReview` is `passed`, `semanticMatch` is `exact-product`, `watermark` is `false`, and nonempty `reviewer`, parseable `reviewedAt`, and nonempty `reviewReason` are present.
- Rejects rights evidence for an image that claims `rightsBasis: "unverified"` as contradictory authorization evidence.
- Limits authorized rights claims to `supplier-authorized`, `manufacturer-authorized`, `licensed-library`, and `merchant-owned`.
- Preserves the authorized-image requirement for exact matching basis and a canonical rights reference distinct from both the image URL and product URL.
- Compares rights-evidence URL coverage only with images claiming an authorized basis, while still rejecting duplicate, missing, or extra rights-evidence URLs.

## TDD RED

Command:

```powershell
node --test scripts/catalog/crawler/review.test.mjs
```

Exit code: `1`

Exact output:

```text
✔ binds reviewable candidate source type and adapter to the reviewed policy snapshot (25.4912ms)
✔ rejects policy accessors without invoking them (1.7267ms)
✔ recursively preflights review records before reading candidate accessors or hooks (4.004ms)
✔ approval validation rejects a different source-policy snapshot (8.8239ms)
✔ requires nonempty exact complete variant and specification evidence (6.2595ms)
✔ requires persisted product image and evidence URLs to already be canonical hrefs (4.7778ms)
✔ requires independent canonical rights references bound to every image (2.3948ms)
✔ rejects inherited candidate fields and duplicate or extra image evidence (9.059ms)
✖ accepts reviewed unverified images without authorization evidence (2.3634ms)
✖ requires complete passed review metadata for unverified images (3.8569ms)
✖ rejects contradictory authorization evidence on unverified images (1.7857ms)
✔ fails incomplete, mismatched, unsupported, rights-free, and archive reviewable evidence closed (6.5856ms)
✔ builds a deterministic JSON-compatible manifest with evidence, reasons, and changes (9.8997ms)
✔ rejects malformed records instead of hiding invalid status or evidence (13.1684ms)
✔ accepts only explicitly included reviewable revisions bound to this manifest and source (8.4832ms)
✔ rejects missing, unknown, duplicate, blocked, needs-input, and stale revisions (24.2776ms)
✔ rejects modified manifests, candidates, wrong sources, and malformed approval signatures/shapes (22.3947ms)
✔ rejects candidate content or evidence presented under another artifact revision (2.4154ms)
✔ change summaries distinguish absent, null, addition, removal, and replacement (3.0239ms)
✔ rejects fabricated or cross-identity previous candidate artifacts (7.3379ms)
✔ approval rejects self-consistent manifests with malformed or duplicate normalized records and summaries (11.5753ms)
✔ uses locale-independent Unicode code-unit ordering in hashed collections (0.7737ms)
✔ manifest identity is reproducible from its canonical payload (3.5564ms)
ℹ tests 23
ℹ suites 0
ℹ pass 20
ℹ fail 3
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 337.1104

✖ failing tests:

test at scripts\catalog\crawler\review.test.mjs:166:1
✖ accepts reviewed unverified images without authorization evidence (2.3634ms)
  Error: candidate image URL and evidence sets contain duplicates or extras
      at assertSourceBackedCandidate (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:155:11)
      at normalizeRecord (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:194:3)
      at file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:215:46
      at Array.map (<anonymous>)
      at buildReviewManifest (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:215:30)
      at buildReviewManifest (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:9:59)
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:167:20)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)

test at scripts\catalog\crawler\review.test.mjs:172:1
✖ requires complete passed review metadata for unverified images (3.8569ms)
  AssertionError [ERR_ASSERTION]: missing semantic match
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:188:12)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: Error: candidate image URL and evidence sets contain duplicates or extras
        at assertSourceBackedCandidate (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:155:11)
        at normalizeRecord (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:194:3)
        at file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:215:46
        at Array.map (<anonymous>)
        at buildReviewManifest (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:215:30)
        at buildReviewManifest (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:9:59)
        at file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:188:25
        at getActual (node:assert:611:5)
        at strict.throws (node:assert:759:24)
        at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:188:12),
    expected: /semantic|visual review/i,
    operator: 'throws',
    diff: 'simple'
  }

test at scripts\catalog\crawler\review.test.mjs:192:1
✖ rejects contradictory authorization evidence on unverified images (1.7857ms)
  AssertionError [ERR_ASSERTION]: The input did not match the regular expression /contradictory|authorization|unverified/i. Input:

  'Error: image reuse rights basis lacks explicit evidence'

      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:10)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: Error: image reuse rights basis lacks explicit evidence
        at assertSourceBackedCandidate (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:166:13)
        at normalizeRecord (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:194:3)
        at file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:215:46
        at Array.map (<anonymous>)
        at buildReviewManifest (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.mjs:215:30)
        at buildReviewManifest (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:9:59)
        at file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:23
        at getActual (node:assert:611:5)
        at strict.throws (node:assert:759:24)
        at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:10),
    expected: /contradictory|authorization|unverified/i,
    operator: 'throws',
    diff: 'simple'
  }
```

The failures were caused by the missing authorization-neutral manifest behavior: the existing validator required the rights-evidence URL set to equal the full image URL set, did not validate the expanded review fields, and treated contradictory evidence as a generic missing-rights mismatch.

Before production edits, one proposed `reviewedAt` case was removed because Task 2 and the binding brief require a parseable date, not canonical-ISO equality. Missing `reviewedAt` remains covered.

## GREEN

Command:

```powershell
node --test scripts/catalog/crawler/review.test.mjs scripts/catalog/crawler/cli.test.mjs
```

Exit code: `0`

Exact output:

```text
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (10.5224ms)
✔ manifest cannot crawl, approve, or import (0.8561ms)
✔ import requires an explicit approval path (1.4428ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (0.6898ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (0.902ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.7921ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (3.4559ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (4.3128ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (25.2136ms)
✔ candidate builder keeps pending or low-resolution media out of review (2.8768ms)
✔ offline crawl resumes idempotently and records a per-product failure (3.6299ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (48.747ms)
▶ a later media failure retains shared or replaced files and writes immutable partial evidence
  ✔ concurrent-adoption (47.7584ms)
  ✔ replacement (18.9648ms)
✔ a later media failure retains shared or replaced files and writes immutable partial evidence (68.1423ms)
✔ a successful retry deterministically supersedes its immutable partial revision (95.8262ms)
✔ candidate builder rejects a non-canonical source retrieval timestamp (1.9443ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (2968.1368ms)
✔ binds reviewable candidate source type and adapter to the reviewed policy snapshot (48.1197ms)
✔ rejects policy accessors without invoking them (2.956ms)
✔ recursively preflights review records before reading candidate accessors or hooks (11.7829ms)
✔ approval validation rejects a different source-policy snapshot (18.6701ms)
✔ requires nonempty exact complete variant and specification evidence (10.4736ms)
✔ requires persisted product image and evidence URLs to already be canonical hrefs (7.4328ms)
✔ requires independent canonical rights references bound to every image (2.4693ms)
✔ rejects inherited candidate fields and duplicate or extra image evidence (34.2216ms)
✔ accepts reviewed unverified images without authorization evidence (10.606ms)
✔ requires complete passed review metadata for unverified images (62.1599ms)
✔ rejects contradictory authorization evidence on unverified images (4.4182ms)
✔ fails incomplete, mismatched, unsupported, rights-free, and archive reviewable evidence closed (16.5187ms)
✔ builds a deterministic JSON-compatible manifest with evidence, reasons, and changes (30.7884ms)
✔ rejects malformed records instead of hiding invalid status or evidence (43.0159ms)
✔ accepts only explicitly included reviewable revisions bound to this manifest and source (17.427ms)
✔ rejects missing, unknown, duplicate, blocked, needs-input, and stale revisions (59.3366ms)
✔ rejects modified manifests, candidates, wrong sources, and malformed approval signatures/shapes (98.9787ms)
✔ rejects candidate content or evidence presented under another artifact revision (7.6509ms)
✔ change summaries distinguish absent, null, addition, removal, and replacement (11.0308ms)
✔ rejects fabricated or cross-identity previous candidate artifacts (18.497ms)
✔ approval rejects self-consistent manifests with malformed or duplicate normalized records and summaries (48.5136ms)
✔ uses locale-independent Unicode code-unit ordering in hashed collections (2.5724ms)
✔ manifest identity is reproducible from its canonical payload (9.6535ms)
ℹ tests 41
ℹ suites 0
ℹ pass 41
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 4823.0074
```

Focused GREEN also passed: `node --test scripts/catalog/crawler/review.test.mjs` reported 23 tests, 23 passed, 0 failed.

## Diff and scope verification

`git diff --check -- scripts/catalog/crawler/review.mjs scripts/catalog/crawler/review.test.mjs` exited `0`. Git emitted only the existing line-ending warning that LF would be replaced by CRLF when Git next touches the two files; it reported no whitespace errors.

Immediately before commit, `git diff --cached --name-only` listed exactly:

```text
scripts/catalog/crawler/review.mjs
scripts/catalog/crawler/review.test.mjs
```

All unrelated modified and untracked user files were preserved. No crawl, Shopify operation, import, publication, deployment, guessed ID, or invented product fact was performed.

## Self-review

- Unverified image provenance cannot bypass validation: exact image evidence matching both the canonical product URL and source image URL is checked before the `rightsBasis` branch.
- Unverified authorization cannot be fabricated: any rights record for that image URL is rejected, and switching the claim to an authorized basis without restoring exact rights evidence fails closed.
- Review metadata is mandatory only for unverified images. The existing authorized fixture remains unchanged and passes.
- Authorized rights validation was not weakened: the basis must be in the authorized set, the evidence basis and image URL must match exactly, and `referenceUrl` must be a distinct canonical URL rather than the image or product URL.
- Missing and extra rights evidence remains fail-closed for authorized images, including mixed authorized/unverified image sets.
- Approval regression coverage remains intact for needs-input, blocked, stale, unknown, duplicate, modified, and cross-source/cross-artifact revisions.

## Concerns

None. The worktree still contains pre-existing unrelated modified and untracked files, all preserved and excluded from the Task 3 commit.

## P1 follow-up: canonical review timestamp

Review found that `Number.isFinite(Date.parse(image.reviewedAt))` accepted parseable but noncanonical timestamps and numeric values. The fix requires `reviewedAt` to be an own string property whose finite parsed value round-trips exactly through `new Date(parsed).toISOString()`.

### Follow-up RED

Command:

```powershell
node --test scripts/catalog/crawler/review.test.mjs
```

Exit code: `1`

Exact decisive RED output (after splitting the cases so every requested defect is independently visible):

```text
✔ binds reviewable candidate source type and adapter to the reviewed policy snapshot (53.8263ms)
✔ rejects policy accessors without invoking them (3.0612ms)
✔ recursively preflights review records before reading candidate accessors or hooks (9.3169ms)
✔ approval validation rejects a different source-policy snapshot (9.897ms)
✔ requires nonempty exact complete variant and specification evidence (11.3466ms)
✔ requires persisted product image and evidence URLs to already be canonical hrefs (8.0049ms)
✔ requires independent canonical rights references bound to every image (3.6249ms)
✔ rejects inherited candidate fields and duplicate or extra image evidence (14.0482ms)
✔ accepts reviewed unverified images without authorization evidence (5.3938ms)
✔ requires complete passed review metadata for unverified images (27.7212ms)
✖ rejects date-only reviewed timestamp (6.1013ms)
✖ rejects offset reviewed timestamp (3.8804ms)
✖ rejects locale reviewed timestamp (4.0672ms)
✖ rejects numeric zero reviewed timestamp (3.5908ms)
✖ rejects numeric year reviewed timestamp (9.8469ms)
✔ rejects contradictory authorization evidence on unverified images (4.7528ms)
✔ fails incomplete, mismatched, unsupported, rights-free, and archive reviewable evidence closed (15.412ms)
✔ builds a deterministic JSON-compatible manifest with evidence, reasons, and changes (13.7052ms)
✔ rejects malformed records instead of hiding invalid status or evidence (25.385ms)
✔ accepts only explicitly included reviewable revisions bound to this manifest and source (10.7794ms)
✔ rejects missing, unknown, duplicate, blocked, needs-input, and stale revisions (31.0803ms)
✔ rejects modified manifests, candidates, wrong sources, and malformed approval signatures/shapes (47.1111ms)
✔ rejects candidate content or evidence presented under another artifact revision (4.8924ms)
✔ change summaries distinguish absent, null, addition, removal, and replacement (7.5735ms)
✔ rejects fabricated or cross-identity previous candidate artifacts (12.8606ms)
✔ approval rejects self-consistent manifests with malformed or duplicate normalized records and summaries (28.5038ms)
✔ uses locale-independent Unicode code-unit ordering in hashed collections (1.1565ms)
✔ manifest identity is reproducible from its canonical payload (4.6676ms)
ℹ tests 28
ℹ suites 0
ℹ pass 23
ℹ fail 5
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 658.1417

✖ failing tests:

test at scripts\catalog\crawler\review.test.mjs:198:3
✖ rejects date-only reviewed timestamp (6.1013ms)
  AssertionError [ERR_ASSERTION]: Missing expected exception.
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:12)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: /canonical|date|timestamp|reviewed/i,
    operator: 'throws',
    diff: 'simple'
  }

test at scripts\catalog\crawler\review.test.mjs:198:3
✖ rejects offset reviewed timestamp (3.8804ms)
  AssertionError [ERR_ASSERTION]: Missing expected exception.
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:12)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: /canonical|date|timestamp|reviewed/i,
    operator: 'throws',
    diff: 'simple'
  }

test at scripts\catalog\crawler\review.test.mjs:198:3
✖ rejects locale reviewed timestamp (4.0672ms)
  AssertionError [ERR_ASSERTION]: Missing expected exception.
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:12)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: /canonical|date|timestamp|reviewed/i,
    operator: 'throws',
    diff: 'simple'
  }

test at scripts\catalog\crawler\review.test.mjs:198:3
✖ rejects numeric zero reviewed timestamp (3.5908ms)
  AssertionError [ERR_ASSERTION]: Missing expected exception.
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:12)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: /canonical|date|timestamp|reviewed/i,
    operator: 'throws',
    diff: 'simple'
  }

test at scripts\catalog\crawler\review.test.mjs:198:3
✖ rejects numeric year reviewed timestamp (9.8469ms)
  AssertionError [ERR_ASSERTION]: Missing expected exception.
      at TestContext.<anonymous> (file:///D:/codex-project/web7/.worktrees/slow-paper-crawler/scripts/catalog/crawler/review.test.mjs:202:12)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1306:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:897:18)
      at Test.postRun (node:internal/test_runner/test:1447:19)
      at Test.run (node:internal/test_runner/test:1372:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:897:7) {
    generatedMessage: false,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: /canonical|date|timestamp|reviewed/i,
    operator: 'throws',
    diff: 'simple'
  }
```

### Follow-up GREEN

Focused command `node --test scripts/catalog/crawler/review.test.mjs` exited `0`: 28 tests, 28 passed, 0 failed.

Compatibility command:

```powershell
node --test scripts/catalog/crawler/review.test.mjs scripts/catalog/crawler/cli.test.mjs
```

Exit code: `0`

Exact output:

```text
✔ crawl invokes only the crawl pipeline and prints a deterministic summary (5.8095ms)
✔ manifest cannot crawl, approve, or import (1.5166ms)
✔ import requires an explicit approval path (2.0613ms)
✔ dry-run is passed to importer and the CLI performs no other production writes (1.1812ms)
✔ unknown commands, sources, flags, duplicates, and shell-like positional text fail closed (1.5061ms)
✔ pipeline failures have deterministic nonzero status and sanitized one-line output (0.6943ms)
✔ offline crawl runs discovery, parse, eligible media, revisions, checkpoint, and manifest without importing (3.107ms)
✔ real candidate builder retains source facts and fails absent specifications and media closed (5.7319ms)
✔ candidate builder retains reviewed unverified image provenance without fabricating rights evidence (1.6722ms)
✔ candidate builder keeps pending or low-resolution media out of review (2.8406ms)
✔ offline crawl resumes idempotently and records a per-product failure (1.8588ms)
✔ unsafe candidate identities fail before media contact or filesystem creation (52.8109ms)
▶ a later media failure retains shared or replaced files and writes immutable partial evidence
  ✔ concurrent-adoption (23.1139ms)
  ✔ replacement (17.8127ms)
✔ a later media failure retains shared or replaced files and writes immutable partial evidence (47.1656ms)
✔ a successful retry deterministically supersedes its immutable partial revision (115.7096ms)
✔ candidate builder rejects a non-canonical source retrieval timestamp (2.2231ms)
✔ default import wiring dry-runs a valid approval with actual validators and writes zero temp production bytes (3830.7965ms)
✔ binds reviewable candidate source type and adapter to the reviewed policy snapshot (62.2875ms)
✔ rejects policy accessors without invoking them (3.7744ms)
✔ recursively preflights review records before reading candidate accessors or hooks (10.7242ms)
✔ approval validation rejects a different source-policy snapshot (16.1625ms)
✔ requires nonempty exact complete variant and specification evidence (14.7221ms)
✔ requires persisted product image and evidence URLs to already be canonical hrefs (9.6769ms)
✔ requires independent canonical rights references bound to every image (3.3631ms)
✔ rejects inherited candidate fields and duplicate or extra image evidence (16.1134ms)
✔ accepts reviewed unverified images without authorization evidence (6.5907ms)
✔ requires complete passed review metadata for unverified images (31.2163ms)
✔ rejects date-only reviewed timestamp (3.8984ms)
✔ rejects offset reviewed timestamp (4.482ms)
✔ rejects locale reviewed timestamp (2.8936ms)
✔ rejects numeric zero reviewed timestamp (2.8759ms)
✔ rejects numeric year reviewed timestamp (3.2846ms)
✔ rejects contradictory authorization evidence on unverified images (2.9217ms)
✔ fails incomplete, mismatched, unsupported, rights-free, and archive reviewable evidence closed (18.2717ms)
✔ builds a deterministic JSON-compatible manifest with evidence, reasons, and changes (24.4157ms)
✔ rejects malformed records instead of hiding invalid status or evidence (34.1687ms)
✔ accepts only explicitly included reviewable revisions bound to this manifest and source (16.6529ms)
✔ rejects missing, unknown, duplicate, blocked, needs-input, and stale revisions (57.4977ms)
✔ rejects modified manifests, candidates, wrong sources, and malformed approval signatures/shapes (87.009ms)
✔ rejects candidate content or evidence presented under another artifact revision (5.1715ms)
✔ change summaries distinguish absent, null, addition, removal, and replacement (10.9856ms)
✔ rejects fabricated or cross-identity previous candidate artifacts (12.7179ms)
✔ approval rejects self-consistent manifests with malformed or duplicate normalized records and summaries (41.5617ms)
✔ uses locale-independent Unicode code-unit ordering in hashed collections (2.4606ms)
✔ manifest identity is reproducible from its canonical payload (5.404ms)
ℹ tests 46
ℹ suites 0
ℹ pass 46
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 5321.4198
```

### Follow-up self-review and concerns

- Canonical timestamp validation is contained inside the `rightsBasis === "unverified"` branch, so authorized image fixtures still require no review metadata.
- Missing and non-string values fail before ISO conversion; finite parsed strings must equal their UTC millisecond-precision ISO serialization exactly.
- Date-only, offset-form, locale-form, numeric zero, and numeric year inputs are all rejected by independent regression tests.
- Existing visual review, semantic match, watermark, reviewer, reason, provenance, contradictory evidence, and authorized rights-reference checks are unchanged.
- `git diff --check -- scripts/catalog/crawler/review.mjs scripts/catalog/crawler/review.test.mjs` exited `0`; only LF-to-CRLF warnings were emitted.
- No new concerns. Pre-existing unrelated worktree changes remain preserved.

Follow-up commit: `be5fd3fa2b0a08a9572cccb1b146642b31c307d7 fix: require canonical image review timestamps`.
