"use client";

import { useState } from "react";
import { ProductCard } from "@/components/home-page";
import type { Product } from "@/commerce/domain/types";

const portrait = "/products/limited-edition-the-carousel-fountain-pen-malibu-blush/03-capped-pen.jpg";
const landscape = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1600' height='900' viewBox='0 0 1600 900'%3E%3Crect width='1600' height='900' fill='%23c8899b'/%3E%3C/svg%3E";

function fixture(overrides: Partial<Product> & Pick<Product, "id" | "title" | "stockStatus">): Product {
  return {
    handle: overrides.id, shopifyProductId: null, defaultVariantId: `${overrides.id}-variant`, category: "Fountain Pens",
    price: 24, currency: "USD", image: portrait, imageAlt: `${overrides.title} test fixture`, description: "A concise layout-test description.",
    materials: [], safetyNotes: [], tags: [],
    variants: [{ id: `${overrides.id}-variant`, sku: `TEST-${overrides.id}`, supplierSku: `TEST-${overrides.id}`, title: overrides.title,
      options: { Color: "Moon Blue" }, price: overrides.price ?? 24, currency: overrides.currency ?? "USD", available: overrides.stockStatus !== "sold-out" }],
    ...overrides
  };
}

const fixtures: Product[] = [
  fixture({ id: "short", title: "Ink", stockStatus: "in-stock", price: 9.99, image: landscape }),
  fixture({ id: "long", title: "The Extraordinarily Long Midnight Correspondence Fountain Pen Collection", stockStatus: "low-stock",
    price: 49.99, currency: "USD", compareAtPrice: 59.99, image: portrait,
    description: "A deliberately long description that spans several lines to verify that every action remains aligned across a demanding catalog row." }),
  fixture({ id: "sold", title: "Portrait Notebook", stockStatus: "sold-out", image: portrait, description: "Portrait source image." }),
  fixture({ id: "options", title: "Maximum Option Writing Set", stockStatus: "preorder", price: 39, image: landscape,
    description: "A full option set rendered through the production card component.", defaultVariantId: "options-variant",
    variants: [{ id: "options-variant", sku: "TEST-OPTIONS", supplierSku: "TEST-OPTIONS", title: "Maximum options",
      options: { Color: "Moon Blue", Size: "Large", Nib: "Fine", Set: "Complete" }, price: 39, currency: "USD", available: true }] })
];

export function CatalogLayoutFixture({ forceFallback = false }: { forceFallback?: boolean }) {
  const [added, setAdded] = useState("");
  return <main className={forceFallback ? "site catalog-layout-fixture force-grid-fallback" : "site catalog-layout-fixture"}>
    <section className="shop-section"><h1>Catalog layout fixture</h1><p role="status">{added}</p><div className="product-grid">
      {fixtures.map((product) => <ProductCard key={product.id} product={product} onAdd={(item) => setAdded(`Added ${item.title}`)} />)}
    </div></section>
  </main>;
}
