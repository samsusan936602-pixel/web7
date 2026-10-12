export type Policy = {
  slug: string;
  title: string;
  summary: string;
  status: string;
  lastReviewed: string;
  sections: Array<{ heading: string; body: string }>;
};

const policyStatus = "Store information";
const lastReviewed = "September 8, 2026";

export const policies: Policy[] = [
  {
    slug: "privacy", title: "Privacy Policy", status: policyStatus, lastReviewed,
    summary: "How COBR FORTEX INC handles information when you browse this website or contact us.",
    sections: [
      { heading: "Who we are", body: "COBR FORTEX INC, 910 S Oakhurst Dr STE 300, Beverly Hills, CA 90212, United States, operates this website. For privacy questions, email support@cobrfortex.com or call +1 854-302-1357." },
      { heading: "Information and purposes", body: "Our web server receives technical request information, including IP address, requested page, and request time, to deliver the website and investigate errors or abuse. If you email us, we receive your email address and the message and attachments you choose to send, and use them to answer your request." },
      { heading: "Shopping and checkout", body: "Shopping-bag contents and your cookie preference are stored on your device. Address fields currently remain in the checkout page memory and are not submitted for payment or fulfillment. The account interface does not create a server account. Do not send card details or passwords by email." },
      { heading: "Service providers", body: "Website hosting and customer-support email involve service providers, including Alibaba Cloud for hosting and the configured Cloudflare, Gmail, and Brevo email services. Providers may process technical or message data to operate those services. No advertising or analytics integration is configured in the current website." },
      { heading: "Retention and choices", body: "You can remove the shopping bag and saved preferences by clearing this website’s browser data. Closing or reloading checkout clears unsubmitted address fields. Support correspondence and technical records are retained as needed to respond to requests, operate the service, resolve disputes, and meet applicable obligations. Contact us to request access, correction, or deletion; identity verification and legal exceptions may apply." },
      { heading: "Updates and privacy requests", body: "This notice describes the current website. We will update it when data handling changes. Requests concerning applicable privacy rights may be sent to support@cobrfortex.com. We do not currently operate advertising or sell personal information through this website." },
    ],
  },
  {
    slug: "terms", title: "Terms and Conditions", status: policyStatus, lastReviewed,
    summary: "Terms for using COBR FORTEX and information about prices, orders, and customer rights.",
    sections: [
      { heading: "Merchant and contact", body: "This website is operated by COBR FORTEX INC, 910 S Oakhurst Dr STE 300, Beverly Hills, CA 90212, United States. Contact support@cobrfortex.com or +1 854-302-1357 for assistance." },
      { heading: "Using the website", body: "Provide accurate information and use the website lawfully. Do not interfere with its operation, attempt unauthorized access, or submit information that belongs to someone else without permission." },
      { heading: "Prices and order acceptance", body: "Product prices are in U.S. dollars (USD). A shopping bag does not reserve inventory or form a sales contract. Online payment and order submission are currently unavailable. When ordering is enabled, applicable shipping charges and taxes must be disclosed before payment; an order is accepted only upon our explicit order acceptance confirmation." },
      { heading: "Product information", body: "Review each product’s description, options, and price before ordering. Screen colors may differ from the item. If a material pricing, availability, or description error is discovered, we will contact you before proceeding with an affected order rather than charge an undisclosed amount." },
      { heading: "Shipping, cancellations, and refunds", body: "Our Shipping Policy and Returns and Refunds policy describe the applicable process. Contact support@cobrfortex.com for cancellation or product concerns. These terms do not exclude rights or remedies that applicable consumer law makes mandatory." },
      { heading: "Questions and changes", body: "Contact us to raise a concern or resolve a dispute. Updates to these terms will be dated on this page and will not retrospectively remove rights associated with an accepted order." },
    ],
  },
  {
    slug: "shipping", title: "Shipping Policy", status: policyStatus, lastReviewed,
    summary: "Estimated delivery in 15 calendar days. Shipping is $5.00 USD, or free on merchandise subtotals of $70.00 USD or more.",
    sections: [
      { heading: "Ordering availability", body: "We are not currently accepting online payments or orders. Adding an item to the bag does not arrange shipment. Contact support@cobrfortex.com about destination availability and delivery requirements." },
      { heading: "Delivery timeframe", body: "Estimated delivery is 15 calendar days from order confirmation, including order processing and transit. If an unexpected delay affects this estimate, we will notify you. Contact support@cobrfortex.com for help with a delayed delivery or destination availability." },
      { heading: "Shipping charges", body: "Standard shipping costs $5.00 USD per order when the merchandise subtotal is below $70.00 USD. Orders with a merchandise subtotal of $70.00 USD or more qualify for free standard shipping. Eligibility is based on the merchandise subtotal after any discounts and before shipping or taxes. The shipping charge is shown in your order summary." },
      { heading: "Delayed or unshipped orders", body: "If we cannot ship an accepted order within the promised timeframe, we will notify you, explain the revised shipping estimate, and give you the applicable choice of consenting to a delay or cancelling for a full refund of unshipped merchandise. Refunds for cancelled unshipped orders will be handled within the applicable FTC deadlines." },
      { heading: "Delivery problems", body: "Contact support@cobrfortex.com with your order number if a parcel is missing, damaged, or incorrect. Keep packaging and relevant photographs to help investigate. Mandatory consumer rights are not restricted by this policy." },
    ],
  },
  {
    slug: "returns", title: "Returns and Refunds", status: "7-day returns", lastReviewed,
    summary: "Unused items may be returned within 7 days of delivery in their original condition.",
    sections: [
      { heading: "Seven-day returns", body: "You may request a return within 7 days of delivery for an unused item in its original condition." },
      { heading: "Before sending an item", body: "Contact the store at support@cobrfortex.com with your order number, item, and reason for return within 7 days of delivery. We will provide return instructions and the appropriate return address. Do not send an item to our business address without return instructions." },
      { heading: "Items that cannot be returned", body: "Used, altered, or damaged items are not eligible for return unless they arrived damaged or incorrect." },
      { heading: "Refund method and review", body: "An eligible refund is returned to the original payment method after the returned item is received and inspected. We will notify you of the decision and any reason for declining the request. Your bank controls when an issued refund appears on your account. Contact support@cobrfortex.com for its status." },
      { heading: "Damaged or incorrect items", body: "Contact us with your order details and photographs so we can review the problem and arrange an appropriate remedy. The unused-item requirement does not remove rights relating to defective or misdescribed goods." },
      { heading: "Shipping charges and legal rights", body: "Ask for return shipping instructions and any applicable return costs before dispatching an item. Cancellation of unshipped orders follows the Shipping Policy and applicable FTC refund rules. This policy does not limit mandatory consumer rights." },
    ],
  },
  {
    slug: "payments", title: "Payments and Checkout", status: policyStatus, lastReviewed,
    summary: "Prices are shown in USD. Online card payments are not yet enabled.",
    sections: [
      { heading: "Card payments", body: "Card payment setup is pending. No card is charged and no paid order can be placed through the current checkout. Card brand marks do not mean a payment method is active. Available methods will be identified once our payment provider enables them." },
      { heading: "Currency and totals", body: "All product prices and bag subtotals are in U.S. dollars (USD). Any applicable taxes and shipping charges must be displayed before payment is authorized. The present bag subtotal is not a final payable total." },
      { heading: "Payment information", body: "Do not email card numbers or security codes. When secure payment becomes available, payment information must be submitted through the connected payment provider. Our current website does not collect card details." },
    ],
  },
  {
    slug: "contact", title: "Contact and Support", status: policyStatus, lastReviewed,
    summary: "Contact COBR FORTEX INC about products, returns, or your shopping experience.",
    sections: [
      { heading: "Business address", body: "COBR FORTEX INC, 910 S Oakhurst Dr STE 300, Beverly Hills, CA 90212, United States. Contact us before sending a return; this address is not automatically a return authorization." },
      { heading: "Email", body: "support@cobrfortex.com" },
      { heading: "Telephone", body: "+1 854-302-1357" },
      { heading: "How we can help", body: "For product questions, delivery concerns, returns, privacy requests, or accessibility assistance, email us with the relevant item or order reference. Please do not include passwords or payment card details." },
    ],
  },
  {
    slug: "accessibility", title: "Accessibility Statement", status: policyStatus, lastReviewed,
    summary: "Accessibility features available in the store and the limits of current verification.",
    sections: [
      { heading: "Implemented features", body: "The store includes keyboard-operable navigation, visible focus styles, labeled dialogs and controls, reduced-motion handling, responsive reflow, text scaling checks, and semantic policy pages." },
      { heading: "Verification scope", body: "Automated and Chromium browser checks have been run. This is not a claim of full WCAG conformance, a legal certification, or complete assistive-technology coverage." },
      { heading: "Feedback before launch", body: "A verified accessibility contact route and a documented remediation process must be added before the public store opens." },
    ],
  },
  {
    slug: "cookies", title: "Cookie and Local Storage Notice", status: policyStatus, lastReviewed,
    summary: "Browser storage used by the store and integrations that remain disabled.",
    sections: [
      { heading: "Local storage", body: "The store uses browser local storage to retain the shopping bag and remember the cookie-banner choice on the same device. Clearing site data removes these values." },
      { heading: "Disabled categories", body: "No analytics or marketing integration is configured in this build. The banner does not activate advertising, profiling, or cross-site tracking." },
      { heading: "Before launch", body: "A production consent tool must accurately list each cookie and storage technology, purpose, provider, duration, legal basis, regional behavior, and withdrawal method before optional technologies are enabled." },
    ],
  },
  {
    slug: "product-safety", title: "Product Safety", status: policyStatus, lastReviewed,
    summary: "How recorded product facts are shown and which safety work remains before sale.",
    sections: [
      { heading: "Recorded information", body: "Product pages display the materials, specifications, source notes, and warnings present in the approved local catalog. Missing warnings are not replaced with invented claims." },
      { heading: "No compliance claim", body: "COBR FORTEX does not claim certification, age suitability, chemical conformity, food-contact suitability, or market authorization unless that evidence is recorded for the specific product." },
      { heading: "Before launch", body: "Supplier identity, traceability, applicable warnings, responsible-person details, recall handling, and market-specific labeling must be verified for every approved product before sale." },
    ],
  },
  {
    slug: "business-information", title: "Business Information", status: policyStatus, lastReviewed,
    summary: "Legal business identity and published contact details for COBR FORTEX INC.",
    sections: [
      { heading: "Legal business name", body: "COBR FORTEX INC" },
      { heading: "Legal business address", body: "910 S Oakhurst Dr STE 300, Beverly Hills, CA 90212" },
      { heading: "Business telephone", body: "854-302-1357" },
    ],
  },
];
