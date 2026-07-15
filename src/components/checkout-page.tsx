"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useCart, type LocalOrderDetails, type LocalOrderSnapshot } from "@/commerce/cart/cart-provider";
import { formatPrice } from "@/lib/format";

type CheckoutErrors = Partial<Record<keyof LocalOrderDetails, string>>;

const initialDetails: LocalOrderDetails = {
  email: "",
  fullName: "",
  address: "",
  city: "",
  postalCode: "",
  country: "",
  shippingMethod: "Standard shipping",
};

const requiredFields: Array<keyof LocalOrderDetails> = ["email", "fullName", "address", "city", "postalCode", "country"];

function labelFor(field: keyof LocalOrderDetails) {
  return ({
    email: "Email",
    fullName: "Full name",
    address: "Address",
    city: "City",
    postalCode: "Postal code",
    country: "Country",
    shippingMethod: "Shipping method",
  })[field];
}

export function CheckoutPage() {
  const { items, count, subtotal, currency, completeLocalOrder } = useCart();
  const [details, setDetails] = useState<LocalOrderDetails>(initialDetails);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [order, setOrder] = useState<LocalOrderSnapshot | null>(null);

  function updateDetail(field: keyof LocalOrderDetails, value: string) {
    setDetails((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: CheckoutErrors = {};
    for (const field of requiredFields) {
      if (!details[field].trim()) nextErrors[field] = `${labelFor(field)} is required.`;
    }
    if (details.email && !/^\S+@\S+\.\S+$/.test(details.email)) nextErrors.email = "Enter a valid email address.";
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    const orderDetails = { ...details };
    setOrder(completeLocalOrder(orderDetails));
  }

  if (order) {
    return (
      <main className="checkout-page checkout-confirmation" aria-labelledby="confirmation-heading">
        <p className="checkout-kicker">Order confirmation</p>
        <h1 id="confirmation-heading">Your order details are recorded.</h1>
        <p className="checkout-lead">Order number <strong>{order.orderNumber}</strong></p>
        <p>Keep this order number for your records. No payment or fulfillment status is included.</p>
        <section className="checkout-summary" aria-label="Order summary">
          <h2>Order summary</h2>
          <div className="checkout-summary-lines">
            {order.items.map(({ line, product, variant, lineTotal }) => (
              <div key={line.localVariantId}>
                <span>{product.title} · {variant.title} × {line.quantity}</span>
                <strong>{formatPrice(lineTotal, order.currency)}</strong>
              </div>
            ))}
          </div>
          <div className="checkout-total"><span>Subtotal</span><strong>{formatPrice(order.subtotal, order.currency)}</strong></div>
        </section>
        <Link className="primary-cta checkout-return" href="/">Return to shop</Link>
      </main>
    );
  }

  if (!count) {
    return (
      <main className="checkout-page checkout-empty" aria-labelledby="checkout-heading">
        <p className="checkout-kicker">Checkout</p>
        <h1 id="checkout-heading">Your bag is empty.</h1>
        <p>Add something from the collection before continuing.</p>
        <Link className="primary-cta checkout-return" href="/">Browse the collection</Link>
      </main>
    );
  }

  return (
    <main className="checkout-page" aria-labelledby="checkout-heading">
      <div className="checkout-intro">
        <p className="checkout-kicker">Checkout</p>
        <h1 id="checkout-heading">A few details for your order.</h1>
        <p>Enter your contact and delivery details to create a browser-local order record.</p>
      </div>
      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={submit} noValidate>
          <fieldset>
            <legend>Contact</legend>
            <label>
              Email
              <input name="email" type="email" autoComplete="email" value={details.email} onChange={(event) => updateDetail("email", event.target.value)} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} />
              {errors.email ? <span id="email-error" className="checkout-error">{errors.email}</span> : null}
            </label>
            <label>
              Full name
              <input name="fullName" autoComplete="name" value={details.fullName} onChange={(event) => updateDetail("fullName", event.target.value)} aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "fullName-error" : undefined} />
              {errors.fullName ? <span id="fullName-error" className="checkout-error">{errors.fullName}</span> : null}
            </label>
          </fieldset>
          <fieldset>
            <legend>Delivery</legend>
            <label>
              Address
              <input name="address" autoComplete="street-address" value={details.address} onChange={(event) => updateDetail("address", event.target.value)} aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "address-error" : undefined} />
              {errors.address ? <span id="address-error" className="checkout-error">{errors.address}</span> : null}
            </label>
            <div className="checkout-fields-two-up">
              <label>
                City
                <input name="city" autoComplete="address-level2" value={details.city} onChange={(event) => updateDetail("city", event.target.value)} aria-invalid={Boolean(errors.city)} aria-describedby={errors.city ? "city-error" : undefined} />
                {errors.city ? <span id="city-error" className="checkout-error">{errors.city}</span> : null}
              </label>
              <label>
                Postal code
                <input name="postalCode" autoComplete="postal-code" value={details.postalCode} onChange={(event) => updateDetail("postalCode", event.target.value)} aria-invalid={Boolean(errors.postalCode)} aria-describedby={errors.postalCode ? "postalCode-error" : undefined} />
                {errors.postalCode ? <span id="postalCode-error" className="checkout-error">{errors.postalCode}</span> : null}
              </label>
            </div>
            <label>
              Country
              <input name="country" autoComplete="country-name" value={details.country} onChange={(event) => updateDetail("country", event.target.value)} aria-invalid={Boolean(errors.country)} aria-describedby={errors.country ? "country-error" : undefined} />
              {errors.country ? <span id="country-error" className="checkout-error">{errors.country}</span> : null}
            </label>
          </fieldset>
          <fieldset>
            <legend>Shipping method</legend>
            <label className="checkout-choice"><input name="shippingMethod" type="radio" value="Standard shipping" checked={details.shippingMethod === "Standard shipping"} onChange={(event) => updateDetail("shippingMethod", event.target.value)} /> Standard shipping</label>
            <p className="checkout-note">A shipping method is recorded with your order details. No delivery timing or cost is promised.</p>
          </fieldset>
          <fieldset>
            <legend>Payment</legend>
            <label className="checkout-choice"><input name="paymentMethod" type="radio" checked readOnly /> No payment details collected</label>
            <p className="checkout-note">This checkout does not collect card details or submit a payment.</p>
          </fieldset>
          <button className="primary-cta checkout-submit" type="submit">Complete order</button>
        </form>
        <aside className="checkout-summary" aria-label="Order summary">
          <h2>Order summary</h2>
          <div className="checkout-summary-lines">
            {items.map(({ line, product, variant, lineTotal }) => (
              <div key={line.localVariantId}>
                <span>{product.title} · {variant.title} × {line.quantity}</span>
                <strong>{formatPrice(lineTotal, currency ?? "USD")}</strong>
              </div>
            ))}
          </div>
          <div className="checkout-total"><span>Subtotal</span><strong>{formatPrice(subtotal, currency ?? "USD")}</strong></div>
        </aside>
      </div>
    </main>
  );
}
