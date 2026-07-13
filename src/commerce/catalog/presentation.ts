import type { Product } from "../domain/types.ts";
import type { ProductVariant } from "../../data/catalog.schema.ts";

export const CHECKOUT_PREVIEW_LABEL = "Preview checkout unavailable";
export const CHECKOUT_PREVIEW_MESSAGE = "Preview only — checkout is not active.";

function isConcept(product: Product): boolean {
  return product.catalogStatus === "local-concept";
}

const LICENSE_LABELS: Record<string, string> = {
  "cc0-1.0": "CC0 1.0",
  "cc-by-4.0": "CC BY 4.0",
  "cc-by-sa-4.0": "CC BY-SA 4.0",
};

export function getProductImageAttribution(product: Product): {
  creator: string;
  sourcePageUrl: string;
  licenseId: string;
  licenseUrl: string;
} | null {
  if (!isConcept(product)) return null;
  const image = product.images?.[0];
  if (!image?.creator || !image.sourcePageUrl || !image.licenseId || !image.licenseUrl) return null;
  return {
    creator: image.creator,
    sourcePageUrl: image.sourcePageUrl,
    licenseId: LICENSE_LABELS[image.licenseId] ?? image.licenseId.toUpperCase(),
    licenseUrl: image.licenseUrl,
  };
}

export function getProductStatusLabel(product: Product): string {
  if (isConcept(product)) return "Local concept preview";
  if (product.stockStatus === "low-stock") return "Few left";
  if (product.stockStatus === "preorder") return "Preorder";
  if (product.stockStatus === "sold-out") return "Sold out";
  return "In stock";
}

export function getProductStatusDataValue(product: Product): Product["stockStatus"] | "preview" {
  return isConcept(product) ? "preview" : product.stockStatus;
}

export function getProductStatusAriaLabel(product: Product): string {
  return isConcept(product)
    ? "Concept preview selection and internal SKU"
    : "Product availability and local SKU";
}

export function getVariantStatusLabel(product: Product, variant: ProductVariant): string {
  if (isConcept(product)) return variant.available ? "Preview selection" : "Preview option unavailable";
  return variant.available ? "Available" : "Unavailable";
}

export function getProductAddLabel(product: Product): string {
  if (isConcept(product)) return "Add to preview bag";
  return product.stockStatus === "sold-out" ? "Sold out" : "Add to bag";
}

export function getProductAddAriaLabel(product: Product, variant: ProductVariant): string {
  const variantLabel = (variant.options["Nib Size"] ?? variant.title).split(" ")[0];
  return isConcept(product)
    ? "Add " + variantLabel + " to preview bag"
    : "Add " + variantLabel + " to bag";
}

export function getSkuLabel(product: Product): string {
  return isConcept(product) ? "Internal concept SKU" : "Local catalog SKU";
}
