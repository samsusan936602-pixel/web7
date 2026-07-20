# Local account, search, and checkout simulation design

## Goal

Add a believable storefront flow for search, account access, and checkout without creating real accounts, transmitting credentials, or processing payments.

## Scope

- `/search` provides an accessible product search across the existing 142-product catalog, including result counts, an empty state, and links to product pages.
- `/account` provides Sign in and Create account views with required-field and email-format validation. A successful submission stores a clearly labeled simulated session only in the current browser.
- The header search and account controls link to these routes.
- `/checkout` keeps the existing order summary and delivery fields, adds a simulated payment selection, and ends with a confirmation that identifies the order as a browser-local simulation.

## Interaction rules

- No password, payment detail, or account record is sent to a server.
- Account and checkout success messages explicitly say that they are simulated or browser-local.
- Search operates on the same catalog used by the shop grid, preserving all existing product routes and product data.
- Forms use labels, native field types, inline validation, keyboard submission, and visible focus states.

## Visual direction

Reuse the existing midnight, paper, moon-blue, and oxblood visual system. Each route uses a restrained two-column desktop layout where useful and a single-column mobile layout. The account page uses a card with a simple Sign in / Create account switch; checkout retains its existing editorial layout and adds a compact step indicator.

## Verification

- Unit tests assert that the two new routes, header links, search interaction, and explicit simulated-payment copy exist.
- Build all static routes successfully with the existing Next.js production build.
- Check search, account, and checkout at mobile and desktop viewports before deployment.

