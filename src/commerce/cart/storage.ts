import { hydrateLocalCart } from "./domain.ts";
import { EMPTY_LOCAL_CART, type LocalCartState } from "./types.ts";

export const LOCAL_CART_STORAGE_KEY = "slow-paper.local-cart.v1";

export type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function readStoredCart(storage: StorageLike): LocalCartState {
  try {
    const serialized = storage.getItem(LOCAL_CART_STORAGE_KEY);
    if (serialized === null) return EMPTY_LOCAL_CART;
    return hydrateLocalCart(JSON.parse(serialized) as unknown);
  } catch {
    return EMPTY_LOCAL_CART;
  }
}

export function writeStoredCart(storage: StorageLike, state: LocalCartState): boolean {
  try {
    storage.setItem(LOCAL_CART_STORAGE_KEY, JSON.stringify({
      version: state.version,
      lines: state.lines,
    }));
    return true;
  } catch {
    return false;
  }
}
