import { CatalogLayoutFixture } from "./fixture-client";

export default async function CatalogLayoutTestPage({ searchParams }: { searchParams: Promise<{ fallback?: string }> }) {
  const { fallback } = await searchParams;
  return <CatalogLayoutFixture forceFallback={fallback === "1"} />;
}
