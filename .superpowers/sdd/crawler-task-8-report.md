# Crawler Task 8 Report

## Status

Implemented an approval-gated local importer with deterministic local identities, verified candidate media copying, staged validation, dry-run, journaled replacement, rollback, and idempotent startup recovery. No real candidate or production artifact was imported.

## RED / GREEN evidence

- RED: `node --test scripts/catalog/crawler/import-local.test.mjs` failed with `ERR_MODULE_NOT_FOUND` before importer implementation.
- GREEN: focused importer suite passed 11/11 after the initial implementation and fixes.
- Recovery RED: a committed-journal cleanup test failed because startup recovery incorrectly rolled back a committed transaction.
- Recovery GREEN: focused importer suite passed 12/12 after separating committed cleanup from incomplete-transaction rollback.

## Recovery matrix

- Before journal: staging is removed; production is untouched.
- Journal prepared / before first rename: recovery sees no backups and removes only newly published destinations, if any.
- Existing destination renamed to backup: recovery restores the byte-identical backup.
- New destination published: reverse-order recovery removes it and restores the backup, or removes it when it was a new product.
- Multiple replacements partially published: reverse-order recovery restores all recorded destinations.
- Journal marked committed: recovery retains published destinations and only removes backups/staging.
- Validation/generator failure: occurs before journal/replacement; staging is removed.
- Rename/EXDEV/Windows failure: caught at the replacement boundary; immediate restoration plus journal recovery leaves prior production intact.

## Verification

- `node --test scripts/catalog/crawler/import-local.test.mjs`: 12/12 passed.
- `node --test scripts/catalog/crawler/*.test.mjs scripts/catalog/*.test.mjs`: 140/140 passed before the final committed-recovery regression; focused final verification covers that addition.
- `npx eslint scripts/catalog/crawler/import-local.mjs scripts/catalog/crawler/import-local.test.mjs`: exited 0 without warnings after cleanup.
- `npx tsc --noEmit`: exited 0.
- `npm run build`: exited 0; Next.js emitted only the pre-existing multiple-lockfile workspace-root warning.
- `git diff --check`: exited 0.
- Production audit: `production-products=1`; no diff in `data/catalog/normalized/products.json`, `src/data/catalog.generated.ts`, or `public/products`.

## Self-review and concerns

- Approval is reconstructed and validated by Task 6 `validateApproval`; revision bytes and canonical candidate content must exactly match.
- Candidate revisions/media and production roots reject symlinks/junctions/reparse traversal. Candidate files are read through handles and checked for identity changes.
- Approved media SHA-256 is mandatory and verified before staging; copied bytes are the exact verified buffers.
- Local product/variant/image IDs and SKU are deterministic and distinct from supplier identifiers. Shopify IDs/API/export/publish/deploy are absent.
- Catalog and media are validated through the required `runValidation` callback against staging before replacement. The caller remains responsible for composing the repository's catalog/image/storefront validators in that callback.
- Node lacks portable directory-handle-relative no-follow operations and durable directory fsync semantics. The implementation narrows TOCTOU with repeated file identity checks, but a privileged local attacker racing directory replacement remains an OS-level concern.
- A hard process kill between a filesystem rename and the following journal write is handled because each replacement is journaled before rename. Storage-level failures that lose a successfully written journal are outside portable Node guarantees.

## Commit

`b71f7999684545ded81b691612723505f188a391` (`feat: import approved candidates locally`)

Remediation: `51a67408f024f72de8654d614d07b3edbce41c5f` (`fix: harden approved candidate import transaction`)

Recovery-scope hardening: `dc532248a4b74ada31793e85d192601359d7dc41` (`fix: constrain importer recovery scope`)

Recovery-race closure: `583e6c2a9bda83ee38786809f4c8ddfcad6296e2` (`fix: close importer recovery races`)

Proof-first media publication: `5041d568c72637f984490febd86ebb6ae517af82` (`fix: prove importer media ownership before publish`)

## Rejection remediation

- Replaced directory swapping with immutable, content-addressed no-replace media publication and same-directory atomic file replacement for only the normalized catalog and generated storefront.
- Added strict segment/reserved-name validation, realpath containment, and symlink/junction/reparse rejection for candidate, approval, production, generated, catalog, and media paths. Dry-run does not traverse or clone the production tree.
- Candidate data is spread first; deterministic local product/variant/image IDs, SKUs, image mappings, hashes, paths, and null Shopify identities are assigned last.
- Expanded the contract with `generatedPath`. Validation must explicitly return successful catalog/media/generated results, write the staged storefront, and return byte-identical generated output.
- Journal v2 has a closed checksummed shape. Updates use same-directory temporary files, file fsync, atomic rename, and best-effort parent-directory fsync. Every action is recorded before mutation and after application. Malformed/partial journals fail closed.
- Existing catalog/generated files are backed up without moving them, hash-verified, atomically replaced, and atomically restored during rollback. Committed recovery rolls forward cleanup.
- Added deterministic fault injection before/after media publication and both generated/catalog replacements, EXDEV replacement failure, incomplete/committed recovery, malformed journals, nested production junctions, malicious overrides, and byte-for-byte scoped production snapshots.
- Exact approval replay with matching catalog/media/generated output performs no replacement and reports one unchanged approved product; conflicting immutable media rejects.
- Remediation focused suite: 37/37 passed. Full crawler/catalog suite: 166/166 passed. Scoped ESLint and `tsc --noEmit` exited clean; `npm run build` passed with only the existing multiple-lockfile warning. Production remained exactly one product with no catalog, generated storefront, or product-media diff.
- Recovery now validates every checksummed journal destination and backup against the exact catalog/generated paths or contained product-media root, preventing a locally fabricated valid-checksum journal from redirecting recovery outside scope.

