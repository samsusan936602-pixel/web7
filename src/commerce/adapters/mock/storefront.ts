import { categories, products } from "@/data/catalog";
import type { CartLine, ProductCategory } from "@/commerce/domain/types";
import type { StorefrontPort } from "@/commerce/ports/storefront";

export const mockStorefront: StorefrontPort = {
  async getCatalog() {
    return {
      products,
      categories
    };
  },

  async getProductsByCategory(category: ProductCategory) {
    return products.filter((product) => product.category === category);
  },

  async createCart(lines: CartLine[]) {
    const encoded = encodeURIComponent(JSON.stringify(lines));

    return {
      cartId: "demo-cart-slow-paper",
      checkoutUrl: `/checkout-preview?cart=${encoded}`
    };
  }
};
