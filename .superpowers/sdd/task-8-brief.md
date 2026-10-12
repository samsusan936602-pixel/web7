# Task 8 Brief: Transactional approved local importer

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Constraints

- Import only exact candidate revisions returned by Task 6 `validateApproval`; no approval means no write.
- Local IDs never masquerade as supplier SKU, supplier product ID, or Shopify GID.
- Preserve original approved candidate media bytes; copy only from verified candidate artifacts.
- All production catalog/media changes are transactional and recover exactly on any failure/interruption.
- Dry-run writes no production files and reports deterministic changes.
- No Shopify API/export/publish/deploy.
- Strict TDD; tests use temporary directories only. Do not import real candidates in this task.

## Files

- Create `scripts/catalog/crawler/import-local.mjs`
- Create `scripts/catalog/crawler/import-local.test.mjs`
- Create `scripts/catalog/crawler/fixtures/approved-candidate.json`

## Interface

`importApprovedCandidates({approvalPath, candidateRoot, catalogPath, publicRoot, runValidation, dryRun})`

## Required behavior

1. RED happy-path tests: approval required and Task 6-validated; only named revisions; deterministic safe local IDs/SKUs distinct from supplier fields; duplicate product/variant/image identities reject; exact media bytes copied into contained product directory.
2. Build full prospective catalog/media transaction in a sibling staging directory; validate catalog, image manifest/bytes, and generated storefront against staging before production replacement.
3. RED rollback/recovery tests: missing/tampered/symlink candidate media, validation/generator failure, collision, interruption at every replacement step, existing production symlink/reparse, cross-device/Windows rename constraints. Prior catalog/assets remain byte-for-byte intact.
4. Use a transaction journal with explicit phases and idempotent startup recovery; no delete window that can leave production absent. Prefer immutable staged/new+backup and verified rollback.
5. RED dry-run proves deterministic summary and zero production writes, even on repeat.
6. Preserve unrelated existing product/media and user files; import only approved additions/updates with explicit identity matching.
7. Self-review path traversal, symlinks, TOCTOU, partial writes, approval replay, rollback after process death, generated-data consistency, and Shopify absence.
8. Run focused importer, all crawler/catalog tests, lint/tsc/build. Confirm production catalog remains the single current product after tests.
9. Commit scoped files with `git commit -m "feat: import approved candidates locally"`.

## Report

Write untracked `.superpowers/sdd/crawler-task-8-report.md` with RED/GREEN evidence, recovery matrix, exact commands, commit, concerns. Return status, commit, tests, concerns.