## Final recovery remediation

- Recovery re-runs lstat, realpath containment, and reparse checks immediately before any media read/unlink and removes only a parent directory whose recorded device/inode proves transaction ownership. A valid-checksum junction-directed journal is rejected without touching its outside victim.
- Validation now receives a safe recursive snapshot of the entire production public tree plus staged changes. All copied entries must be regular non-reparse files/directories; unrelated files are preserved and orphan validators see the exact prospective tree.
- Media ownership is journaled only after a successful no-replace link with its device/inode. An `EEXIST` winner is hash-verified and retained; a post-mkdir junction race is rejected before temp/link publication.
- Media and replacement temp paths are precomputed in the closed journal. Startup removes only regular, valid-checksum, in-scope orphan journal temps; similarly named user files are retained.
- Fine-grained faults cover journal temp write/fsync/rename, media mkdir/temp write/fsync/link, backup, and both generated/catalog replacement temp write/fsync/rename steps. Every injected failure restores byte-identical scoped production with no extra transaction residue.
- Startup recovery restores the prior generated/catalog pair after a simulated interruption between their replacements, with neither file ever absent.
- Final focused importer suite: 70 top-level/subtests passed. Full crawler/catalog suite: 199/199 passed. ESLint and `tsc --noEmit` passed; build passed with only the existing lockfile-root warning.

## Proof-first media publication

- New product media is assembled in an exact journal-derived sibling staging directory with a transaction marker and hashed manifest, then atomically renamed into an absent destination. Recovery removes only exact, manifest-verified transaction staging/destination directories.
- Existing-directory media is written to an exact journal-derived marker and hardlinked into place. Recovery removes a destination only when its device/inode matches the marker; an `EEXIST` winner remains unowned and preserved.
- Replace temps, media markers, staging directories, and manifests must match exact names derived from destination, action type, and transaction ID. Valid-checksum forged sibling names reject.
- The parent-junction race harness now removes only its own injected junction before asserting a zero production diff.
- Final focused importer suite: 73/73 passed. Full crawler/catalog suite: 202/202 passed. ESLint, `tsc --noEmit`, and build passed; production remained unchanged.

## Staging identity and committed cleanup

- New-directory staging records device/inode immediately after creation and revalidates contained realpath, regular-directory type, non-reparse status, and identity before/after every marker, manifest, and media write and immediately before rename.
- Marker, manifest, and media files use explicit handles with write, file sync, close, and staging-directory fsync gates. Fault coverage exercises every write/sync/close boundary.
- A staging-directory junction swap writes zero outside bytes; after the test harness removes only its injected junction, startup recovery restores a byte-identical production snapshot.
- Committed cleanup now validates destination containment/type plus the exact ownership marker and manifest hash before unlinking metadata. A raced destination junction rejects and preserves outside bytes.
- Final full crawler/catalog suite: 213/213 passed; focused race tests 2/2; ESLint, TypeScript, and build passed.

## Committed file-marker cleanup

- Committed mode=file cleanup now requires contained realpaths, non-reparse regular marker/destination files, expected marker hash, and identical device/inode ownership before unlinking the marker.
- A valid-checksum committed journal routed through a raced `public/products` junction rejects closed and preserves the outside marker and destination byte-for-byte.
- Final focused regression: 2/2 passed. Full crawler/catalog suite: 214/214 passed; lint, TypeScript, and build passed.

## Durable ownership and idempotent committed cleanup

- Every media action now persists `createdByTransaction`: true only after a successful owned hardlink/directory rename, false for a verified EEXIST winner.
- Committed file cleanup never inspects or modifies an unowned destination. Owned markers require exact hash and inode/device binding before first cleanup; absent metadata is treated as already cleaned.
- Directory marker and manifest removal are independently restartable, with every remaining artifact revalidated before unlink.
- Successful EEXIST full commit and restart preserve the winner; simulated restarts after file-marker and directory-marker cleanup complete safely.
- Final targeted regressions: 3/3 passed. Full crawler/catalog suite: 216/216 passed; lint, TypeScript, and build passed.

## Closed directory marker proof

- Directory ownership markers now contain canonical closed proof bytes binding schema version, transaction ID, action type, destination hash, and manifest hash.
- Rollback and committed cleanup verify exact marker bytes through safe contained regular-file reads before treating a directory as transaction-owned.
- Journal media actions now fail closed on malformed field types.
- A forged valid-checksum committed marker-only restart with unrelated contained user content rejects and preserves the marker.
- Final targeted regressions: 3/3 passed. Full crawler/catalog suite: 217/217 passed; lint, TypeScript, and build passed.
