# Authorization-neutral product image design

**Date:** 2026-07-14

**Status:** Approved design

**Scope:** SLOW PAPER controlled product crawler, image review, and local storefront generation

## Goal

Permit product images without documented reuse authorization to be collected, reviewed, and used by the SLOW PAPER storefront. An image must not be rejected solely because its reuse rights are unverified, the product is licensed intellectual property, or the product is a collaboration.

The change does not relax product identity, image quality, semantic accuracy, provenance, or publication-truthfulness requirements. It does not authorize a Shopify import, Shopify publication, or deployment in this implementation task.

## Policy boundary

Image authorization is metadata, not an eligibility gate.

- Images with no documented reuse authorization use `rightsStatus: "unverified"` or an equivalent explicit, validated representation.
- The system must not describe an unverified image as authorized, licensed for reuse, supplier-approved, or rights-cleared.
- Licensed-IP and collaboration signals may be retained as review metadata, but they must not set a candidate to `blocked` by themselves.
- Missing authorization must not prevent crawling, media acquisition, human image review, storefront generation, or future public deployment.
- Robots rules, host/path allowlists, request limits, and other source-access safeguards remain enforced.
- Shopify import and publication remain independently gated and out of scope. No Shopify GID may be inferred or created by this work.

## Evidence requirements

Every usable image must remain bound to a real product and auditable source evidence:

- exact source product URL;
- exact source image URL;
- supplier product identity from the source page;
- retrieval timestamp;
- local file hash and measured dimensions;
- image review decision and reason;
- rights status and any rights reference that actually exists.

An absent rights reference is recorded as unverified; it must never be fabricated. Source provenance remains mandatory even when reuse authorization is absent.

## Image review gate

The agent performs the image review before an image becomes storefront-eligible. Approval requires all of the following:

1. The image depicts the exact real product or an evidenced variant of that product.
2. The image is high resolution under the existing numeric resolution policy.
3. The file has no visible watermark.
4. The image is not a placeholder, collage standing in for another product, unrelated lifestyle image, duplicate masquerading as a distinct view, or semantically incorrect substitute.
5. The file is readable, has acceptable dimensions and crop, and passes existing hash and integrity checks.
6. Its product and image provenance are complete and reproducible.

Authorization is deliberately absent from this approval list. Existing semantic standards must not be lowered to reach 20 products per category.

## Candidate and storefront states

The crawler must separate three independent decisions:

- **Source extraction:** whether the product identity and facts were extracted reliably.
- **Image review:** whether each image passes semantic, quality, watermark, integrity, and provenance checks.
- **Rights status:** whether reuse authorization is verified or unverified.

A candidate may become storefront-eligible with `rightsStatus: "unverified"` only when its product facts and at least one image pass their respective evidence gates. Missing or contradictory product identity, specifications, variants, prices, or other required facts continue to fail closed. Empty categories remain truthful when no candidate meets those standards.

The storefront UI remains English-only. It must not display claims of authorization or licensing that are not supported by evidence.

## Component changes

### Ferris Wheel Press adapter

Remove the classification rule that converts named IP, collaboration tags, vendor text, or URL signals directly to `blocked`. Preserve those signals as non-blocking metadata when useful. Continue mapping source product types to storefront categories and continue failing unresolved extraction evidence to `needs-input`.

### Crawl orchestration and media acquisition

Allow media acquisition for candidates whose extraction evidence is sufficient even when rights are unverified. Media download eligibility must not depend on a `supplier-authorized` rights basis. Existing robots, scheduler, allowlist, timeout, size, and provenance controls remain unchanged.

### Candidate artifact and review manifest

Represent missing authorization explicitly as unverified instead of adding a missing-rights failure reason. Continue requiring exact image-to-product evidence. Review manifests must distinguish image approval from rights status and must reject false or malformed authorization claims.

### Storefront generation

Permit human-approved, unverified-rights images to pass storefront generation. Product truth gates remain unchanged. The 160 previously rejected concept images are not automatically reapproved or re-audited by this policy change.

### Import and deployment

No import or deployment is performed. Existing Shopify approval checks remain intact unless a separate, explicit future design changes them. This work must not call Shopify APIs or create, guess, or publish Shopify identifiers.

## Error handling

- Unknown rights state normalizes to explicit `unverified`, never implicit authorization.
- A claimed verified authorization without a valid evidence reference fails closed.
- Missing product identity or image provenance fails closed.
- Licensed-IP detection may emit an informational review signal but cannot be the sole rejection reason.
- Network, robots, path, file-integrity, resolution, watermark, and semantic failures retain their existing behavior.

## Test strategy

Implementation follows TDD.

1. Add failing adapter tests proving licensed-IP and collaboration products are not blocked solely by those signals.
2. Add failing crawl tests proving media candidates with unverified rights can be collected while provenance remains mandatory.
3. Add failing manifest/review tests proving unverified rights are accepted as a truthful status while fabricated verified rights are rejected.
4. Add failing storefront-generation tests proving an otherwise approved product can use an unverified-rights image.
5. Retain regression tests proving incomplete product facts, low-resolution images, watermarks, semantic mismatches, and missing provenance remain excluded.
6. Retain regression tests proving Shopify import cannot occur without its separate explicit approval bundle.

Each implementation task receives an independent review before the next task begins. Verification must use focused tests first, followed by the relevant crawler, catalog, typecheck, build, and browser suites.

## Non-goals

- Automatically approving every crawled image.
- Repeating the completed 160-image semantic audit.
- Inventing product identities, specifications, variants, inventory, reviews, shipping promises, or authorization.
- Filling categories to a numeric quota.
- Importing, publishing, or deploying Shopify products.
- Changing the storefront language from English.
