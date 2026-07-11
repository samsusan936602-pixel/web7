import type { Product } from "@/commerce/domain/types";

type ProductJsonLd = {
  "@context": "https://schema.org";
  "@type": "Product";
  name: string;
  description: string;
  image: string[];
  brand: { "@type": "Brand"; name: string };
  offers: Array<{
    "@type": "Offer";
    sku: string;
    price: string;
    priceCurrency: "USD";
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

export function buildProductJsonLd(product: Product, origin: string): ProductJsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description,
    image: (product.images ?? []).map(({ src }) => joinOrigin(origin, src)),
    brand: { "@type": "Brand", name: product.vendor ?? "" },
    offers: (product.variants ?? []).map((variant) => ({
      "@type": "Offer",
      sku: variant.sku,
      price: variant.price.toFixed(2),
      priceCurrency: "USD",
      availability: variant.available
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    })),
  };
}
