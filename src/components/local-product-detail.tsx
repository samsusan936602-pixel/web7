"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { getLocalProductDetailCopy } from "@/commerce/catalog/local-product-detail-copy";
import type { LocalPreviewProduct } from "@/data/catalog.preview.generated";
import { useCart } from "@/commerce/cart/cart-provider";
import { formatPrice } from "@/lib/format";

export function LocalProductDetail({ product }: { product: LocalPreviewProduct }) {
  const { count, openCart, addVariant } = useCart();
  const localProductCopy = getLocalProductDetailCopy(product);
  const images = product.images.length ? product.images : [product.image];
  const [imageIndex, setImageIndex] = useState(0);
  const thumbnailRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectImage = useCallback((index: number) => {
    setImageIndex((index + images.length) % images.length);
  }, [images.length]);

  const selectAndFocusThumbnail = useCallback((index: number) => {
    const nextIndex = (index + images.length) % images.length;
    setImageIndex(nextIndex);
    thumbnailRefs.current[nextIndex]?.focus();
  }, [images.length]);

  const currentImage = images[imageIndex] ?? images[0];

  return (
    <main className="product-page" data-catalog-status="local-generated">
      <header className="product-page-header">
        <Link className="brand-mark" href="/" aria-label="COBR FORTEX home"><span>COBR</span><span>FORTEX</span></Link>
        <button className="bag-button" type="button" aria-label="Open shopping bag" onClick={openCart}>
          Bag <span>{count}</span>
        </button>
      </header>

      <div className="product-detail-layout">
        <section className="product-gallery" aria-label="Product gallery">
          <div
            className="product-gallery-main"
            data-testid="product-gallery-main"
            data-image-index={imageIndex}
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") selectImage(imageIndex + 1);
              if (event.key === "ArrowLeft") selectImage(imageIndex - 1);
            }}
          >
            <Image src={currentImage} alt={product.imageAlt} fill sizes="(max-width: 980px) 100vw, 55vw" priority />
          </div>
          {images.length > 1 ? (
            <div className="product-thumbnails" aria-label="Choose product image">
              {images.map((image, index) => (
                <button
                  ref={(element) => { thumbnailRefs.current[index] = element; }}
                  type="button"
                  key={image}
                  aria-label={`View product image ${index + 1}`}
                  aria-pressed={index === imageIndex}
                  onClick={() => selectImage(index)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") {
                      event.preventDefault();
                      selectAndFocusThumbnail(index + 1);
                    }
                    if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      selectAndFocusThumbnail(index - 1);
                    }
                  }}
                >
                  <Image src={image} alt="" width={96} height={96} />
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <article className="product-facts">
          <nav aria-label="Breadcrumb">
            <Link href="/">Store</Link> / <Link href="/#shop">{product.category}</Link>
          </nav>
          <p className="product-eyebrow">{product.category}</p>
          <h1>{product.title}</h1>
          <p className="product-detail-price" data-currency={product.currency}>{formatPrice(product.price, product.currency)}</p>
          <p className="product-detail-description">{localProductCopy.description}</p>

          <div className="product-status" aria-label="Product availability and order limit">
            <p className="variant-available">{product.stockStatus === "low-stock" ? "Few left" : "In stock"}</p>
            <p className="product-sku">Order limit: <strong>{product.inventoryLimit} per order</strong></p>
          </div>
          <button
            className="primary-cta product-add"
            type="button"
            aria-label={`Add ${product.title} to bag`}
            onClick={(event) => addVariant(product.localVariantId, event.currentTarget)}
          >
            Add to bag
          </button>

          <section className="product-local-details" aria-labelledby="product-details-heading">
            <h2 id="product-details-heading">Details</h2>
            <dl>
              {localProductCopy.details.map((detail) => (
                <div key={detail.label}>
                  <dt>{detail.label}</dt>
                  <dd>{detail.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </article>
      </div>
    </main>
  );
}
