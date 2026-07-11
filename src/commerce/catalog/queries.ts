import type { Product } from "../domain/types.ts";
import type { ProductVariant } from "../../data/catalog.schema.ts";
import { products } from "../../data/catalog.generated.ts";

export function findProductByHandle(handle: string): Product | undefined {
  return products.find((product) => product.handle === handle);
}

export function findProductById(productId: string): Product | undefined {
  return products.find((product) => product.id === productId);
}

export function findVariantByLocalId(
  product: Product,
  localVariantId: string,
): ProductVariant | undefined {
  return product.variants?.find((variant) => variant.id === localVariantId);
}

export function getDefaultAvailableVariant(
  product: Product,
): ProductVariant | undefined {
  return product.variants?.find((variant) => variant.available);
}

export function resolveProductVariant(
  localVariantId: string,
): { product: Product; variant: ProductVariant } | undefined {
  for (const product of products) {
    const variant = findVariantByLocalId(product, localVariantId);

    if (variant) {
      return { product, variant };
    }
  }

  return undefined;
}
