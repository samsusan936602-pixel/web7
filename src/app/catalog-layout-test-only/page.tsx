import { notFound } from "next/navigation";
import { CatalogLayoutFixture } from "@/components/catalog-layout-fixture";

export default async function CatalogLayoutTestPage({ searchParams }: { searchParams: Promise<{ fallback?: string }> }) {
  if (process.env.NODE_ENV === "production" || process.env.CATALOG_LAYOUT_TEST !== "1") notFound();
  const { fallback } = await searchParams;
  return <CatalogLayoutFixture forceFallback={fallback === "1"} />;
}
