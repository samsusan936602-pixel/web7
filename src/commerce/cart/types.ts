export const LOCAL_CART_VERSION = 1 as const;
export const MAX_LOCAL_LINE_QUANTITY = 99;

export type LocalCartLine = {
  productId: string;
  localVariantId: string;
  quantity: number;
  currency: string;
};

export type LocalCartState = {
  version: typeof LOCAL_CART_VERSION;
  lines: LocalCartLine[];
};

export type CartMutationFailureReason =
  | "unknown-variant"
  | "unavailable"
  | "invalid-quantity"
  | "mixed-currency";

export type CartMutationResult =
  | { ok: true; state: LocalCartState; message: string }
  | {
      ok: false;
      state: LocalCartState;
      reason: CartMutationFailureReason;
      message: string;
    };

export const EMPTY_LOCAL_CART: LocalCartState = Object.freeze({
  version: LOCAL_CART_VERSION,
  lines: Object.freeze([]) as unknown as LocalCartLine[],
});
