# Authorization-neutral final review fixes

Base commit: `e3365694b3be00a302ef90ae346e7bb30a640479`

## Binding requirements

- Preserve backward compatibility for existing authorized image candidates without requiring the new unverified-only review fields.
- Never emit or accept a storefront rights note that describes an unverified image as authorized, licensed for reuse, or rights-cleared.
- Media requests and every redirect must remain inside an explicit reviewed host/path policy and be auditable, while preserving SSRF, delay, timeout, size, decode, hash, and exact product/image binding controls.
- No live crawl, actual import, Shopify call, publication, deployment, guessed identifiers, invented facts, or product-data mutation.
- Preserve all unrelated dirty and untracked user files. Stage exact files only.

## Required fixes

### 1. Authorized candidate compatibility

`scripts/catalog/crawler/cli.mjs` currently evaluates expanded visual-review fields for every rights basis. Restrict the expanded predicate to `rightsBasis === "unverified"`. Existing authorized candidates continue to require their exact independent rights evidence and technical eligibility, but do not require migration to unverified-only `semanticMatch`, `watermark`, `reviewer`, `reviewedAt`, or `reviewReason` fields.

Add a RED/GREEN `buildCandidateArtifact` regression using the unchanged authorized fixture shape. Confirm unsupported or falsely verified rights claims still fail closed.

### 2. Truthful storefront rights note

When any product image has `rightsBasis: "unverified"`, reject a contradictory `rightsNote` and ensure generated storefront data uses a fixed truthful English statement rather than arbitrary authorization copy. Centralize the rule/constant so catalog validation and storefront generation cannot drift.

Add RED/GREEN tests proving:

- an unverified image plus `Supplier-authorized and rights-cleared for reuse.` is rejected;
- the accepted unverified representation emits `Image reuse authorization is unverified.`;
- existing authorized product notes remain unchanged.

### 3. Explicit media host/path and redirect policy

Add a reviewed Ferris media policy for the exact public CDN host/path actually extracted by the adapter (`cdn.shopify.com` under `/s/files/`). Do not accept arbitrary public hosts merely because they pass SSRF checks.

The downloader must validate the initial image URL and every redirect target before contact against the explicit policy. Record media request attempts/outcomes in the crawl audit/checkpoint without credentials or secrets. Keep the source product/page policy, robots checks, concurrency 1, delay, SSRF, timeout, byte/decode/hash, and path containment intact. Do not perform network requests in tests.

Add RED/GREEN coverage for allowed CDN paths, lookalike/unknown hosts, out-of-policy paths, and a redirect that leaves policy. Prove rejection occurs before contacting the forbidden target and that media audit events are persisted.

### 4. Realistic local dry-run integration

Add one temp-directory dry-run integration using three distinct, fully decoded images at or above the 1600-pixel longest-edge requirement and the actual catalog, image, and storefront validators. It must prove an approved unverified candidate can pass the real validation interface while production paths remain byte-for-byte unchanged.

Do not weaken existing fast unit tests or transaction/path safeguards.

### 5. QA range

Update the QA document to identify the code implementation range beginning at `a26f3de` and ending at the final code-fix commit. Because the QA documentation commit cannot contain its own hash, label this explicitly as the reviewed code range and retain command evidence. Record any new focused/full verification honestly.

## Process

Use strict TDD: capture RED before production edits, then GREEN. Use `apply_patch` for edits. Run focused tests for every fix, then the complete crawler/catalog suites affected. Commit only exact fix files. Write the full report to `.superpowers/sdd/authorization-neutral-final-fix-report.md` with RED/GREEN commands/output, files, commits, self-review, and concerns.
