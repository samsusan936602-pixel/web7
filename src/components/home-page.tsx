"use client";

import {
  AnimatePresence,
  motion,
  useReducedMotion
} from "motion/react";
import {
  ArrowRight,
  CaretRight,
  Cookie,
  MagnifyingGlass,
  Notebook,
  Package,
  PenNib,
  Plus,
  SealCheck,
  ShieldCheck,
  ShoppingBagOpen,
  Truck,
  UserCircle,
} from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { products } from "@/data/catalog";
import { siAmericanexpress, siApplepay, siMastercard, siPaypal, siVisa, type SimpleIcon } from "simple-icons";
import { storefrontCategories } from "@/commerce/catalog/storefront-categories";
import { getStorefrontProducts } from "@/commerce/catalog/storefront-products";
import { previewProducts, type LocalPreviewProduct } from "@/data/catalog.preview.generated";
import { policies } from "@/data/policies";
import type { Product, ProductCategory } from "@/commerce/domain/types";
import { formatPrice } from "@/lib/format";
import { useCart } from "@/commerce/cart/cart-provider";
import { getProductAddLabel, getProductStatusDataValue, getProductStatusLabel } from "@/commerce/catalog/presentation";

const catalogProducts = getStorefrontProducts(products, previewProducts);

const paymentMethods: Array<{ label: string; icon: SimpleIcon; color?: string }> = [
  { label: "Visa", icon: siVisa },
  { label: "Mastercard", icon: siMastercard },
  { label: "American Express", icon: siAmericanexpress },
  { label: "PayPal", icon: siPaypal },
  { label: "Apple Pay", icon: siApplepay, color: "var(--paper)" },
];

const categoryCopy: Record<ProductCategory, { heading: string; description: string }> = {
  "Fountain Pens": { heading: "Fountain Pens", description: "Fountain pens and local concepts for the work at hand." },
  Inks: { heading: "Inks", description: "Ink selections and local concepts, gathered by category." },
  "Ballpoint & Rollerball Pens": { heading: "Ballpoint & Rollerball Pens", description: "Everyday writing concepts, gathered by category." },
  Paper: { heading: "Paper", description: "Paper concepts for correspondence and notes." },
  "Desk Accessories": { heading: "Desk Accessories", description: "Tools and concepts for a considered workspace." },
  "Leather Accessories": { heading: "Leather Accessories", description: "Leather accessory concepts, gathered by category." },
  "Refills & Converters": { heading: "Refills & Converters", description: "Refill and converter concepts, gathered by category." },
  "Gift Sets": {
    heading: "Gift Sets",
    description: "Gift concepts selected for giving.",
  },
  "Stickers & Stamps": { heading: "Stickers & Stamps", description: "Stickers and stamps for letters, plans, and journals." },
  "Washi Tape": { heading: "Washi Tape", description: "Decorative tapes for wrapping, journaling, and repair." },
};

export function ProductCard({ product, onAdd }: { product: Product; onAdd: (product: Product) => void }) {
  const soldOut = product.catalogStatus !== "local-concept" && product.stockStatus === "sold-out";
  const productHref = `/products/${product.handle}`;

  return (
    <motion.article className="product-card" data-stock-status={getProductStatusDataValue(product)} data-catalog-status={product.catalogStatus ?? "audited"}>
      <Link className="product-media" href={productHref} aria-label={`View ${product.title}`}>
        <Image src={product.image} alt={product.imageAlt} fill sizes="(max-width: 640px) 100vw, (max-width: 980px) 50vw, 25vw" />
        <span className="stock-chip">{getProductStatusLabel(product)}</span>
      </Link>
      <div className="product-card-content">
        <div className="product-title-row">
          <p>{product.category}</p>
          <h3><Link className="product-title-link" href={productHref}>{product.title}</Link></h3>
        </div>
        <div className="product-price-row">
          <strong>{formatPrice(product.price, product.currency)}</strong>
          {product.compareAtPrice ? <del>{formatPrice(product.compareAtPrice, product.currency)}</del> : null}
        </div>
      </div>
      <button className="add-button" disabled={soldOut} onClick={() => onAdd(product)}>
        <Plus size={17} weight="bold" />
        {getProductAddLabel(product)}
      </button>
    </motion.article>
  );
}

