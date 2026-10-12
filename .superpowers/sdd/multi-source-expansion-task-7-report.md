# Multi-source expansion Task 7 report

## Baseline

- Base HEAD: `f04aca06dd064360bdf94bdf96f38eaa5db704ec`
- Baseline crawler suite: `328/328` passed, exit `0`.
- Baseline normalized catalog SHA-256: `A8AC9FEC037EDA331F85BF1D83A3F83DE9BA564BDF8F84589479A903F678EF90`.
- Baseline generated storefront SHA-256: `7B2BE671C073241F07F44B0475D43490AB10009930B0898D058B3562DF00851F`.
- Existing tracked and untracked user files were preserved.

## Initial live crawl evidence

- Ferris: exit `0`, `discovered=27 written=0 blocked=0`; checkpoint had `visitedPages=1`, `completed=27`, `failures=0`.
- Atlas first attempt: exit `1`, `Request timed out`; checkpoint-safe retry exited `0`, `discovered=1 written=1 blocked=0`; checkpoint had `visitedPages=268`, `completed=1`, `failures=0`.
- Truphae: exit `0`, `discovered=30 written=0 blocked=0`; checkpoint had `visitedPages=106`, `completed=0`, `failures=30`, all `unexpected product structure`.
- Manifest: exit `0`, `reviewable=0 needs-input=28 blocked=0`. The required 200 records and a Truphae candidate were not met, so no success documentation or Task 7 docs commit was made.

## Systematic debugging evidence

1. Ferris currently returns ordinary numbered pagination (`?page=2`, `?page=3`, observed last page `17`) and no `phcursor`. The v2 cursor requirement rejected the live next page.
2. Atlas product cards use `/collections/all/products/<handle>`. The prior discovery path accepted only `/products/<handle>`, leaving only the global gift-card link. Truphae page 1 had direct ItemList URLs, but later pages likewise used collection-scoped product aliases.
3. Current Truphae pages provide JSON-LD offers with variant selectors but no recognized embedded Shopify product root. The exact same-product, robots-allowed `.js` endpoint provides the source-owned ID, handle, URL, vendor, variants, and images required by the existing retail adapter.

## TDD structural fixes

- Ferris policy is discovery v3, numbered page mode, exact `page` query, max page `17`, no cursor requirement.
- Exact collection-scoped product aliases are narrowly canonicalized to `/products/<handle>`; other collections, extra segments, credentials, fragments, queries, encoded separators, and unsafe handles fail closed. Atlas and Truphae discovery versions are v2.
- Retail default wiring fetches the canonical product page and serialized/audited same-product `.js` endpoint. Endpoint JSON is limited to 1 MiB, parsed as plain canonical JSON, bound to the exact page handle/URL and a positive product ID, and then supplied to the existing adapter without arbitrary inline-JavaScript parsing.
- Wrong endpoint identity, malformed JSON, redirects, HTTP failure, and robots denial remain per-product checkpoint failures. A successful retry clears the failure, and a completed checkpoint makes no further product or `.js` request.
- Unknown live types such as `Writing Instruments` remain `needs-input`; no category/specification/review/shipping fact is invented. New media remains governed by pending visual/semantic review and null watermark state.

## Independent review hardening

- A shared recursively decoded product-handle guard now rejects encoded slash, backslash, percent, query/fragment, whitespace, control, and dot-segment forms. Retail product URLs are validated before either the product page or `.js` endpoint is contacted.
- Endpoint variants that declare `product_id` must use the same canonical positive ID as the parent product. Missing `product_id` remains accepted because it matches the observed public Shopify endpoint shape; malformed and contradictory values fail closed.
- Same-product `.js` evidence now requires an explicit `application/json` Content-Type with an optional UTF-8 charset. Fetch metadata stays on the existing serialized, audited, retry-bounded request queue.
- Default discovery passes the reviewed registry pagination mode unchanged; the crawler no longer rewrites `page` mode to `shopify-cursor` at runtime.

## Verification after independent review fixes

