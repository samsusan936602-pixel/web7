import type { Product } from "../domain/types.ts";
import type { ProductVariant } from "../../data/catalog.schema.ts";
import { products } from "../../data/catalog.generated.ts";
import { previewProducts } from "../../data/catalog.preview.generated.ts";
import { MAX_LOCAL_LINE_QUANTITY } from "../cart/types.ts";

type CartResolvedProduct = Pick<Product, "id" | "title" | "image">;
type CartResolvedVariant = ProductVariant & { maxQuantity: number };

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
): { product: CartResolvedProduct; variant: CartResolvedVariant } | undefined {
  for (const product of products) {
    const variant = findVariantByLocalId(product, localVariantId);

    if (variant) {
      return { product, variant: { ...variant, maxQuantity: MAX_LOCAL_LINE_QUANTITY } };
    }
  }

  const product = previewProducts.find((candidate) => candidate.localVariantId === localVariantId);
  if (product) {
    return {
      product: { id: product.id, title: product.title, image: product.image },
      variant: {
        id: product.localVariantId,
        sku: "Local selection",
        title: "Default selection",
        options: {},
        price: product.price,
        currency: product.currency,
        available: true,
        maxQuantity: product.inventoryLimit,
      },
    };
  }

  return undefined;
}
