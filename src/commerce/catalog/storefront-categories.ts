import type { ProductCategory } from "../domain/types";

/**
 * The eight category tabs the storefront presents. This list is a
 * presentation-layer choice and is intentionally decoupled from the
 * strict catalog's generated `categories` export so retired tabs can be
 * replaced without touching the strict pipeline output.
 */
export const storefrontCategories: ProductCategory[] = [
  "Fountain Pens",
  "Inks",
  "Ballpoint & Rollerball Pens",
  "Paper",
  "Desk Accessories",
  "Leather Accessories",
  "Stickers & Stamps",
  "Washi Tape",
];
