"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useCart, type LocalOrderDetails } from "@/commerce/cart/cart-provider";
import { formatPrice } from "@/lib/format";
import { DELIVERY_DAYS, shippingFee } from "@/lib/shipping";
import { siVisa, siMastercard } from "simple-icons";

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
  const { items, count, subtotal, currency } = useCart();
  const shipping = shippingFee(subtotal);
  const [details, setDetails] = useState<LocalOrderDetails>(initialDetails);
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [billingSame, setBillingSame] = useState(true);
  const [billing, setBilling] = useState({ fullName: "", address: "", city: "", region: "", postalCode: "", country: "" });
  const [billingError, setBillingError] = useState("");

  function updateDetail(field: keyof LocalOrderDetails, value: string) {
    setDetails((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Do not create an order or clear the bag until a payment provider is connected.
    if (!billingSame && Object.values(billing).some((value) => !value.trim())) {
      setBillingError("Complete all billing address fields.");
      return;
    }
    setBillingError("");
    const nextErrors: CheckoutErrors = {};
    for (const field of requiredFields) {
      if (!details[field].trim()) nextErrors[field] = `${labelFor(field)} is required.`;
    }
    if (details.email && !/^\S+@\S+\.\S+$/.test(details.email)) nextErrors.email = "Enter a valid email address.";
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    // Address validation never submits payment or creates an accepted order.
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
        <p>Review your contact, shipping, and billing details. Online payments are not yet available.</p>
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
            <legend>Delivery / Shipping address</legend>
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
              State / province / region
              <input name="shippingRegion" autoComplete="shipping address-level1" />
            </label>
            <label>
              Country
              <input name="country" autoComplete="country-name" value={details.country} onChange={(event) => updateDetail("country", event.target.value)} aria-invalid={Boolean(errors.country)} aria-describedby={errors.country ? "country-error" : undefined} />
              {errors.country ? <span id="country-error" className="checkout-error">{errors.country}</span> : null}
            </label>
          </fieldset>
          <fieldset>
            <legend>Billing address</legend>
            <label className="checkout-choice" style={{ display: "flex", alignItems: "center", gap: 12 }}><input style={{ width: 18, height: 18, minHeight: 18, flex: "0 0 18px", padding: 0 }} type="checkbox" checked={billingSame} onChange={(event) => { setBillingSame(event.target.checked); setBillingError(""); }} /> Same as shipping address</label>
            {!billingSame ? Object.entries(billing).map(([field, value]) => (
              <label key={field}>
                {({ fullName: "Full name", address: "Street address", city: "City", region: "State / province / region", postalCode: "Postal code", country: "Country" })[field as keyof typeof billing]}
                <input name={`billing-${field}`} value={value} autoComplete={`billing ${{ fullName: "name", address: "street-address", city: "address-level2", region: "address-level1", postalCode: "postal-code", country: "country-name" }[field as keyof typeof billing]}`} onChange={(event) => setBilling((current) => ({ ...current, [field]: event.target.value }))} required aria-describedby={billingError ? "billing-error" : undefined} />
              </label>
            )) : null}
            {billingError ? <p id="billing-error" className="checkout-error" role="alert">{billingError}</p> : null}
          </fieldset>
          <fieldset>
            <legend>Shipping method</legend>
            <label className="checkout-choice"><input name="shippingMethod" type="radio" value="Standard shipping" checked={details.shippingMethod === "Standard shipping"} onChange={(event) => updateDetail("shippingMethod", event.target.value)} /> Standard shipping</label>
            <p className="checkout-note">Estimated delivery: {DELIVERY_DAYS} calendar days from order confirmation, including processing. Standard shipping is $5.00 USD; free on merchandise subtotals of $70.00 USD or more. See our <Link href="/policies/shipping">Shipping Policy</Link>.</p>
          </fieldset>
          <fieldset>
            <legend>Payment</legend>
            <label className="checkout-choice"><input name="paymentMethod" type="radio" disabled /> Credit or debit card — not yet available</label>
            <div style={{ display: "flex", gap: 16 }} aria-label="Card brands — activation pending">
              {[siVisa, siMastercard].map((icon) => <svg key={icon.title} role="img" aria-label={`${icon.title} — activation pending`} width="48" height="32" viewBox="0 0 24 24" fill="currentColor"><path d={icon.path} /></svg>)}
            </div>
            <p className="checkout-note">Card payments will be available after payment setup is complete. No real payment is collected or submitted. Your bag will be kept until you are ready to return.</p>
          </fieldset>
          <p className="checkout-note"><Link href="/policies/terms">Terms and conditions</Link> · <Link href="/policies/privacy">Privacy policy</Link> · <Link href="/policies/returns">Returns and refunds</Link> · <Link href="/policies/shipping">Shipping policy</Link></p>
          <button className="primary-cta checkout-submit" type="submit" disabled>Card payments coming soon</button>
          <a href="mailto:support@cobrfortex.com">Contact support@cobrfortex.com</a>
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
          <div className="checkout-total"><span>Shipping</span><strong>{shipping === 0 ? "Free" : formatPrice(shipping, "USD")}</strong></div>
          <div className="checkout-total"><span>Total before tax</span><strong>{formatPrice(subtotal + shipping, "USD")}</strong></div>
          <p className="checkout-note">Any applicable tax will be shown before payment when checkout is enabled.</p>
        </aside>
      </div>
    </main>
  );
}