- Focused discovery/registry tests: `35/35` passed, exit `0`.
- Focused endpoint/default-wiring tests: `2/2` passed, exit `0`.
- Focused four-file regression: `85/85` passed, exit `0`.
- Combined focused crawler/adapter regression: `102/102` passed, exit `0`.
- Full `npm run test:catalog-crawler`: `334/334` passed, exit `0`, zero failures.
- `git diff --check`: exit `0`.
- Normalized catalog SHA-256 remained `A8AC9FEC037EDA331F85BF1D83A3F83DE9BA564BDF8F84589479A903F678EF90`.
- Generated storefront SHA-256 remained `7B2BE671C073241F07F44B0475D43490AB10009930B0898D058B3562DF00851F`.
- Runtime candidates, checkpoints, media, manifests, backups, normalized catalog, generated storefront, Shopify, import, publication, and deployment were not reset or mutated by the structural-fix implementation. Live crawl must wait for independent review.

## Second independent re-review fixes

- The shared recursively decoded handle guard now applies to direct `/products/<handle>` discovery and checkpoint products, not only collection aliases. Unsafe direct links are discarded before product contact for Ferris, Atlas, and Truphae; exact safe direct links, including legitimate CJK handles, remain canonical.
- Shopify endpoint metadata responses are decoded with fatal UTF-8 after the existing byte bound. Malformed UTF-8 now becomes a recorded per-product failure before JSON parsing or candidate publication, while valid endpoint UTF-8, Content-Type checks, serialization, audit, retry, and size behavior are preserved.
- Decoded Unicode categories `Cc` and `Cf` are rejected in handles, including U+0085 and U+200B, for both direct links and collection aliases.

## Verification after second re-review fixes

- Sequential TDD RED evidence: unsafe direct links were returned and Ferris attempted six product contacts; malformed endpoint bytes produced `written=1`; direct and alias U+0085/U+200B handles were accepted and Ferris attempted two product contacts.
- Targeted GREEN regressions passed for each item.
- Combined crawler/adapter regression: `119/119` passed, exit `0`.
- Full `npm run test:catalog-crawler`: `337/337` passed, exit `0`, zero failures.
- No live crawl, runtime-tree mutation, import, publication, deployment, storefront write, or Shopify action was performed.

## Approved Ferris complete-catalog pass

- The approved live Ferris run exited `0`: `discovered=389 written=298 blocked=0`.
- Its settled checkpoint recorded discovery version `3`, `visitedPages=17`, `completed=259`, `failures=130`, `mediaRequests=5100`, and `requests=358`; the candidate tree contained `359` source-scoped directories.
- Failure groups were `91` image-request timeouts, `24` fetch failures, `4` Shopify CDN DNS failures, `4` request timeouts, `3` connection resets, `2` unexpected-product-structure failures, and `2` aborted requests.
- The two structural failures were inspected read-only. Both pages returned HTTP `200` and yielded a stable supplier product ID, one variant, and bound images, but title/description/price evidence conflicted across embedded roots. They remain deliberately fail-closed; the adapter policy was not broadened.
- A single authorized checkpoint-safe retry stopped before network contact because the generic `4096`-node plain-data preflight rejected the legitimate `25,815`-node checkpoint. No further live runs were performed.

## Checkpoint capacity TDD fix

- Recursive inspection found no unsafe prototypes, accessors, symbols, cycles, non-enumerable fields, or excess depth. The live checkpoint was `773,847` bytes, depth `4`, and its audit collections accounted for the legitimate node count.
- Pessimistic per-source task estimates remained below `50,555` nodes and `1,478,050` bytes. The checkpoint path therefore receives a scoped `100,000`-node limit and an explicit `4 MiB` load/save byte limit; the generic `4096`-node plain-data default and depth limit remain unchanged.
- Load rejects oversized files from verified metadata before buffering and rechecks the opened/path metadata and read bytes. Save rejects oversized canonical bytes before directory or temporary-file creation. Existing containment, regular-file, reparse-point, inode, atomic-write, and unchanged-byte protections remain in place.
- RED evidence: the legitimate `5100`-entry media audit hit the generic node limit, while oversized load and save lacked an explicit byte rejection. The explicit over-`100,000`-node test was already rejecting under the test fixture.
- Targeted GREEN: `4/4` passed. Focused checkpoint and CLI suite: `54/54` passed, exit `0`. Full `npm run test:catalog-crawler`: `341/341` passed, exit `0`, zero failures.
- No live retry, import, publication, deployment, storefront write, Shopify action, or production-catalog mutation was performed after the checkpoint fix.

