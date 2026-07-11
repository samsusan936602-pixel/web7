import { addLocalVariant, clearLocalCart, removeLocalVariant, setLocalQuantity } from "./domain.ts";
import type { LocalCartState } from "./types.ts";

export type PendingCartMutation =
  | { type: "add"; localVariantId: string }
  | { type: "set"; localVariantId: string; quantity: number }
  | { type: "remove"; localVariantId: string }
  | { type: "clear" };

export function reconcileCartHydration(
  current: LocalCartState,
  stored: LocalCartState,
  pending: PendingCartMutation[],
): LocalCartState {
  void current;
  return pending.reduce((state, mutation) => {
    switch (mutation.type) {
      case "add":
        return addLocalVariant(state, mutation.localVariantId).state;
      case "set":
        return setLocalQuantity(state, mutation.localVariantId, mutation.quantity).state;
      case "remove":
        return removeLocalVariant(state, mutation.localVariantId);
      case "clear":
        return clearLocalCart(state);
    }
  }, stored);
}
