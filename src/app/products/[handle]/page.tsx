import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { findProductByHandle } from "@/commerce/catalog/queries";
import { products } from "@/data/catalog.generated";
import { ProductDetail } from "@/components/product-detail";
import { buildProductJsonLd } from "@/components/product-json-ld";

type ProductPageProps = {
  params: Promise<{ handle: string }>;
};

export function generateStaticParams() {
  return products.map(({ handle }) => ({ handle }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const product = findProductByHandle((await params).handle);
  if (!product) return {};
  return {
    title: `${product.title} | COBR FORTEX`,
    description: product.description,
  };
}

function configuredOrigin(): string {
  const value = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.origin;
  } catch {
    return "";
  }
}

export default async function ProductPage({ params }: ProductPageProps) {
  const product = findProductByHandle((await params).handle);
  if (!product) notFound();

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildProductJsonLd(product, configuredOrigin())) }}
      />
      <Suspense fallback={<main className="product-page" aria-label="Loading product details" />}>
        <ProductDetail product={product} />
      </Suspense>
    </>
  );
}
