# Product Crawler and Storefront QA

**Date:** 2026-07-13  
**Scope:** Controlled Ferris Wheel Press draft crawl, local-only approval pipeline, truthful storefront taxonomy, English policy/service review, and variant selection.

## Live crawl result

- Source: `https://ferriswheelpress.com`
- Crawler identity: `SlowPaperCatalogCrawler/1.0`
- Robots, collection, and product HTML requests used one serialized queue with a minimum 750 ms delay.
- Requests: 29 total — one `robots.txt`, one collection, and 27 product pages; all returned HTTP 200 on the first attempt.
- Discovery and completion: 27/27, zero failures.
- No Shopify Ajax endpoint, Admin API, import, publish, deployment, payment, checkout, or approval artifact was used.

## Candidate review manifest

- Reviewable: 0
- Needs input: 26, all marked `unresolved-generic-evidence`
- Blocked: 1 — `The Harry Potter Complete Dabbler`, retained with its licensed-product exclusion reason
- Eligible candidate media downloaded: 0
- Duplicate candidate IDs: 0
- Duplicate non-empty SKUs: 0
- Observed currency: USD only
- A second crawl completed idempotently with zero new revisions.

The generated review artifacts remain untracked at `data/catalog/review-manifest.json` and `data/catalog/review-manifest.md`. They require explicit revision-specific approval before any local import can run.

## Storefront and policy review

- All visible storefront and policy text is English.
- Product pages render a general option-axis picker. Single-value option axes remain data-backed but are not rendered as meaningless controls.
- The shopping bag lists every selected option, not a hard-coded nib field.
- The footer groups Customer Care, Legal, and Store Status links.
- Nine policy/service pages state their review-build status, last-reviewed date, disabled services, and launch prerequisites without inventing contact details, payment methods, shipping windows, legal compliance, or support promises.
- The audited production dataset remains one product: Malibu Blush fountain pen. No controlled Ferris Wheel Press crawler candidate was imported. A separate local-concept dataset now contributes 160 clearly labelled preview concepts to the local storefront; its media, licensing, generation, and browser evidence is recorded in `docs/qa/2026-07-13-local-concept-catalog.md`.

Visual evidence:

- `output/playwright/ui-refinement-final/chromium-desktop-home.png`
- `output/playwright/policy-review/payments-desktop.png`
- `output/playwright/policy-review/contact-mobile.png`

## Verification

- Crawler, catalog, and script tests: 240/240 passed
- Unit tests: 23/23 passed
- ESLint: passed
- TypeScript: passed
- Production build: passed; 13 static routes generated
- Playwright Chromium: 63/63 passed

Known non-blocking environment notices:

- Next.js detects the parent workspace lockfile while testing in a linked worktree.
- Next.js suggests eager loading for the above-the-fold local product image.
- Node reports existing module-type warnings for TypeScript unit tests.

## Non-operation confirmation

Shopify has not been imported into, published to, queried through an Admin API, or given a guessed GID. No real checkout, payment, shipping, newsletter, customer-support channel, or analytics integration has been enabled.

## Local concept catalog follow-up

The later concept-catalog work did not reuse the 27 controlled crawl candidates and did not change their review dispositions. It used only separately recorded CC0 1.0 or CC BY-SA 4.0 media, generated local `SP-LOCAL-*` identifiers, and remained local-only. The merged storefront now contains 161 records, but the strict audited catalog still validates independently as one product with two variants and five reviewed images.
