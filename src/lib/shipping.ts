export const DELIVERY_DAYS = 15;
export const SHIPPING_FEE_USD = 5;
export const FREE_SHIPPING_MINIMUM_USD = 70;

export function shippingFee(subtotal: number): number {
  return subtotal <= 0 || Math.round(subtotal * 100) >= FREE_SHIPPING_MINIMUM_USD * 100 ? 0 : SHIPPING_FEE_USD;
}