## Checkpoint independent-review fixes

- Save now runs the same scoped `100,000`-node, depth-`32` plain-data preflight before canonicalization or any checkpoint path, directory, temporary-file, or target write. Excessive nodes, unsafe prototypes, accessors, and cycles reject without invoking getters or creating path bytes.
- Checkpoint load no longer uses unbounded `FileHandle.readFile()`. It uses positioned reads of at most `64 KiB`, stops at the `4 MiB + 1` overflow sentinel, and rejects before buffering additional content. It then revalidates the open descriptor and path identity, type, inode, size, realpath containment, and exact byte count before accepting the checkpoint; descriptor close behavior remains in `finally`.
- Targeted RED runner summary: `3` tests, `1` passed and `2` failed for the expected missing behaviors (excessive-node save was accepted; simulated same-inode growth invoked unbounded `readFile`). The existing unsafe-value/getter test passed with zero getter calls.
- Targeted GREEN runner summary: `3/3` passed, exit `0`.
- Focused checkpoint and CLI runner summary: `57/57` passed, exit `0`.
- Full `npm run test:catalog-crawler` runner summary: `344/344` passed, exit `0`, zero failures.
- No live crawl, runtime-tree mutation, import, publication, deployment, storefront write, Shopify action, or production-catalog mutation was performed for these review fixes.

## Approved Ferris retry and Atlas bounded pass

- The single authorized Ferris checkpoint-safe retry completed with exit `0`: `discovered=389 written=120 blocked=0`. No second Ferris retry was issued.
- Ferris settled at discovery version `3`, `visitedPages=17`, no next page, `completed=357`, `failures=32`, `mediaRequests=7134`, `requests=487`, and `386` candidate directories. The remaining failures were `27` image timeouts, `2` fetch failures, `2` deliberate unexpected-product-structure conflicts, and `1` Shopify CDN DNS failure.
- Atlas completed one target-bounded page with exit `0`: `discovered=31 written=0 blocked=0`. Its settled checkpoint retained one verified candidate and recorded `30` identical endpoint Content-Type failures. Per the explicit repeated-structural-blocker stop condition, Truphae and manifest were not started.

## Atlas endpoint Content-Type diagnosis and narrow TDD fix

- Three exact Atlas `.js` endpoints and one Truphae control were sampled with the production user agent, allowlist, robots checks, one-second serialization, manual redirects, a `1 MiB` cap, and fatal UTF-8 decoding. All four were robots-allowed HTTP `200` responses with no redirect, valid UTF-8, parseable plain JSON product records, exact handles/URLs, positive product IDs, and no contradictory variant ownership.
- All four responses used the exact stable header `text/javascript; charset=utf-8`. This was real Shopify Ajax Product JSON, not HTML or challenge content. The strict `application/json`-only gate introduced by the earlier hardening was therefore narrower than both live retail sources.
- The accepted media types are now exactly `application/json` and `text/javascript`, each with the existing optional UTF-8 charset syntax. Missing/empty headers, `text/html`, `text/plain`, `application/javascript`, `application/jsonp`, and all other types remain rejected. No family matching or body sniffing was introduced.
- The existing fatal UTF-8, byte cap, JSON parsing, plain/canonical data, page identity, variant ownership, robots, delay, audit, and resume protections are unchanged.
- Targeted RED runner summary: `2` tests, `0` passed and `2` failed for the expected application/json-only behavior.
- Targeted GREEN runner summary: `2/2` passed, exit `0`.
- Focused CLI runner summary: `42/42` passed, exit `0`.
- Full `npm run test:catalog-crawler` runner summary: `345/345` passed, exit `0`, zero failures.
- No live crawl, runtime-tree mutation, manifest, import, publication, deployment, storefront write, Shopify mutation, or production-catalog mutation was performed for the MIME implementation.

