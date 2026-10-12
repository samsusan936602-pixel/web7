"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { products } from "@/data/catalog";
import { previewProducts, type LocalPreviewProduct } from "@/data/catalog.preview.generated";
import { getStorefrontProducts } from "@/commerce/catalog/storefront-products";
import type { Product } from "@/commerce/domain/types";
import { formatPrice } from "@/lib/format";

const catalog = getStorefrontProducts(products, previewProducts);

function isLocalProduct(product: Product | LocalPreviewProduct): product is LocalPreviewProduct {
  return !("handle" in product);
}

function productHref(product: Product | LocalPreviewProduct) {
  return isLocalProduct(product) ? `/products/local/${product.source}/${product.id}` : `/products/${product.handle}`;
}

export function SearchPage() {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const results = useMemo(() => catalog.filter((product) => {
    const searchable = [product.title, product.category, product.vendor ?? ""].join(" ").toLowerCase();
    return !normalizedQuery || searchable.includes(normalizedQuery);
  }), [normalizedQuery]);

  return (
    <main className="utility-page" aria-labelledby="search-heading">
      <div className="utility-layout">
        <section className="utility-intro">
          <p className="checkout-kicker">Catalog search</p>
          <h1 id="search-heading">Find your next page.</h1>
          <p>Search the full COBR FORTEX collection by product name, maker, or category.</p>
        </section>
        <aside className="utility-aside">
          <label className="utility-search-label" htmlFor="product-search">Search products</label>
          <input id="product-search" type="search" placeholder="Search products" value={query} onChange={(event) => setQuery(event.target.value)} autoFocus />
          <p aria-live="polite">{results.length} {results.length === 1 ? "product" : "products"} found</p>
        </aside>
      </div>
      <section className="search-results" aria-label="Search results">
        <h2>Search results</h2>
        {results.length ? <ul>{results.map((product) => <li key={isLocalProduct(product) ? `${product.source}-${product.id}` : product.id}><Link href={productHref(product)}><span>{product.category}</span><strong>{product.title}</strong><em>{formatPrice(product.price, product.currency)}</em></Link></li>)}</ul> : <p className="search-empty">No products match “{query}”. Try a different word.</p>}
      </section>
    </main>
  );
}
