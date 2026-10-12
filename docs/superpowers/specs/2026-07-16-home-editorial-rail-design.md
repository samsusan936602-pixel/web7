# SLOW PAPER Home Editorial Rail Design

## Goal

Replace the oversized editorial, journaling, and trust blocks below the catalog with one compact editorial rail. The home page should retain its quiet, premium SLOW PAPER character while letting the product catalog remain the dominant destination.

## Selected direction

Use the selected split editorial layout:

- a restrained left column with a short heading and one supporting sentence;
- an existing, licensed writing-material image on the right, rather than a new generated asset;
- a single horizontal assurance line below with the three existing facts: privacy, browser-local order status, and source-backed product facts.

The combined treatment must be visibly shorter than the current separate Letters, Ritual, Journaling, and trust sections. It must not use a large quotation panel, three tall cards, or large unused vertical space.

## Scope

- Update the home-page markup only for the four oversized editorial blocks.
- Add a focused `editorial-rail` presentation in the existing global stylesheet.
- Reuse existing copy where it is accurate, shortening it only when needed for scanability.
- Reuse the existing letters image rather than adding an asset or making a remote request for a new image.
- Keep the navy, warm-paper, muted-blue, and restrained oxblood visual system.
- Preserve functional product browsing, the eight category tabs, local-product details, browser-local checkout, footer policies, and payment marks.

## Navigation and content behavior

- Keep the visible navigation links usable. The Letters, Journaling, and Ritual links will each target a meaningful point within the compact rail rather than leading to removed blank sections.
- The rail remains static editorial content; it adds no new data loading, checkout behavior, payment collection, external links, shipping promises, or product claims.
- Customer-facing copy remains English and avoids preview, test, and demo wording.

## Layout

### Desktop

- The rail occupies one normal section rhythm, not four full-screen-like bands.
- The primary editorial panel is a two-column grid: concise copy on the left and the existing writing image on the right.
- The image has a controlled landscape crop and shares the same restrained border treatment as the rest of the site.
- The assurance items sit below in a three-column row with icons, short headings, and one-line descriptions separated by hairline rules.

### Mobile

- The copy and image stack without clipping or horizontal overflow.
- The assurance items become a compact vertical list with separators.
- Heading size uses the existing responsive type scale but is capped below the current giant section-display treatment.

## Accessibility

- The decorative presentation keeps semantic heading order and uses the existing accessible icon behavior.
- The editorial image retains meaningful alternative text.
- Anchor destinations have scroll offset so fixed navigation does not cover their headings.
- No information is conveyed by color alone.

## Validation

- Add a focused unit contract test covering the consolidated rail and the absence of the retired tall-section structures.
- Run the focused test before and after implementation, then the full unit suite, lint, and TypeScript check.
- Render `/` at desktop and 390px widths, inspect the rail and navigation anchors, and save any screenshots only in `output/playwright/` without staging them.
