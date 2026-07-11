"use client";

import { useState } from "react";
import { ProductCard } from "@/components/home-page";
import type { Product } from "@/commerce/domain/types";

const portrait = "/products/limited-edition-the-carousel-fountain-pen-malibu-blush/03-capped-pen.jpg";
const landscape = "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1600&q=85";

function fixture(overrides: Partial<Product> & Pick<Product, "id" | "title" | "stockStatus">): Product {
  return {
    handle: overrides.id,
    shopifyProductId: null,
    defaultVariantId: `${overrides.id}-variant`,
    category: "Desk Writing",
    price: 24,
    image: portrait,
    imageAlt: `${overrides.title} test fixture`,
    description: "A concise layout-test description.",
    materials: [],
    safetyNotes: [],
    tags: [],
    variants: [{
      id: `${overrides.id}-variant`, sku: `TEST-${overrides.id}`, supplierSku: `TEST-${overrides.id}`,
      title: overrides.title, options: { Color: "Moon Blue" }, price: overrides.price ?? 24, available: overrides.stockStatus !== "sold-out"
    }],
    ...overrides
  };
}

const fixtures: Product[] = [
  fixture({ id: "short", title: "Ink", stockStatus: "in-stock", price: 9.99, image: landscape }),
  fixture({
    id: "long", title: "The Extraordinarily Long Midnight Correspondence Fountain Pen Collection",
    stockStatus: "low-stock", price: 49.99, compareAtPrice: 59.99, image: portrait,
    description: "A deliberately long description that spans several lines to verify that every action remains aligned across a demanding catalog row."
  }),
  fixture({ id: "sold", title: "Portrait Notebook", stockStatus: "sold-out", image: portrait, description: "Portrait source image." }),
  fixture({
    id: "options", title: "Maximum Option Writing Set", stockStatus: "preorder", price: 39, image: landscape,
    description: "A full option set rendered through the production card component.",
    variants: [{
      id: "options-variant", sku: "TEST-OPTIONS", supplierSku: "TEST-OPTIONS", title: "Maximum options",
      options: { Color: "Moon Blue", Size: "Large", Nib: "Fine", Set: "Complete" }, price: 39, available: true
    }],
    defaultVariantId: "options-variant"
  })
];

export function CatalogLayoutFixture({ forceFallback = false }: { forceFallback?: boolean }) {
  const [added, setAdded] = useState("");
  return (
    <main className={forceFallback ? "site catalog-layout-fixture force-grid-fallback" : "site catalog-layout-fixture"}>
      <section className="shop-section">
        <h1>Catalog layout fixture</h1>
        <p role="status">{added}</p>
        <div className="product-grid">
          {fixtures.map((product) => <ProductCard key={product.id} product={product} onAdd={(item) => setAdded(`Added ${item.title}`)} />)}
        </div>
      </section>
    </main>
  );
}
