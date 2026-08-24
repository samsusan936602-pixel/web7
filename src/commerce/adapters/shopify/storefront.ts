import type { CartLine } from "@/commerce/domain/types";

export type ShopifyStorefrontConfig = {
  storeDomain: string;
  publicStorefrontToken: string;
  apiVersion: string;
};

export function createShopifyStorefrontClient(config: ShopifyStorefrontConfig) {
  const endpoint = `https://${config.storeDomain}/api/${config.apiVersion}/graphql.json`;

  async function request<T>(query: string, variables: Record<string, unknown>) {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": config.publicStorefrontToken
      },
      body: JSON.stringify({ query, variables })
    });

    if (!response.ok) {
      throw new Error(`Shopify Storefront request failed: ${response.status}`);
    }

    const payload = (await response.json()) as { data?: T; errors?: unknown[] };

    if (payload.errors?.length) {
      throw new Error("Shopify Storefront returned GraphQL errors.");
    }

    if (!payload.data) {
      throw new Error("Shopify Storefront returned no data.");
    }

    return payload.data;
  }

  return {
    request,
    mapCartLines(lines: CartLine[]) {
      return lines.map((line) => ({
        merchandiseId: line.variantId,
        quantity: line.quantity
      }));
    }
  };
}
