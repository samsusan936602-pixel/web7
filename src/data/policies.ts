export type Policy = {
  slug: string;
  title: string;
  summary: string;
  status: string;
  lastReviewed: string;
  sections: Array<{ heading: string; body: string }>;
};

const previewStatus = "Local review draft - commerce is not enabled";
const lastReviewed = "July 13, 2026";

export const policies: Policy[] = [
  {
    slug: "privacy", title: "Privacy Policy", status: previewStatus, lastReviewed,
    summary: "What this local storefront preview stores and which data features remain disabled.",
    sections: [
      { heading: "Current data use", body: "This preview has no customer accounts, checkout, payment form, newsletter form, analytics integration, or marketing integration. Shopping bag contents and the cookie-banner choice are stored only in the visitor’s browser." },
      { heading: "Third-party services", body: "Product source links and externally hosted editorial imagery may send a request to their respective hosts. No third-party service is presented here as an approved production processor." },
      { heading: "Before launch", body: "A production privacy notice must identify the merchant, contact channel, processors, purposes, retention periods, regional rights, and request procedure before personal data collection is enabled." },
    ],
  },
  {
    slug: "terms", title: "Terms of Service", status: previewStatus, lastReviewed,
    summary: "The current limits of this review build and the terms that remain pending before launch.",
    sections: [
      { heading: "Preview use", body: "This website is a local review build. It may be used to inspect product information, variant behavior, the local shopping bag, accessibility, and policy structure." },
      { heading: "No order contract", body: "Adding an item to the local bag does not reserve inventory, create an order, authorize payment, or form a sales contract. Checkout is not available." },
      { heading: "Launch requirements", body: "Merchant identity, governing terms, tax treatment, order acceptance, cancellation rights, warranties, dispute handling, and market-specific consumer rights must be approved before commerce is enabled." },
    ],
  },
  {
    slug: "shipping", title: "Shipping Policy", status: previewStatus, lastReviewed,
    summary: "Shipping is not offered in this review build; operational terms remain pending.",
    sections: [
      { heading: "Current status", body: "No shipping service, destination, carrier, processing window, delivery estimate, tracking service, or shipping fee is currently offered through this preview." },
      { heading: "International orders", body: "No statement is made about duties, taxes, customs clearance, restricted destinations, or importer responsibility because international checkout is not enabled." },
      { heading: "Before launch", body: "The merchant must approve the shipping origin, available destinations, carriers, processing times, delivery estimates, fees, tracking process, delay handling, and customs responsibilities before accepting orders." },
    ],
  },
  {
    slug: "returns", title: "Returns and Refunds", status: previewStatus, lastReviewed,
    summary: "No active return or refund program applies because this preview does not accept orders.",
    sections: [
      { heading: "Current status", body: "No purchase can be completed through this preview, so no return window, return address, return authorization process, refund timeline, or refund method is active." },
      { heading: "Damaged or incorrect goods", body: "A production policy must state how customers report damaged, defective, unsafe, missing, or incorrect goods and which evidence is reasonably required." },
      { heading: "Before launch", body: "The merchant must approve eligibility, exclusions, statutory cancellation rights, return shipping responsibility, inspection, refund timing, taxes, duties, exchanges, and a working contact route." },
    ],
  },
  {
    slug: "payments", title: "Payments and Checkout", status: previewStatus, lastReviewed,
    summary: "Payment collection and checkout are disabled in this review build.",
    sections: [
      { heading: "Current status", body: "No payment method, payment processor, checkout session, authorization, capture, subscription, gift card, discount, tax calculation, or fraud-screening service is connected." },
      { heading: "Displayed prices", body: "Displayed USD prices reproduce recorded source facts for local review. They do not include a promise about taxes, duties, shipping fees, currency conversion, or final checkout totals." },
      { heading: "Before launch", body: "The merchant must approve payment methods, processor disclosures, currencies, taxes, authorization and capture timing, refunds, chargebacks, fraud controls, and checkout accessibility before payment is enabled." },
    ],
  },
  {
    slug: "contact", title: "Contact and Support", status: previewStatus, lastReviewed,
    summary: "Customer support is not yet open and no contact detail is invented for this preview.",
    sections: [
      { heading: "Current status", body: "This review build does not publish an email address, telephone number, postal address, contact form, live chat, or promised response time because no verified support channel has been supplied." },
      { heading: "Urgent product concerns", body: "No emergency or product-safety reporting channel is represented as active. The store must publish an appropriate verified route before products are offered for sale." },
      { heading: "Before launch", body: "The merchant must provide verified business identity and support details, operating hours or response expectations, accessibility support, complaint escalation, and any legally required contact information." },
    ],
  },
  {
    slug: "accessibility", title: "Accessibility Statement", status: previewStatus, lastReviewed,
    summary: "Accessibility features implemented in the preview and the limits of current verification.",
    sections: [
      { heading: "Implemented features", body: "The preview includes keyboard-operable navigation, visible focus styles, labeled dialogs and controls, reduced-motion handling, responsive reflow, text scaling checks, and semantic policy pages." },
      { heading: "Verification scope", body: "Automated tests and Chromium browser checks have been run. This is not a claim of full WCAG conformance, a legal certification, or complete assistive-technology coverage." },
      { heading: "Feedback before launch", body: "A verified accessibility contact route and a documented remediation process must be added before the public store opens." },
    ],
  },
  {
    slug: "cookies", title: "Cookie and Local Storage Notice", status: previewStatus, lastReviewed,
    summary: "Browser storage used by the preview and integrations that remain disabled.",
    sections: [
      { heading: "Local storage", body: "The preview uses browser local storage to retain the shopping bag and remember the cookie-banner choice on the same device. Clearing site data removes these values." },
      { heading: "Disabled categories", body: "No analytics or marketing integration is configured in this build. The banner does not activate advertising, profiling, or cross-site tracking." },
      { heading: "Before launch", body: "A production consent tool must accurately list each cookie and storage technology, purpose, provider, duration, legal basis, regional behavior, and withdrawal method before optional technologies are enabled." },
    ],
  },
  {
    slug: "product-safety", title: "Product Safety", status: previewStatus, lastReviewed,
    summary: "How recorded product facts are shown and which safety work remains before sale.",
    sections: [
      { heading: "Recorded information", body: "Product pages display the materials, specifications, source notes, and warnings present in the approved local catalog. Missing warnings are not replaced with invented claims." },
      { heading: "No compliance claim", body: "This preview does not claim certification, age suitability, chemical conformity, food-contact suitability, or market authorization unless that evidence is recorded for the specific product." },
      { heading: "Before launch", body: "Supplier identity, traceability, applicable warnings, responsible-person details, recall handling, and market-specific labeling must be verified for every approved product before sale." },
    ],
  },
];
