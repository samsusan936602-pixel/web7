import type { CartLine, Product, ProductCategory, StorefrontCatalog } from "@/commerce/domain/types";

export type StorefrontPort = {
  getCatalog(): Promise<StorefrontCatalog>;
  getProductsByCategory(category: ProductCategory): Promise<Product[]>;
  createCart(lines: CartLine[]): Promise<{ cartId: string; checkoutUrl: string }>;
};
