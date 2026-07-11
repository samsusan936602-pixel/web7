"use client";

import {
  AnimatePresence,
  motion,
  useReducedMotion
} from "motion/react";
import {
  ArrowRight,
  CalendarBlank,
  CaretRight,
  CheckCircle,
  Cookie,
  EnvelopeSimple,
  Gift,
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
  X
} from "@phosphor-icons/react";
import {
  siAmericanexpress,
  siApplepay,
  siMastercard,
  siPaypal,
  siVisa
} from "simple-icons";
import { FormEvent, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { categories, products } from "@/data/catalog";
import { policies } from "@/data/policies";
import type { Product, ProductCategory } from "@/commerce/domain/types";
import { formatPrice } from "@/lib/format";

type CartState = Record<string, number>;

const paymentMethods = [
  siVisa,
  siMastercard,
  siAmericanexpress,
  siPaypal,
  siApplepay
];

function categoryIcon(category: ProductCategory) {
  switch (category) {
    case "Letter Writing":
      return EnvelopeSimple;
    case "Journaling":
      return Notebook;
    case "Planner":
      return CalendarBlank;
    case "Desk Writing":
      return PenNib;
    case "Gift Sets":
      return Gift;
  }
}

function stockLabel(product: Product) {
  if (product.stockStatus === "low-stock") {
    return "Few left";
  }

  if (product.stockStatus === "preorder") {
    return "Preorder";
  }

  if (product.stockStatus === "sold-out") {
    return "Sold out";
  }

  return "In stock";
}

export function ProductCard({ product, onAdd }: { product: Product; onAdd: (product: Product) => void }) {
  const selectedVariant = product.variants?.find((variant) => variant.id === product.defaultVariantId);
  const optionLabels = selectedVariant ? Object.entries(selectedVariant.options) : [];
  const soldOut = product.stockStatus === "sold-out";

  return (
    <motion.article className="product-card" data-stock-status={product.stockStatus}>
      <div className="product-media">
        <Image src={product.image} alt={product.imageAlt} fill sizes="(max-width: 640px) 100vw, (max-width: 980px) 50vw, 25vw" />
        <span className="stock-chip">{stockLabel(product)}</span>
      </div>
      <div className="product-title-row">
        <p>{product.category}</p>
        <h3>{product.title}</h3>
      </div>
      <div className="product-price-row">
        <strong>{formatPrice(product.price)}</strong>
        {product.compareAtPrice ? <del>{formatPrice(product.compareAtPrice)}</del> : null}
      </div>
      <p className="product-description">{product.description}</p>
      <dl
        className="product-options"
        aria-label={optionLabels.length ? `${product.title} options` : undefined}
        aria-hidden={optionLabels.length ? undefined : true}
      >
          {optionLabels.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <button className="add-button" disabled={soldOut} onClick={() => onAdd(product)}>
        <Plus size={17} weight="bold" />
        {soldOut ? "Sold out" : "Add to bag"}
      </button>
    </motion.article>
  );
}

export function HomePage() {
  const reduceMotion = useReducedMotion();
  const [activeCategory, setActiveCategory] = useState<ProductCategory>(
    products[0]?.category ?? "Letter Writing"
  );
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartState>({});
  const [kitMode, setKitMode] = useState<"pen-pal" | "journaling">("pen-pal");
  const [newsletterState, setNewsletterState] = useState<"idle" | "success">("idle");
  const [cookieVisible, setCookieVisible] = useState(true);

  const filteredProducts = useMemo(
    () => products.filter((product) => product.category === activeCategory),
    [activeCategory]
  );

  const cartItems = useMemo(
    () =>
      Object.entries(cart)
        .map(([productId, quantity]) => {
          const product = products.find((item) => item.id === productId);
          return product ? { product, quantity } : null;
        })
        .filter(Boolean) as Array<{ product: Product; quantity: number }>,
    [cart]
  );

  const cartCount = cartItems.reduce((total, item) => total + item.quantity, 0);
  const cartSubtotal = cartItems.reduce((total, item) => total + item.product.price * item.quantity, 0);
  const kitProduct =
    products.find((product) => product.handle.includes(kitMode)) ??
    products.find((product) => product.category === "Gift Sets") ??
    products[0];

  const reveal = () => ({});

  function addToCart(product: Product) {
    setCart((current) => ({
      ...current,
      [product.id]: (current[product.id] ?? 0) + 1
    }));
    setCartOpen(true);
  }

  function updateQuantity(productId: string, delta: number) {
    setCart((current) => {
      const nextQuantity = Math.max(0, (current[productId] ?? 0) + delta);
      const nextCart = { ...current };

      if (nextQuantity === 0) {
        delete nextCart[productId];
      } else {
        nextCart[productId] = nextQuantity;
      }

      return nextCart;
    });
  }

  function handleNewsletterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNewsletterState("success");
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
          <a href="#kits">Kits</a>
          <a href="#policies">Policies</a>
        </nav>

        <div className="header-actions">
          <button className="icon-button" aria-label="Search">
            <MagnifyingGlass size={20} weight="regular" />
          </button>
          <button className="icon-button" aria-label="Account">
            <UserCircle size={21} weight="regular" />
          </button>
          <button className="bag-button" onClick={() => setCartOpen(true)} aria-label="Open shopping bag">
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
              Build a pen-pal kit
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
        {categories.map((category) => {
          const Icon = categoryIcon(category);
          return (
            <button
              key={category}
              className={activeCategory === category ? "category-tab active" : "category-tab"}
              onClick={() => setActiveCategory(category)}
            >
              <Icon size={22} weight="regular" />
              <span>{category}</span>
            </button>
          );
        })}
      </section>

      <motion.section className="shop-section" id="shop" {...reveal()}>
        <div className="section-heading compact">
          <h2>Desk goods for slow correspondence.</h2>
          <p>Lightweight, giftable pieces priced for discovery and repeat orders.</p>
        </div>

        <div className="product-grid" aria-live="polite">
          {filteredProducts.map((product) => <ProductCard product={product} onAdd={addToCart} key={product.id} />)}
        </div>
      </motion.section>

      <motion.section className="letters-section" id="letters" {...reveal()}>
        <div className="letter-panel">
          <div className="letter-copy">
            <h2>The writing ritual, made shippable.</h2>
            <p>
              Build a correspondence set with paper, envelopes, seals, prompts, and postal labels. Every SKU is
              small, light, and ready for Shopify variant mapping.
            </p>
            <a href="#kits" className="text-link">
              Start with a kit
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

      <motion.section className="kit-section" id="kits" {...reveal()}>
        <div className="kit-control">
          <h2>Build the first box.</h2>
          <div className="segmented-control" aria-label="Choose kit type">
            <button
              className={kitMode === "pen-pal" ? "selected" : ""}
              onClick={() => setKitMode("pen-pal")}
              type="button"
            >
              Pen pal
            </button>
            <button
              className={kitMode === "journaling" ? "selected" : ""}
              onClick={() => setKitMode("journaling")}
              type="button"
            >
              Journaling
            </button>
          </div>
        </div>

        <div className="kit-builder">
          <div className="kit-image">
            <Image
              src={
                kitMode === "pen-pal"
                  ? "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1400&q=85"
                  : "https://images.unsplash.com/photo-1543764807-703c3fea2c70?auto=format&fit=crop&w=1400&q=85"
              }
              alt={kitMode === "pen-pal" ? "Pen pal kit components." : "Journaling kit components."}
              width={900}
              height={620}
            />
          </div>
          <div className="kit-details">
            <p>{kitMode === "pen-pal" ? "Best for first letters" : "Best for daily pages"}</p>
            <h3>{kitMode === "pen-pal" ? "Pen Pal Starter Kit" : "Journaling Starter Kit"}</h3>
            <ul>
              {(kitMode === "pen-pal"
                ? ["Cotton letter sheets", "Matching envelopes", "Wax seal practice cards", "Postal label sheet"]
                : ["Lay-flat journal", "Washi tape trio", "Sticker library", "Ink pen and tabs"]
              ).map((item) => (
                <li key={item}>
                  <CheckCircle size={18} weight="fill" />
                  {item}
                </li>
              ))}
            </ul>
            <button
              className="primary-cta wide"
              disabled={!kitProduct}
              onClick={() => kitProduct && addToCart(kitProduct)}
            >
              Add kit to bag
              <ShoppingBagOpen size={18} weight="bold" />
            </button>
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
          <p>Consent, GPC handling, DSAR workflows, and cookie categories are planned before launch.</p>
        </div>
        <div>
          <Truck size={26} weight="regular" />
          <h3>Clear delivery terms</h3>
          <p>Processing windows, duties, restricted destinations, and delayed order rights have policy homes.</p>
        </div>
        <div>
          <Package size={26} weight="regular" />
          <h3>Product safety fields</h3>
          <p>Materials, age guidance, small parts, ink, wax, and market warnings are modeled per SKU.</p>
        </div>
      </motion.section>

      <motion.section className="newsletter-section" {...reveal()}>
        <div>
          <h2>Send yourself a better inbox.</h2>
          <p>New paper drops, letter prompts, and quiet desk rituals. No fake urgency.</p>
        </div>
        <form className="newsletter-form" onSubmit={handleNewsletterSubmit}>
          <label htmlFor="email">Email address</label>
          <div>
            <input id="email" type="email" name="email" required placeholder="reader@example.com" />
            <button type="submit">Join list</button>
          </div>
          <AnimatePresence mode="wait">
            {newsletterState === "success" ? (
              <motion.p
                key="success"
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
              >
                You are on the list. Consent record would be stored by the live backend.
              </motion.p>
            ) : (
              <motion.p key="idle">
                Marketing email requires consent. You can unsubscribe from every email.
              </motion.p>
            )}
          </AnimatePresence>
        </form>
      </motion.section>

      <footer className="site-footer" id="policies">
        <div>
          <a className="brand-mark footer-brand" href="#top" aria-label="SLOW PAPER home">
            <span>SLOW</span>
            <span>PAPER</span>
          </a>
          <p>Slow paper goods for letters, journals and everyday notes.</p>
        </div>
        <div className="footer-links">
          {policies.map((policy) => (
            <Link href={`/policies/${policy.slug}`} key={policy.slug}>
              {policy.title}
            </Link>
          ))}
        </div>
        <div className="payment-panel" aria-labelledby="payment-methods-heading">
          <h2 id="payment-methods-heading">Payment methods</h2>
          <div className="payment-icons" role="list">
            {paymentMethods.map((method) => (
              <span className="payment-icon" role="listitem" aria-label={method.title} key={method.slug}>
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d={method.path} />
                </svg>
                <span className="sr-only">{method.title}</span>
              </span>
            ))}
          </div>
          <p className="company-authorization">© 2026 ADVANINCH ONE. All Rights Reserved.</p>
        </div>
      </footer>

      <AnimatePresence>
        {cartOpen ? (
          <motion.aside
            className="cart-drawer"
            aria-label="Shopping bag"
            initial={reduceMotion ? false : { x: "100%" }}
            animate={reduceMotion ? undefined : { x: 0 }}
            exit={reduceMotion ? undefined : { x: "100%" }}
            transition={{ duration: 0.38, ease: "easeOut" }}
          >
            <div className="cart-header">
              <div>
                <p>Demo bag</p>
                <h2>{cartCount} item{cartCount === 1 ? "" : "s"}</h2>
              </div>
              <button className="icon-button" onClick={() => setCartOpen(false)} aria-label="Close shopping bag">
                <X size={20} weight="bold" />
              </button>
            </div>

            {cartItems.length ? (
              <div className="cart-lines">
                {cartItems.map(({ product, quantity }) => (
                  <article key={product.id} className="cart-line">
                    <Image src={product.image} alt="" width={86} height={104} />
                    <div>
                      <h3>{product.title}</h3>
                      <p>{formatPrice(product.price)}</p>
                      <div className="quantity-control">
                        <button onClick={() => updateQuantity(product.id, -1)} aria-label={`Remove one ${product.title}`}>
                          -
                        </button>
                        <span>{quantity}</span>
                        <button onClick={() => updateQuantity(product.id, 1)} aria-label={`Add one ${product.title}`}>
                          +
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
                <p>Add a kit or a desk favorite to preview the cart drawer.</p>
              </div>
            )}

            <div className="cart-footer">
              <div>
                <span>Subtotal</span>
                <strong>{formatPrice(cartSubtotal)}</strong>
              </div>
              <button className="primary-cta wide" disabled={!cartItems.length}>
                Continue to checkout
                <ArrowRight size={18} weight="bold" />
              </button>
              <p>Demo only. Live checkout will use Shopify cart and checkout URL.</p>
            </div>
          </motion.aside>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {cookieVisible && !cartOpen ? (
          <motion.div
            className="cookie-banner"
            initial={false}
            exit={reduceMotion ? undefined : { opacity: 0, y: 24 }}
          >
            <Cookie size={22} weight="regular" />
            <p>Essential cookies keep the bag and security working. Analytics and marketing stay off until consent.</p>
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
