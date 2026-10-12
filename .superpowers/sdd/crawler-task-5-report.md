# Task 5 report: candidate image acquisition and quality evidence

## Status

Implemented and committed as `9af6bad` (`feat: inspect candidate product images`). The report is intentionally untracked.

## TDD evidence

- RED: `node --test crawler/media.test.mjs` failed with `ERR_MODULE_NOT_FOUND` for the not-yet-created `media.mjs`.
- RED: after adding public-host cases, the focused unsafe-URL test failed because localhost reached image decoding instead of being rejected before fetch.
- GREEN: `node --test crawler/media.test.mjs` passed 7/7 tests with no skips.
- Final GREEN: all Task 1-5 crawler tests passed: 79 tests, 0 failures, 0 skips.

## Files

- `scripts/catalog/crawler/media.mjs`
- `scripts/catalog/crawler/media.test.mjs`
- `scripts/catalog/crawler/fixtures/media/clear-product.jpg`
- `scripts/catalog/crawler/fixtures/media/tiny-product.jpg`

No package or lockfile changes were required because Sharp was already wired.

## Self-review

- Streams into a UUID temporary file created with exclusive access inside a non-symlink candidate root.
- Rejects non-HTTP(S), credentialed, localhost, and private literal-address URLs before fetch.
- Enforces declared and streamed byte limits, cancels overflow, and removes partial files on all failures.
- Uses Sharp metadata to sniff/decode the original raster bytes without transformation or upscaling.
- Preserves response bytes exactly, hashes SHA-256, and names final files by hash and detected format.
- Keeps low-resolution originals as blocked candidate evidence and applies the 1600px longest-edge floor.
- Deduplicates only within the supplied candidate root and does not accept a reviewed/production filename.
- Validates Windows junction/symlink rejection in the test suite.

## Concerns

- Hostname literals and localhost are rejected, but proving that an arbitrary DNS hostname cannot resolve or rebind to a private address would require resolver/transport integration beyond the supplied `fetchImpl` interface. Production callers should enforce public-address resolution in their HTTP transport as defense in depth.
- The function bounds bytes and Sharp input pixels; request timeout behavior remains the responsibility of the injected fetch implementation because the requested interface has no timeout option.

## Rejection follow-up

Corrective commit: `1b63389` (`fix: harden candidate image acquisition`).

### Additional RED evidence

- The rewritten trusted-root/transport suite initially failed all 11 tests because the prior API ignored `candidateRoot`, `resolver`, `transport`, timeout, and writer injection and attempted live DNS through global fetch.
- The candidate-root-beneath-junction test then failed with a missing rejection, proving only the leaf root had been checked.
- The reserved-address test failed for `2001:2::1`, proving the initial IPv6 filter was incomplete.

### Final GREEN and audit evidence

- Focused media suite: 13 passed, 0 failed, 0 skipped.
- Full Task 1-5 crawler suite: 85 passed, 0 failed, 0 skipped.
- `npm audit --omit=dev`: 0 vulnerabilities.
- `git diff --cached --check`: clean before commit.

### Corrective self-review

- Manual bounded redirects resolve and validate every target before transport contact.
- Default Node HTTP(S) transport pins the validated address while retaining the URL Host header and TLS SNI.
- Every DNS A/AAAA answer must be public; private, loopback, link-local, documentation, multicast, and tested reserved ranges fail before transport invocation.
- One AbortSignal and timeout cover resolver wait, response headers, and streamed body reads.
- API now requires a trusted existing `candidateRoot` and a relative destination; lexical ancestors and destination ancestors reject Windows junctions/symlinks and are rechecked before publication.
- Partial writes loop to completion, then the tempfile is independently re-hashed and byte-counted.
- Sharp performs a full bounded raw decode; corrupt metadata-bearing inputs are removed.
- Atomic hard-link publication is no-replace. Concurrent `EEXIST` winners are re-hashed before deduplication and never overwritten.

### Remaining concerns

- The deliberately conservative IPv6 policy accepts global-unicast `2000::/3` except known documentation/benchmark/ORCHID prefixes; valid transition mechanisms outside that range are rejected rather than risk non-public routing.
- Filesystem containment is checked before download and immediately before publication. As with all path-based APIs, preventing a privileged local attacker from mutating ancestors between individual filesystem syscalls would require OS-specific directory-handle APIs not exposed uniformly by Node.

## Final publication-target hardening

Commit: `21d84a6` (`fix: validate candidate publication targets`).

RED evidence:

- A pre-planted hash-name Windows junction reached `hashFile` and failed only with `EISDIR`, proving the publication winner was not explicitly validated as a regular, non-reparse file.
- A 503 response rejected without invoking the response body's cancellation hook.
- A generated two-frame GIF (`metadata.pages === 2`) was accepted and published.

GREEN evidence:

- Focused command: `node --test scripts/catalog/crawler/media.test.mjs` — 16 passed, 0 failed, 0 skipped.
- Exact full-suite command from repository root: `node --test scripts/catalog/crawler/*.test.mjs scripts/catalog/crawler/adapters/*.test.mjs` — 88 passed, 0 failed, 0 skipped.
- Audit command: `npm audit --omit=dev` — 0 vulnerabilities.
- `git diff --cached --check` completed cleanly before commit.

Final behavior:

- `EEXIST` winners are contained, `lstat`-checked as regular non-symlink/non-reparse files, then hashed through an opened file handle with a second regular-file check. Hostile entries and anything they reference are left untouched.
- Non-success HTTP response bodies are canceled before rejection.
- Multi-page and animated inputs fail closed before publication and temporary evidence is cleaned up. Single-page originals remain byte-for-byte unchanged.
