# Controlled product crawler

The crawler creates review candidates only. It does not approve products, call Shopify, deploy, publish, or import during a crawl.

## Commands

- `npm run catalog:crawl -- --source ferris-wheel-press` fetches current robots rules first, then performs the controlled Ferris crawl.
- `npm run catalog:manifest` reads verified candidate revisions and writes `data/catalog/review-manifest.json` and `data/catalog/review-manifest.md`.
- `npm run catalog:import -- --approval <path> --dry-run` is the required preview form. Omit `--dry-run` only after separately creating and reviewing an explicit approval bundle.

Candidate revisions are under `data/catalog/candidates/`; resumable state belongs under `data/catalog/crawler-checkpoints/`. These paths, downloaded candidate media, manifests, and approvals are ignored and must remain uncommitted.

## Safety and review

Ferris is fixed at concurrency 1 with at least 750 ms between every robots, collection, product HTML, and candidate request, two bounded attempts, 20-second request timeouts, and an explicit 3 MiB HTML limit. Every request uses `SlowPaperCatalogCrawler/1.0`; timestamp, path, status, and attempt are auditable. Robots denial, unavailable robots, redirects, unknown hosts, unknown flags, and unexpected markup fail closed. Only same-host allowlisted robots, collection, and product paths are eligible. Product data is read only from public HTML; the crawler never uses `/products/*.js`, Ajax endpoints, or Shopify APIs.

Licensed-product and collaboration signals are informational. An `unverified` rights value does not prevent collection or local storefront use. Image approval still requires at least three distinct, fully decoded, hash-verified, provenance-bound exact-product images; each image must be at least 1600 pixels on the longest edge and have no visible watermark, and the approval must include recorded human review. Review the manifest for missing facts, duplicate IDs/SKUs, currencies, image dimensions, unusually high volume, and rights signals. A crawl or manifest is not approval. Shopify import or publication remains prohibited without separate explicit approval.

Recovery is rerunning the crawl from its ignored checkpoint, then regenerating the manifest. Never edit a hashed candidate revision. Adding a source requires a reviewed registry entry, exact host/path policy, robots tests, adapter fixtures, rate limits, and CLI allowlisting. No command in this workflow uses Shopify APIs.

Discovery accepts ordinary product anchors and a bounded public JSON-LD `ItemList` (at most 64 scripts, 256 KiB per script, and 100 list entries). The crawl checkpoint records discovery state, completed product URLs, per-product failures, and the request audit. Re-running is idempotent: completed URLs are not fetched again, while failures remain explicit for recovery.
