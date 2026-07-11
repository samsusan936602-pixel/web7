import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";
import { findProductByHandle } from "../../src/commerce/catalog/queries.ts";

const sourceUrl = new URL("../../src/components/product-json-ld.tsx", import.meta.url);
const source = await readFile(sourceUrl, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
type JsonLdProjection = {
  "@context": string;
  "@type": string;
  name: string;
  description: string;
  image: string[];
  brand: { name: string };
  offers: Array<Record<string, string>>;
};
const { buildProductJsonLd } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`) as {
  buildProductJsonLd: (product: NonNullable<ReturnType<typeof findProductByHandle>>, origin: string) => JsonLdProjection;
};

test("projects only verified product facts into Product JSON-LD", () => {
  const product = findProductByHandle("limited-edition-the-carousel-fountain-pen-malibu-blush")!;
  const jsonLd = buildProductJsonLd(product, "https://example.test");

  assert.equal(jsonLd["@context"], "https://schema.org");
  assert.equal(jsonLd["@type"], "Product");
  assert.equal(jsonLd.name, product.title);
  assert.equal(jsonLd.brand.name, "Ferris Wheel Press");
  assert.equal(jsonLd.description, product.description);
  assert.deepEqual(jsonLd.image, product.images!.map((image) => `https://example.test${image.src}`));
  assert.deepEqual(jsonLd.offers, [
    {
      "@type": "Offer",
      sku: "SP-DW-0001-MALIBU-F",
      price: "22.00",
      priceCurrency: "USD",
      availability: "https://schema.org/OutOfStock",
    },
    {
      "@type": "Offer",
      sku: "SP-DW-0001-MALIBU-M",
      price: "22.00",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
    },
  ]);
});

test("omits unsupported commerce and social proof claims", () => {
  const product = findProductByHandle("limited-edition-the-carousel-fountain-pen-malibu-blush")!;
  const json = JSON.stringify(buildProductJsonLd(product, ""));

  for (const unsupported of [
    "aggregateRating", "review", "shippingDetails", "hasMerchantReturnPolicy",
    "gtin", "inventoryLevel", "compareAtPrice", "priceSpecification",
  ]) assert.equal(json.includes(unsupported), false, unsupported);
  assert.deepEqual(buildProductJsonLd(product, "").image, product.images!.map(({ src }) => src));
});

test("rejects non-HTTP origins rather than emitting unsafe image URLs", () => {
  const product = findProductByHandle("limited-edition-the-carousel-fountain-pen-malibu-blush")!;
  const localPaths = product.images!.map(({ src }) => src);

  assert.deepEqual(buildProductJsonLd(product, "ftp://files.example.test").image, localPaths);
  assert.deepEqual(buildProductJsonLd(product, "opaque-origin").image, localPaths);
});
