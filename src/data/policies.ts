export type Policy = {
  slug: string;
  title: string;
  summary: string;
  sections: Array<{
    heading: string;
    body: string;
  }>;
};

export const policies: Policy[] = [
  {
    slug: "privacy",
    title: "Privacy Policy",
    summary: "How SLOW PAPER collects, uses, stores, and honors privacy choices.",
    sections: [
      {
        heading: "Information we collect",
        body: "We collect account, checkout, contact, consent, analytics, and support information only when needed to operate the store, improve the experience, prevent fraud, and meet legal duties."
      },
      {
        heading: "Your choices",
        body: "Customers may request access, correction, deletion, portability, or opt-out choices where applicable. We honor valid Global Privacy Control signals where required."
      },
      {
        heading: "Retention and security",
        body: "Records are retained only for legitimate business, tax, legal, fraud prevention, and customer service purposes. Production systems must protect personal data with access control, encryption, and audit trails."
      }
    ]
  },
  {
    slug: "terms",
    title: "Terms of Service",
    summary: "The commercial terms for browsing, purchasing, and using this storefront.",
    sections: [
      {
        heading: "Store use",
        body: "By using this storefront, customers agree to provide accurate information, respect intellectual property, and avoid misuse of the site, checkout, promotions, or customer support channels."
      },
      {
        heading: "Orders",
        body: "Prices, product descriptions, shipping availability, taxes, and duties must be displayed before payment. Orders are accepted only when confirmed by the merchant or commerce platform."
      },
      {
        heading: "Liability",
        body: "Nothing in these terms limits rights that cannot be limited by law. Product use, safety notices, and legal remedies vary by region."
      }
    ]
  },
  {
    slug: "shipping",
    title: "Shipping Policy",
    summary: "Processing, delivery windows, tracking, duties, and delayed order handling.",
    sections: [
      {
        heading: "Processing",
        body: "Static demo content uses sample delivery windows. The live store should state processing time, carrier options, tracking availability, shipping origin, and cut-off times before checkout."
      },
      {
        heading: "International orders",
        body: "The live store should disclose taxes, duties, customs responsibility, restricted destinations, and product limitations before payment."
      },
      {
        heading: "Delays",
        body: "If an order cannot ship on time, customers should receive a revised date and the option to cancel where required by law."
      }
    ]
  },
  {
    slug: "returns",
    title: "Returns and Refunds",
    summary: "Return windows, refund methods, damaged goods, and regional rights.",
    sections: [
      {
        heading: "Return window",
        body: "Unopened stationery may be returnable within the stated live-store window. Customized, used, final sale, and hygiene-sensitive items may have different rules when lawful."
      },
      {
        heading: "Refunds",
        body: "Refunds should return to the original payment method after inspection. Original shipping, return shipping, taxes, and duties must be disclosed according to market rules."
      },
      {
        heading: "Regional rights",
        body: "EU and UK customers may have statutory withdrawal rights for eligible distance purchases. The live store should provide cancellation instructions and model forms where required."
      }
    ]
  },
  {
    slug: "accessibility",
    title: "Accessibility Statement",
    summary: "The store target is WCAG 2.2 AA with keyboard, contrast, and reduced motion support.",
    sections: [
      {
        heading: "Commitment",
        body: "SLOW PAPER aims to provide a storefront that supports keyboard navigation, readable contrast, visible focus, text scaling, reduced motion, and assistive technologies."
      },
      {
        heading: "Feedback",
        body: "Customers should be able to report accessibility barriers by email or contact form. Reports should be reviewed, tracked, and resolved with priority based on impact."
      },
      {
        heading: "Ongoing work",
        body: "A live store should run accessibility checks during design, development, content updates, and third-party app changes."
      }
    ]
  },
  {
    slug: "cookies",
    title: "Cookie Policy",
    summary: "Consent categories, essential cookies, analytics, advertising, and preference storage.",
    sections: [
      {
        heading: "Cookie types",
        body: "Essential cookies support security, cart, checkout, consent, and session continuity. Analytics and marketing cookies must be blocked until consent where required."
      },
      {
        heading: "Consent",
        body: "The live store should provide clear accept, reject, and manage choices, with records of consent version, region, time, and category."
      },
      {
        heading: "Browser signals",
        body: "Global Privacy Control and similar legally recognized signals should be detected and respected in applicable regions."
      }
    ]
  },
  {
    slug: "product-safety",
    title: "Product Safety",
    summary: "Material disclosures, warnings, art material labeling, and small parts notices.",
    sections: [
      {
        heading: "Materials and warnings",
        body: "Each live product should list materials, age guidance, small parts warnings, ink or wax cautions, allergen or chemical notices, and region-specific safety labels."
      },
      {
        heading: "Art materials",
        body: "Pens, inks, paints, markers, adhesives, and creative supplies may require art material labeling, hazard warnings, and conformity records depending on market and formulation."
      },
      {
        heading: "Traceability",
        body: "The live store should maintain supplier, batch, manufacturer, importer, and responsible person records where applicable."
      }
    ]
  }
];
