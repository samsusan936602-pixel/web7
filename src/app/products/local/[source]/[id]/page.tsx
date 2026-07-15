import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { previewProducts } from "@/data/catalog.preview.generated";
import { LocalProductDetail } from "@/components/local-product-detail";

type LocalProductPageProps = {
  params: Promise<{ source: string; id: string }>;
};

export function generateStaticParams() {
  return previewProducts.map(({ source, id }) => ({ source, id }));
}

function findLocalProduct(source: string, id: string) {
  return previewProducts.find((product) => product.source === source && product.id === id);
}

export async function generateMetadata({ params }: LocalProductPageProps): Promise<Metadata> {
  const { source, id } = await params;
  const product = findLocalProduct(source, id);
  if (!product) return {};
  return {
    title: `${product.title} | SLOW PAPER`,
    description: `${product.category} by ${product.vendor}.`,
  };
}

export default async function LocalProductPage({ params }: LocalProductPageProps) {
  const { source, id } = await params;
  const product = findLocalProduct(source, id);
  if (!product) notFound();

  return <LocalProductDetail product={product} />;
}
