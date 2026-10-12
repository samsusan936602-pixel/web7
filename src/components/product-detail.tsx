"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Product } from "@/commerce/domain/types";
import { useCart } from "@/commerce/cart/cart-provider";
import { formatPrice } from "@/lib/format";
import { resolveProductDetailVariant } from "@/components/product-json-ld";
import { getOptionValues, getSelectableOptionNames, isOptionValueAvailable, selectVariantForOption } from "@/commerce/catalog/variant-selection";
import { getProductAddAriaLabel, getProductAddLabel, getProductImageAttribution, getProductStatusAriaLabel, getProductStatusLabel, getSkuLabel, getVariantStatusLabel } from "@/commerce/catalog/presentation";

export function ProductDetail({
  product,
}: {
  product: Product;
}) {
  const variants = product.variants ?? [];
  const images = product.images ?? [];
  const searchParams = useSearchParams();
  const requestedVariantId = searchParams.get("variant") ?? "";
  const variant = resolveProductDetailVariant(product, requestedVariantId)!;
  const selectableOptionNames = getSelectableOptionNames(variants);
  const initialImage = Math.max(0, images.findIndex(({ id }) => id === variant.imageId));
  const [imageIndex, setImageIndex] = useState(initialImage);
  const [zoomed, setZoomed] = useState(false);
  const { count, openCart, addVariant } = useCart();
  const zoomTriggerRef = useRef<HTMLButtonElement>(null);
  const closeZoomRef = useRef<HTMLButtonElement>(null);
  const pointerStartRef = useRef<number | null>(null);
  const thumbnailRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const closeZoom = useCallback(() => {
    setZoomed(false);
    window.requestAnimationFrame(() => zoomTriggerRef.current?.focus({ preventScroll: true }));
  }, []);

  const selectImage = useCallback((index: number) => {
    setImageIndex((index + images.length) % images.length);
  }, [images.length]);

  const selectAndFocusThumbnail = useCallback((index: number) => {
    const nextIndex = (index + images.length) % images.length;
    setImageIndex(nextIndex);
    thumbnailRefs.current[nextIndex]?.focus();
  }, [images.length]);

  useEffect(() => {
    if (requestedVariantId !== variant.id) {
      const url = new URL(window.location.href);
      url.searchParams.set("variant", variant.id);
      window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
    }
  }, [requestedVariantId, variant.id]);

  useEffect(() => {
    if (!zoomed) return;
    closeZoomRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeZoom();
      } else if (event.key === "Tab") {
        event.preventDefault();
        closeZoomRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [closeZoom, zoomed]);

  const chooseVariant = (next: (typeof variants)[number]) => {
    if (!next.available) return;
    const nextImage = images.findIndex(({ id }) => id === next.imageId);
    if (nextImage >= 0) setImageIndex(nextImage);
    const url = new URL(window.location.href);
    url.searchParams.set("variant", next.id);
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  };

  const currentImage = images[imageIndex];
  const imageAttribution = getProductImageAttribution(product);

  return (
    <main className="product-page" data-catalog-status={product.catalogStatus ?? "audited"}>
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
            onPointerDown={(event) => { pointerStartRef.current = event.clientX; }}
            onPointerUp={(event) => {
              if (pointerStartRef.current === null) return;
              const distance = event.clientX - pointerStartRef.current;
              if (Math.abs(distance) >= 50) selectImage(imageIndex + (distance < 0 ? 1 : -1));
              pointerStartRef.current = null;
            }}
          >
            <Image src={currentImage.src} alt={currentImage.alt} width={currentImage.width} height={currentImage.height} priority />
            <button ref={zoomTriggerRef} className="gallery-zoom" type="button" aria-label="Zoom product image" onClick={() => setZoomed(true)}>Zoom</button>
          </div>
          <div className="product-thumbnails" aria-label="Choose product image">
            {images.map((image, index) => (
              <button
                ref={(element) => { thumbnailRefs.current[index] = element; }}
                type="button"
                key={image.id}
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
                <Image src={image.src} alt="" width={96} height={96} />
              </button>
            ))}
          </div>
        </section>

        <article className="product-facts">
          <nav aria-label="Breadcrumb">
            <Link href="/">Store</Link> / <Link href="/#shop">{product.category}</Link>
          </nav>
          <p className="product-eyebrow">{product.vendor}</p>
          {product.catalogStatus === "local-concept"
            ? <p className="product-concept-label">{getProductStatusLabel(product)}</p>
            : null}
          <h1>{product.title}</h1>
          <p className="product-detail-price" data-currency={variant.currency}>{formatPrice(variant.price, variant.currency)}</p>
          <p className="product-detail-description">{product.description}</p>

          {selectableOptionNames.map((optionName) => (
            <fieldset className="variant-picker" key={optionName}>
              <legend>{optionName}</legend>
              <div>
                {getOptionValues(variants, optionName).map((value) => {
                  const next = selectVariantForOption(variants, variant, optionName, value);
                  const available = isOptionValueAvailable(variants, variant, optionName, value);
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={variant.options[optionName] === value}
                      disabled={!available || !next}
                      onClick={() => next && chooseVariant(next)}
                    >{value}</button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {variants.filter(({ available }) => !available).map((option) => (
            <p className="variant-unavailable" key={option.id}>{option.options["Nib Size"] ?? Object.values(option.options).join(" / ")} is unavailable.</p>
          ))}
          <div className="product-status" aria-label={getProductStatusAriaLabel(product)}>
            <p className={variant.available ? "variant-available" : "variant-unavailable"}>
              {getVariantStatusLabel(product, variant)}
            </p>
            <p className="product-sku">{getSkuLabel(product)}: <strong>{variant.sku}</strong></p>
          </div>
          <button className="primary-cta product-add" type="button" aria-label={getProductAddAriaLabel(product, variant)} onClick={(event) => addVariant(variant.id, event.currentTarget)}>
            {getProductAddLabel(product)}
          </button>

          <section className="product-source-facts">
            <h2>Materials</h2>
            <ul>{product.materials.length
              ? product.materials.map((material) => <li key={material}>{material}</li>)
              : <li>Not finalized for this local concept.</li>}</ul>
            <h2>Specifications</h2>
            <dl>{product.specifications?.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
            <h2>Source notes</h2>
            <p>{product.catalogStatus === "local-concept"
              ? ["This local concept preview does not represent stocked inventory.", ...product.safetyNotes].join(" ")
              : product.safetyNotes.length ? product.safetyNotes.join(" ") : "No additional source warnings were recorded for this product."}</p>
            {imageAttribution ? (
              <>
                <h2>Image credit</h2>
                <p className="product-image-credit">
                  Visual direction by {imageAttribution.creator}.{" "}
                  <a href={imageAttribution.sourcePageUrl} target="_blank" rel="noreferrer">Source image</a>{" "}
                  ·{" "}<a href={imageAttribution.licenseUrl} target="_blank" rel="noreferrer">{imageAttribution.licenseId}</a>
                </p>
              </>
            ) : null}
          </section>
        </article>
      </div>

      {zoomed ? (
        <div className="zoom-backdrop">
          <section className="zoom-dialog" role="dialog" aria-modal="true" aria-label="Zoomed product image">
            <button ref={closeZoomRef} className="icon-button zoom-close" type="button" aria-label="Close zoomed image" onClick={closeZoom}>Close</button>
            <Image src={currentImage.src} alt={currentImage.alt} width={currentImage.width} height={currentImage.height} />
          </section>
        </div>
      ) : null}
    </main>
  );
}