export function LocalPreviewProductCard({ product }: { product: LocalPreviewProduct }) {
  const { addVariant } = useCart();
  const productHref = `/products/local/${product.source}/${product.id}`;

  function addToBag() {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    addVariant(product.localVariantId, trigger);
  }

  return (
    <motion.article className="product-card" data-catalog-status="local-generated" data-stock-status={product.stockStatus}>
      <Link className="product-media" href={productHref} aria-label={`View ${product.title}`}>
        <Image src={product.image} alt={product.imageAlt} fill sizes="(max-width: 640px) 100vw, (max-width: 980px) 50vw, 25vw" />
        <span className="stock-chip">{product.stockStatus === "low-stock" ? "Low stock" : "In stock"}</span>
      </Link>
      <div className="product-card-content">
        <div className="product-title-row">
          <p>{product.category}</p>
          <h3><Link className="product-title-link" href={productHref}>{product.title}</Link></h3>
        </div>
        <p className="product-maker">{product.vendor}</p>
        <div className="product-price-row">
          <strong>{formatPrice(product.price, product.currency)}</strong>
        </div>
      </div>
      <button className="add-button" type="button" onClick={addToBag}>
        <Plus size={17} weight="bold" />
        Add to bag
      </button>
    </motion.article>
  );
}

function isLocalPreviewProduct(product: Product | LocalPreviewProduct): product is LocalPreviewProduct {
  return !("handle" in product);
}

