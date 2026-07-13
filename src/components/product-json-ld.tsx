import type { Product } from "@/commerce/domain/types";
import type { ProductVariant } from "@/data/catalog.schema";

type ProductJsonLd = {
  "@context": "https://schema.org";
  "@type": "Product";
  name: string;
  description: string;
  image: string[];
  brand: { "@type": "Brand"; name: string };
  offers?: Array<{
    "@type": "Offer";
    sku: string;
    price: string;
    priceCurrency: string;
    availability: "https://schema.org/InStock" | "https://schema.org/OutOfStock";
  }>;
};

function joinOrigin(origin: string, path: string): string {
  if (!origin) return path;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return path;
    return `${parsed.origin}/${path.replace(/^\//, "")}`;
  } catch {
    return path;
  }
}

/** Shared pure projection for URL-driven PDP variant selection. */
export function resolveProductDetailVariant(
  product: Product,
  requestedVariantId?: string,
): ProductVariant | undefined {
  const variants = product.variants ?? [];
  return variants.find(({ id, available }) => id === requestedVariantId && available)
    ?? variants.find(({ id, available }) => id === product.defaultVariantId && available)
    ?? variants.find(({ available }) => available);
}

export function buildProductJsonLd(product: Product, origin: string): ProductJsonLd {
  const base: ProductJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description,
    image: (product.images ?? []).map(({ src }) => joinOrigin(origin, src)),
    brand: { "@type": "Brand", name: product.vendor ?? "" },
  };
  if (product.catalogStatus === "local-concept") return base;
  return {
    ...base,
    offers: (product.variants ?? []).map((variant) => ({
      "@type": "Offer",
      sku: variant.sku,
      price: variant.price.toFixed(2),
      priceCurrency: variant.currency,
      availability: variant.available
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    })),
  };
}