## MIME independent-review OWS fix

- Independent review found that JavaScript `\s` accepted Unicode whitespace outside HTTP optional whitespace. The media-type matcher now accepts only SP and HTAB around the optional UTF-8 charset parameter.
- Targeted coverage accepts case-insensitive `application/json` and `text/javascript` with SP/HTAB, and rejects NBSP, Unicode EM SPACE, CR, LF, form feed, vertical tab, and extra parameters.
- Targeted OWS test: `1/1` passed, exit `0`. Focused CLI runner summary: `43/43` passed, exit `0`.
- Full `npm run test:catalog-crawler` runner summary: `346/346` passed, exit `0`, zero failures.
- No live crawl, runtime-tree mutation, manifest, import, publication, deployment, storefront write, Shopify mutation, or production-catalog mutation was performed for this review fix.

## Final approved live evidence and verification

- Ferris settled at 17 pages, 389 discovered, 357 completed, 32 failures, 7,134 media requests, and 487 audited requests; no next page remains.
- Atlas settled at 3 target-bounded pages, 88 discovered, 83 completed, 5 transient failures, 692 media requests, and 516 audited requests; its validated next page remains.
- Truphae settled at 1 target-bounded page, 42 discovered, 37 completed, 5 transient failures, 342 media requests, and 221 audited requests; its validated next page remains.
- The final manifest contains 503 verified current records: 383 Ferris, 83 Atlas, and 37 Truphae. Every record is `needs-input`; none is reviewable or blocked.
- The manifest references 3,613 images and 2,726 unique hashes. 3,218 images pass the 1,600-pixel longest-edge technical threshold and 395 do not. Every image remains `rightsBasis: unverified`, `visualReview: pending`, `semanticMatch: pending`, and `watermark: null`.
- Duplicate suggestion groups: 0.
- Final verification: crawler `373` tests (`372` passed, `0` failed, `1` Windows `EPERM` symlink test skipped), unit `30/30`, lint exit `0`, `tsc --noEmit` exit `0`, build exit `0`, manifest exit `0`, and `git diff --check` exit `0`.
- Normalized catalog and generated storefront hashes remained at the exact baseline values. No import, Shopify mutation, storefront generation, publication, or deployment occurred.

## Final evidence-pipeline and checkpoint hardening

- Checkpoint migration backup verification now uses fatal UTF-8 decoding, bounded positioned reads, high-resolution descriptor/path metadata binding, a second bounded byte comparison with an EOF sentinel, final containment checks, and guaranteed descriptor closure. Same-length overwrite, growth, truncation, byte mismatch, and appended-byte races have deterministic regressions. Independent review reported zero Critical and zero Important findings.
- Candidate scalars require complete structurally valid observation sets with unanimous values; price and `priceScale` are an inseparable provenance pair. Malformed or conflicting evidence is omitted and remains `needs-input`.
- Reviewability requires at least three distinct hash-valid exact-product images with positive integer dimensions and a longest edge of at least 1,600 pixels. Exact visual, semantic, and watermark review fields are required for every rights basis.
- Human reviewer identity is bound to the external `SLOW_PAPER_TRUSTED_HUMAN_REVIEWERS` command snapshot. Missing, malformed, duplicate, self-declared, untrusted, or bot-like identities fail closed. Unverified candidate and post-import catalog images use separate closed schemas, so authorization aliases and unknown extra fields cannot bypass review.
- The final product/image pipeline review reported zero Critical and zero Important findings. The final manifest remained `reviewable=0 needs-input=503 blocked=0`.