export function HomePage() {
  const reduceMotion = useReducedMotion();
  const { count: cartCount, isOpen: cartOpen, openCart, addVariant } = useCart();
  const [activeCategory, setActiveCategory] = useState<ProductCategory>(
    storefrontCategories[0] ?? "Fountain Pens"
  );
  const [cookieVisible, setCookieVisible] = useState(true);

  const filteredProducts = useMemo(
    () => catalogProducts.filter((product) => product.category === activeCategory),
    [activeCategory]
  );

  const reveal = () => ({});

  function addToCart(product: Product) {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (product.defaultVariantId) addVariant(product.defaultVariantId, trigger);
  }

  function browseFountainPens() {
    setActiveCategory("Fountain Pens");
    requestAnimationFrame(() => {
      const shop = document.getElementById("shop");
      shop?.focus({ preventScroll: true });
      shop?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
  }

  function revealCategory(event: React.FocusEvent<HTMLButtonElement>) {
    event.currentTarget.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "nearest",
      inline: "nearest",
    });
  }

  return (
    <main className="site">
      <header className="site-header">
        <a className="brand-mark" href="#top" aria-label="SLOW PAPER home">
          <span>SLOW</span>
          <span>PAPER</span>
        </a>

        <nav className="desktop-nav" aria-label="Primary navigation">
          <a href="#shop">Shop</a>
          <a href="#letters">Letters</a>
          <a href="#journaling">Journaling</a>
          <a href="#kits">Ritual</a>
          <a href="#policies">Policies</a>
        </nav>

        <div className="header-actions">
          <button className="icon-button" aria-label="Search">
            <MagnifyingGlass size={20} weight="regular" />
          </button>
          <button className="icon-button" aria-label="Account">
            <UserCircle size={21} weight="regular" />
          </button>
          <button className="bag-button" onClick={openCart} aria-label="Open shopping bag">
            <ShoppingBagOpen size={20} weight="regular" />
            <span>{cartCount}</span>
          </button>
        </div>
      </header>

      <section className="hero" id="top">
        <Image
          className="hero-image"
          src="https://images.unsplash.com/photo-1774891937579-53b8cd45516f?auto=format&fit=crop&w=2200&q=90"
          alt="A sealed envelope with wax and letter-writing supplies."
          fill
          priority
          sizes="100vw"
        />
        <div className="hero-vignette" />

        <div className="hero-copy">
          <h1>SLOW PAPER</h1>
          <p className="hero-line">Make room for words that stay.</p>
          <p className="hero-subline">Stationery for letters, journals and everyday notes.</p>
          <div className="hero-ctas">
            <a className="primary-cta" href="#shop">
              Shop new arrivals
              <ArrowRight size={18} weight="bold" />
            </a>
            <a className="secondary-cta" href="#kits">
              Shape a writing ritual
            </a>
          </div>
        </div>

        <div className="hero-detail">
          <span>Current drop</span>
          <strong>Letters After Midnight</strong>
          <p>Oxblood seals, moon blue margins, and paper that makes a reply feel inevitable.</p>
        </div>
      </section>

      <section className="category-dock" aria-label="Shop categories">
        {storefrontCategories.map((category) => {
          return (
            <button
              key={category}
              aria-pressed={activeCategory === category}
              className={activeCategory === category ? "category-tab active" : "category-tab"}
              onClick={() => setActiveCategory(category)}
              onFocus={revealCategory}
            >
              <span>{category}</span>
            </button>
          );
        })}
      </section>

      <motion.section className="shop-section" id="shop" tabIndex={-1} {...reveal()}>
        <div className="section-heading compact catalog-heading">
          <div>
            <h2>{categoryCopy[activeCategory].heading}</h2>
            <p>{categoryCopy[activeCategory].description}</p>
          </div>
          <p className="result-count" role="status" aria-live="polite" aria-atomic="true">
            {filteredProducts.length} {filteredProducts.length === 1 ? "product" : "products"}
          </p>
        </div>

        {filteredProducts.length ? (
          <div className="product-grid" data-product-count={filteredProducts.length}>
            {filteredProducts.map((product) => isLocalPreviewProduct(product)
              ? <LocalPreviewProductCard product={product} key={product.id} />
              : <ProductCard product={product} onAdd={addToCart} key={product.id} />
            )}
          </div>
        ) : (
          <div className="catalog-empty-state">
            <p>No products are listed in this category yet.</p>
            <button className="secondary-cta" type="button" onClick={browseFountainPens}>Browse Fountain Pens</button>
          </div>
        )}
      </motion.section>

      <motion.section className="letters-section" id="letters" {...reveal()}>
        <div className="letter-panel">
          <div className="letter-copy">
            <h2>The writing ritual, given room.</h2>
            <p>
              Begin with a clear surface, unhurried attention, and a writing tool that feels comfortable in hand.
            </p>
            <a href="#kits" className="text-link">
              Explore the ritual
              <CaretRight size={17} weight="bold" />
            </a>
          </div>
          <div className="letter-stack" aria-hidden="true">
            <Image
              src="https://images.unsplash.com/photo-1774891937561-da8dd95bd9c9?auto=format&fit=crop&w=1200&q=85"
              alt=""
              width={900}
              height={720}
            />
            <Image
              src="https://images.unsplash.com/photo-1560867486-c5c696b93505?auto=format&fit=crop&w=1000&q=85"
              alt=""
              width={520}
              height={420}
            />
          </div>
        </div>
      </motion.section>

      <motion.section className="kit-section" id="kits" data-presentation="typography-led" {...reveal()}>
        <div className="kit-control">
          <h2>Make room for the page.</h2>
        </div>

        <div className="kit-builder">
          <div className="editorial-lead">
            <p>Notes on attention</p>
            <blockquote>“A page asks for less speed and more notice.”</blockquote>
          </div>
          <div className="kit-details">
            <p>A simple writing ritual</p>
            <h3>Begin with attention.</h3>
            <p className="editorial-copy">
              Clear a small place at the desk. Choose the thought worth keeping, then write slowly enough to notice the words.
            </p>
          </div>
        </div>
      </motion.section>

      <motion.section className="journaling-section" id="journaling" {...reveal()}>
        <div className="section-heading">
          <h2>For journals that keep evidence of a life.</h2>
          <p>
            Planner pages, stickers, tape, tabs, and writing tools that make daily notes feel less disposable.
          </p>
        </div>
        <div className="journal-grid">
          <article>
            <Notebook size={28} weight="regular" />
            <h3>Lay-flat paper</h3>
            <p>Thread-sewn journals and planner spreads designed for long sessions.</p>
          </article>
          <article>
            <SealCheck size={28} weight="regular" />
            <h3>Collectible details</h3>
            <p>Seals, labels, and seasonal sheets create repeatable drop moments.</p>
          </article>
          <article>
            <PenNib size={28} weight="regular" />
            <h3>Desk writing</h3>
            <p>Pens, inks, pouches, and stands keep the category open for higher AOV.</p>
          </article>
        </div>
      </motion.section>

      <motion.section className="trust-section" {...reveal()}>
        <div>
          <ShieldCheck size={26} weight="regular" />
          <h3>Privacy by design</h3>
          <p>Nonessential analytics and marketing remain off.</p>
        </div>
        <div>
          <Truck size={26} weight="regular" />
          <h3>Honest store status</h3>
          <p>Browser-local order records only. Payment, shipping, and support are unavailable.</p>
        </div>
        <div>
          <Package size={26} weight="regular" />
          <h3>Source-backed product facts</h3>
          <p>Materials, specifications, variants, availability, and source notes are shown only when recorded.</p>
        </div>
      </motion.section>

      <motion.section className="newsletter-section" {...reveal()}>
        <div>
          <h2>Send yourself a better inbox.</h2>
          <p>Letter prompts and quiet desk rituals. No fake urgency.</p>
        </div>
        <div className="newsletter-notice">
          <p className="newsletter-kicker">Newsletter</p>
          <p className="newsletter-status">The midnight list is not open yet.</p>
          <p>Signup is unavailable.</p>
        </div>
      </motion.section>

      <section className="footer-assurance" aria-label="Returns policy">
        <span aria-hidden="true">•</span> 7-day returns
      </section>

      <footer className="site-footer" id="policies">
        <div>
          <a className="brand-mark footer-brand" href="#top" aria-label="SLOW PAPER home">
            <span>SLOW</span>
            <span>PAPER</span>
          </a>
          <p>Slow paper goods for letters, journals and everyday notes.</p>
        </div>
        <div className="footer-status">
          <p className="footer-heading">Store status</p>
          <p>Storefront information</p>
          <p>Browser-local order records are available. Payment, shipping, newsletter, and customer support are unavailable.</p>
        </div>
        <div className="footer-links" aria-label="Customer care policies">
          <p className="footer-heading">Customer care</p>
          {policies.filter(({ slug }) => ["shipping", "returns", "payments", "contact", "accessibility", "product-safety"].includes(slug)).map((policy) => (
            <Link href={`/policies/${policy.slug}`} key={policy.slug}>{policy.title}</Link>
          ))}
        </div>
        <div className="footer-links" aria-label="Legal policies">
          <p className="footer-heading">Legal</p>
          {policies.filter(({ slug }) => ["privacy", "terms", "cookies"].includes(slug)).map((policy) => (
            <Link href={`/policies/${policy.slug}`} key={policy.slug}>{policy.title}</Link>
          ))}
        </div>
      </footer>

      <section className="payment-panel" aria-labelledby="payment-methods-heading">
        <div>
          <h2 id="payment-methods-heading">Payment methods</h2>
          <p>Payment options will be enabled when checkout goes live.</p>
        </div>
        <ul className="payment-icons" aria-label="Payment method marks">
          {paymentMethods.map(({ label, icon, color }) => (
            <li className="payment-icon" key={label} aria-label={label} role="img" style={{ color: color ?? `#${icon.hex}` }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icon.path} /></svg>
            </li>
          ))}
        </ul>
      </section>

      <AnimatePresence>
        {cookieVisible && !cartOpen ? (
          <motion.div
            className="cookie-banner"
            initial={false}
            exit={reduceMotion ? undefined : { opacity: 0, y: 24 }}
          >
            <Cookie size={22} weight="regular" />
            <p>Local storage keeps this bag on your device. No analytics or marketing integration is active.</p>
            <div>
              <button onClick={() => setCookieVisible(false)} aria-label="Reject nonessential cookies">
                Reject
              </button>
              <button onClick={() => setCookieVisible(false)}>Accept</button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </main>
  );
}
