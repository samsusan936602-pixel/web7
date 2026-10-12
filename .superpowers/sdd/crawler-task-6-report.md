# Crawler Task 6 Report

## Status

Implemented deterministic, content-addressed candidate revisions and revision-specific review approval. Candidate working data remains isolated under ignored paths; no production catalog file was changed.

## TDD evidence

- RED candidate store: `node --test scripts/catalog/crawler/candidate-store.test.mjs` failed with `ERR_MODULE_NOT_FOUND` before production code existed.
- GREEN candidate store: 5/5 focused tests passed after implementation. A first concurrent run exposed Windows `EPERM` pointer replacement; the publication path was corrected and rerun green.
- RED review/approval: `node --test scripts/catalog/crawler/review.test.mjs` failed with `ERR_MODULE_NOT_FOUND` before production code existed.
- GREEN review/approval: 6/6 focused tests passed.
- Final focused run: 11/11 passed.
- Full Tasks 1–6 crawler run: `node --test scripts/catalog/crawler/*.test.mjs` passed 90/90.
- Scoped lint: `npx eslint scripts/catalog/crawler/candidate-store.mjs scripts/catalog/crawler/candidate-store.test.mjs scripts/catalog/crawler/review.mjs scripts/catalog/crawler/review.test.mjs` exited 0.

## Self-review

- Canonicalization rejects unsupported JSON, cycles, non-finite numbers, dates/typed arrays, non-plain objects, and prototype-sensitive keys; object keys are sorted recursively and arrays preserve order.
- Revisions are SHA-256 content identities, immutable, published through a same-filesystem temporary file plus atomic hard link, and verified on replay. Current-pointer publication is serialized for Windows concurrent writers.
- Candidate source/id are constrained to safe path segments, existing symlink/junction ancestors are rejected, and revision paths are derived rather than accepted from callers.
- Review manifests preserve evidence and reasons, sort records deterministically, expose all three statuses, summarize field changes, and hash their canonical payload.
- Approval validation re-hashes the manifest, requires an exact closed artifact shape, binds one manifest revision and source, rejects duplicate/unknown/stale/non-reviewable revisions, and returns only explicitly included records.
- `git check-ignore -v` confirmed exact rules for candidates, crawler checkpoints, JSON/Markdown review manifests, and approval artifacts.
- `git diff -- data/catalog/normalized/products.json src/data/catalog.generated.ts` was empty.

## Concerns

- The approval `signature` is an explicit bounded attestation string, not a cryptographic signature. Integrity comes from the manifest revision binding; cryptographic identity verification would require a separately specified key/trust model.
- Node does not expose directory-handle-relative no-follow writes portably. Symlink ancestors are checked before and after directory creation, but defending against a privileged local attacker racing path replacement would require OS-specific primitives.

## Commit

Pending at report creation; the scoped commit is recorded in the task response.

## Rejection remediation

- Added RED tests proving manifest construction rejects candidate A under candidate B's revision hash and rejects candidate/display evidence changes under an unchanged artifact revision.
- Manifest records now contain the complete canonical candidate artifact. Source, ID, status, reasons, and evidence must match the hashed artifact, and its SHA-256 is recomputed with the candidate store's exported `canonicalJson` before display or approval.
- Removed the mutable `current` pointer, Windows delete/rename window, and directory lock. `readCurrentCandidate` scans immutable `.json` revisions, verifies filename hash, canonical bytes, and identity, ignores unrelated interruption/stale files, then selects deterministically by valid canonical source timestamp and revision-hash tie-break (or revision hash alone).
- Added concurrent different-revision tests across three write schedules; every schedule selects the same revision and creates no pointer/lock artifact.
- Replaced locale-sensitive comparisons with an explicit Unicode code-unit comparator in canonical object keys, revision scans, evidence, reasons, and manifest records. Added non-ASCII ordering tests.
- Change summaries now encode `add`, `remove`, or `replace` plus explicit `{present}` metadata, distinguishing absent properties from present `null` values.
- Canonicalization now inspects `Reflect.ownKeys` and property descriptors. Symbols, non-enumerable fields, accessors, non-data properties, and array side properties are rejected; array `length` is the only intrinsic exception.
- The existing `signature` schema field remains a documented bounded non-cryptographic attestation for compatibility. No cryptographic guarantee is claimed or invented.
- Remediation focused suite: 17/17 passed. Full Tasks 1–6 crawler suite: 96/96 passed. Scoped ESLint exited 0 with no warnings. Production catalog diff remained empty.

## Final review remediation

- Added RED coverage for a hash-named revision entry planted as a file symlink (or Windows junction fallback) pointing outside the candidate root. Both replay and current selection reject it, preserve the outside target, and never return its path.
- Final revision reads now require `lstat` regular non-symlink entries, resolve and recheck root containment, read through an opened handle, compare handle/path device and inode identity, and recheck type/containment before accepting bytes. The same verifier is used after immutable publication reports `EEXIST` and during `readCurrentCandidate` scans.
- Previous records now require a complete canonical candidate artifact whose hash equals `previous.revision`, whose source/id match the current identity, and whose status/reasons/evidence shapes are valid. The complete prior artifact is retained in the deterministic manifest beside its revision and changes.
- Approval validation now reconstructs the entire canonical manifest through `buildReviewManifest`, re-running safe-ID, status, reason/evidence, current and previous artifact, duplicate identity/revision, ordering, changes, source, summary, schema-version, and closed-shape invariants. It rejects self-consistent hashes over malformed or extra schema data.
- Final focused Task 6 run: 20/20 passed. Full Tasks 1–6 crawler run: 99/99 passed. Scoped ESLint completed with no output/warnings. The locale/pointer audit passed, `git diff --check` passed, and production catalog diff remained empty.
