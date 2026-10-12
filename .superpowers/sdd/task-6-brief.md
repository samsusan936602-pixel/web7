# Task 6 Brief: Deterministic candidate store and review manifest

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Constraints

- Candidate/checkpoint/approval working files are isolated and ignored; production catalog is untouched.
- Canonical revisions are deterministic, content-addressed, atomic, and resumable.
- Approval is explicit, names exact candidate revision hashes, and cannot approve blocked/stale/unknown/changed candidates.
- Never hide evidence or silently drop status reasons.
- Strict TDD and scoped commits.

## Files

- Create `scripts/catalog/crawler/candidate-store.mjs`
- Create `scripts/catalog/crawler/review.mjs`
- Create corresponding tests.
- Modify `.gitignore` only for exact generated candidate/checkpoint/review/approval working paths.

## Interfaces

- `writeCandidateRevision(candidate, root)`
- `buildReviewManifest(records)`
- `validateApproval(manifest, approval)`

## Required behavior

1. RED store tests: canonical identity, stable revision hash independent of object key order, idempotent rerun, changed revision, atomic write, interrupted resume, path containment, concurrent writers.
2. Persist candidates under ignored `data/catalog/candidates/`; preserve evidence and previous revisions; never mutate input.
3. RED manifest tests: deterministic JSON-compatible model for `reviewable`, `needs-input`, `blocked`, reasons/evidence, and changes from previous revision.
4. RED approval tests: reject missing/stale/blocked/unknown/duplicate/modified revisions, malformed signatures/shapes, and approval for a different manifest/source.
5. Approval artifact binds manifest revision and exact candidate revision list; reviewable is necessary but never sufficient without explicit inclusion.
6. Self-review canonicalization ambiguity, hash replay, prototype/unsafe keys, path traversal/symlinks, concurrent atomicity, accidental Git inclusion.
7. Run focused and all Task1-6 crawler tests.
8. Commit code/tests and exact `.gitignore` rules with `git commit -m "feat: gate candidate product approval"`; do not commit generated candidates/manifests/approvals/SDD reports.

## Report

Write untracked `.superpowers/sdd/crawler-task-6-report.md` with RED/GREEN evidence, commit, self-review, concerns. Return status, commit, tests, concerns.
