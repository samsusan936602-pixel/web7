import type { LocalPreviewProduct } from "../../data/catalog.preview.generated";
import type { Product } from "../domain/types";

export type StorefrontProduct = Product | LocalPreviewProduct;

const hiddenStorefrontProductSourceUrls = new Set([
  "https://ferriswheelpress.com/products/limited-edition-the-carousel-fountain-pen-malibu-blush",
]);

export function getStorefrontProducts(
  products: readonly Product[],
  previewProducts: readonly LocalPreviewProduct[],
): StorefrontProduct[] {
  return [...products, ...previewProducts].filter(
    (product) =>
      !product.sourceProductUrl || !hiddenStorefrontProductSourceUrls.has(product.sourceProductUrl),
  );
}
