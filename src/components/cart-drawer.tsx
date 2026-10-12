"use client";

import { EnvelopeSimple, X } from "@phosphor-icons/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useCart } from "@/commerce/cart/cart-provider";
import { formatPrice } from "@/lib/format";
import { shippingFee } from "@/lib/shipping";

const focusableSelector = "button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

export function CartDrawer() {
  const { items, count, subtotal, currency, isOpen, announcement, announcementSequence, closeCart, setQuantity, removeVariant } = useCart();
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeCart();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>(focusableSelector) ?? []);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeIsInside = drawerRef.current?.contains(document.activeElement) ?? false;
      if (!activeIsInside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeCart]);

  return (
    <>
      <p className="sr-only" aria-live="polite" data-cart-announcement data-announcement-sequence={announcementSequence}>
        <span key={announcementSequence}>{announcement}</span>
      </p>
      {isOpen ? (
    <aside
      ref={drawerRef}
      className="cart-drawer"
      aria-label="Shopping bag"
    >
      <div className="cart-backdrop" data-cart-backdrop aria-hidden="true" onClick={closeCart} />
      <div className="cart-dialog" role="dialog" aria-modal="true" aria-labelledby="shopping-bag-heading">
      <div className="cart-header">
        <div>
          <p>Local bag</p>
          <h2 id="shopping-bag-heading">Shopping bag</h2>
          <p>{count} item{count === 1 ? "" : "s"}</p>
        </div>
        <button ref={closeRef} className="icon-button" onClick={closeCart} aria-label="Close shopping bag">
          <X size={20} weight="bold" />
        </button>
      </div>

      {items.length ? (
        <div className="cart-lines">
          {items.map(({ line, product, variant, lineTotal }) => (
            <article key={line.localVariantId} className="cart-line">
              <Image src={product.image} alt="" width={86} height={104} />
              <div>
                <h3>{product.title}</h3>
                <p className="cart-variant">{variant.title}</p>
                {Object.entries(variant.options).map(([name, value]) => (
                  <p className="cart-variant-option" key={name}><span>{name}:</span> <span>{value}</span></p>
                ))}
                <p className="cart-sku">{variant.sku}</p>
                <p className="cart-price" data-currency={variant.currency}>{formatPrice(lineTotal, variant.currency)}</p>
                <div className="cart-line-actions">
                  <div className="quantity-control">
                    <button onClick={() => {
                      setQuantity(line.localVariantId, line.quantity - 1);
                      if (line.quantity === 1) closeRef.current?.focus();
                    }} aria-label="Decrease quantity">-</button>
                    <span>{line.quantity}</span>
                    <button onClick={() => setQuantity(line.localVariantId, line.quantity + 1)} aria-label="Increase quantity">+</button>
                  </div>
                  <button className="remove-line" onClick={() => {
                    removeVariant(line.localVariantId);
                    closeRef.current?.focus();
                  }}>
                    Remove {product.title}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-cart">
          <EnvelopeSimple size={34} weight="regular" />
          <h3>Your bag is waiting for paper.</h3>
          <p>Add a desk favorite to your bag.</p>
        </div>
      )}

      {items.length ? <div className="cart-footer">
        <div><span>Subtotal</span><strong data-currency={currency ?? "USD"}>{formatPrice(subtotal, currency ?? "USD")}</strong></div>
        <div><span>Shipping</span><strong>{shippingFee(subtotal) === 0 ? "Free" : formatPrice(shippingFee(subtotal), "USD")}</strong></div>
        <div><span>Total before tax</span><strong>{formatPrice(subtotal + shippingFee(subtotal), "USD")}</strong></div>
        <p>15-day delivery · Free shipping on $70+</p>
        <Link className="cart-checkout wide" href="/checkout" onClick={closeCart}>Checkout</Link>
      </div> : null}
      </div>
    </aside>
      ) : null}
    </>
  );
}
