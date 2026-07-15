# Controlled product crawler

The crawler creates local review candidates only. It does not approve products, call Shopify APIs, generate storefront inventory, deploy, publish, or import during a crawl.

## Commands and sources

- `npm run catalog:crawl -- --source ferris-wheel-press` crawls the complete reviewed Ferris collection with bounded numbered pagination.
- `npm run catalog:crawl -- --source atlas-stationers` crawls Atlas Stationers with the target-bounded policy.
- `npm run catalog:crawl -- --source truphae` crawls Truphae with the target-bounded policy.
- `npm run catalog:manifest` reads verified current candidate revisions and writes `data/catalog/review-manifest.json`, `data/catalog/review-manifest.md`, and `data/catalog/duplicate-groups.json`.
- `npm run catalog:import -- --approval <path> --dry-run` is the required preview form. Omit `--dry-run` only after separately creating and reviewing an explicit approval bundle.

Candidate revisions are under `data/catalog/candidates/`; resumable source-scoped state belongs under `data/catalog/crawler-checkpoints/`. These paths, downloaded candidate media, manifests, duplicate suggestions, backups, and approvals are runtime artifacts and must remain uncommitted.

## Discovery policies

`ferris-wheel-press` uses `complete-catalog`: every reviewed numbered collection page is traversed up to the finite source limit, with loop prevention and a validated next-page boundary.

`atlas-stationers` and `truphae` use `target-bounded`: the crawler counts only candidate revisions that can be verified by `readCurrentCandidate`, always processes one complete collection page, and stops only at a page boundary after the aggregate verified-candidate target has been met. Discovered URLs alone never satisfy the target. A validated `nextPage` remains in the checkpoint for a later resume.

All sources use concurrency 1, bounded retries and timeouts, current robots rules, exact host/path/media allowlists, and `SlowPaperCatalogCrawler/1.0`. Retail sources use the reviewed one-second delay; Ferris retains its reviewed 750 ms delay. Every received HTTP response records timestamp, path, status, and attempt; network errors and timeouts remain explicit per-product checkpoint failures. Robots denial, unavailable robots, redirects outside policy, unknown hosts, unsafe encoded product handles, unknown flags, and unexpected structures fail closed.

Retail Shopify product cards may use the exact configured collection-scoped alias. It is canonicalized back to the reviewed `/products/<handle>` path before contact. For `shopify-retailer` only, the crawler also requests the same-product source-owned `.js` representation after robots approval. That endpoint must remain on the exact product URL, return bounded fatal-UTF-8 strict JSON as either `application/json` or `text/javascript` with only HTTP SP/HTAB around an optional UTF-8 charset, and match the canonical handle, positive product identity, and variant ownership. HTML, JSONP, arbitrary JavaScript, body sniffing, offer-selector identity guesses, and mismatched evidence are rejected.

## Safety and review

Licensed-product and collaboration signals are informational. An `unverified` rights value permits evidence collection but is not proof of authorization or image quality. Technical image eligibility requires a fully decoded, hash-verified, provenance-bound exact-product image at least 1600 pixels on the longest edge. Product approval still requires at least three distinct eligible images plus recorded human visual and semantic review and a no-visible-watermark decision for every image.

Human review identity is trusted only through the external `SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS` policy. Its value is a comma-separated list of canonical lowercase `human:<UUIDv4>` reviewer IDs with no spaces or duplicates. Missing or malformed configuration resolves to an empty trust set and keeps candidates fail-closed. Candidate data cannot establish its own reviewer trust. Each command parses the policy once and uses the same snapshot through candidate building, manifest review, approval validation, import validation, and image validation.

Newly crawled images remain `visualReview: pending`, `semanticMatch: pending`, and `watermark: null` until that review occurs. A technically eligible image must not be described as watermark-free. Unverified candidate and imported-catalog image records use separate closed schemas; authorization aliases or unknown extra fields are rejected. Review the manifest for missing facts, duplicate suggestions, IDs/SKUs, currencies, dimensions, source volume, and rights signals. A crawl, candidate, duplicate group, or manifest is never approval. Shopify import, publication, or deployment remains prohibited without separate explicit approval.

Recovery is rerunning the same source from its ignored checkpoint, then regenerating the manifest. Completed product URLs are not fetched again; explicit failures remain available for a bounded retry. Never edit a hashed candidate revision or manually reset a checkpoint. Discovery-version migration may reset traversal while preserving verified crawl state and candidates.

Adding a source requires a reviewed registry entry, exact host/path/media policy, robots tests, sanitized adapter fixtures, finite pagination and request limits, checkpoint isolation, and explicit CLI allowlisting. No command in this workflow guesses Shopify GIDs or invents product identity, inventory, specifications, variants, reviews, shipping promises, or authorization.
