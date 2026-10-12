# Zenpayment website review — 2026-09-08

Source: the merchant's screenshot requesting terms, refunds, shipping with delivery timeframe, privacy, card marks, billing and shipping addresses, card payment availability, and full business contact details.

## Implemented

- Expanded Terms and Conditions, Privacy Policy, Returns and Refunds, and Shipping Policy using existing company details and known website behavior.
- Contact page and home footer expose the existing full business street address, email, and telephone.
- Removed the generic policy draft disclaimer and replaced it with contact links.
- Added separate billing address with a same-as-shipping checkbox, shipping region, and checkout policy links.
- Added Visa/Mastercard marks to checkout, clearly marked pending activation.
- Removed simulated payment success from checkout; payment submission is disabled and the bag is preserved until a real integration is available.
- Preserved product data and USD prices.

## Still required before representing all requirements as satisfied

- Merchant has confirmed 15-day delivery and $5 USD shipping, free at $70 USD merchandise subtotal. These are implemented in shipping policy, cart, and checkout. Delivery is expressed as 15 calendar days from order confirmation including processing. Destination limits, return-cost allocation, and refund processing target remain unspecified.
- Gateway integration after Zenpayment supplies the provider and access. A disabled card option does not satisfy a requirement for an active payment method.
- Review by Zenpayment; this change is not an approval guarantee or a certification of legal compliance.

The FTC's default 30-day rule is about shipment, not arrival. Reference: https://www.ftc.gov/legal-library/browse/rules/mail-internet-or-telephone-order-merchandise-rule

## Deployment

- Host: 47.90.241.167
- Domain: https://cobrfortex.com
- Final release: /opt/cobrfortex/releases/20260908-zen-final
- Service: cobrfortex
- Existing release retained at /opt/cobrfortex/releases/20260828-1707

## Verification

- 66 unit tests passed after policy/checkout changes.
- Production build produces 159 pages, including existing 142 local product detail routes.
- Browser: add to bag, checkout, and same-as-shipping toggle verified.
- Public policy pages show September 8, 2026 and no generic review-draft disclaimer.
