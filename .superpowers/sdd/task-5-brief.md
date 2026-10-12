# Task 5 Brief: Candidate image acquisition and quality evidence

Worktree: `D:\codex-project\web7\.worktrees\slow-paper-crawler`

## Constraints

- Download only public HTTP(S) original candidates into an isolated candidate path.
- Never upscale, transform, remove watermarks, overwrite reviewed production assets, or trust extensions/content-length alone.
- Enforce bounded bytes/resources and safe destination containment.
- Strict TDD; tests use local/in-memory fixtures, no live network.

## Files

- Create `scripts/catalog/crawler/media.mjs`
- Create `scripts/catalog/crawler/media.test.mjs`
- Create fixture images `scripts/catalog/crawler/fixtures/media/clear-product.jpg` and `tiny-product.jpg`
- Modify `scripts/catalog/package.json` and lock only if Sharp dependency wiring actually requires it; Sharp already exists there, so avoid unnecessary churn.

## Interface

Produce `downloadCandidateImage({url, destination, fetchImpl, minWidth, minHeight})` returning original MIME, byte size, dimensions, SHA-256, candidate path/status, and warnings.

## Required behavior

1. RED tests: decode real bytes; MIME sniffing; 1600px longest-edge minimum; SHA-256; max bytes; unsafe/non-image URL/response rejection; partial cleanup; no transformation.
2. Stream to a uniquely named temporary file inside a validated candidate root; inspect original with Sharp; atomically rename eligible candidates. Low-resolution originals remain candidate evidence but are blocked, not production-ready.
3. RED test same hash from different URLs: deduplicate only within candidate storage and never overwrite a reviewed/production path.
4. Validate path containment against traversal/symlink escape as feasible on Windows; bound content-length and streamed bytes; cancel on overflow/failure; remove temporary files.
5. Preserve original bytes exactly; hash and stored bytes must match response.
6. Run focused media tests and all Task 1-5 crawler tests.
7. Commit only scoped code/tests/fixtures with `git commit -m "feat: inspect candidate product images"`.

## Report

Write untracked `.superpowers/sdd/crawler-task-5-report.md` with RED/GREEN evidence, files, commit, self-review, concerns. Return status, commit, tests, concerns.
