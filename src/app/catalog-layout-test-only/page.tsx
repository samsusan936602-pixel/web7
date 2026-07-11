import { notFound } from "next/navigation";
import { CatalogLayoutFixture } from "@/components/catalog-layout-fixture";

export default function CatalogLayoutTestPage() {
  if (process.env.CATALOG_LAYOUT_TEST !== "1") notFound();
  return <CatalogLayoutFixture />;
}
