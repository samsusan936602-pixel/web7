import assert from "node:assert/strict";
import test from "node:test";
import { hydrateLocalCart } from "../../src/commerce/cart/domain.ts";
import {
  LOCAL_CART_STORAGE_KEY,
  readStoredCart,
  type StorageLike,
  writeStoredCart,
} from "../../src/commerce/cart/storage.ts";
import { EMPTY_LOCAL_CART } from "../../src/commerce/cart/types.ts";

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

test("missing, corrupt, and unknown-version storage hydrate to empty", () => {
  const storage = new MemoryStorage();
  assert.deepEqual(readStoredCart(storage), EMPTY_LOCAL_CART);

  storage.setItem(LOCAL_CART_STORAGE_KEY, "not-json");
  assert.deepEqual(readStoredCart(storage), EMPTY_LOCAL_CART);

  storage.setItem(LOCAL_CART_STORAGE_KEY, JSON.stringify({ version: 2, lines: [] }));
  assert.deepEqual(readStoredCart(storage), EMPTY_LOCAL_CART);
});

test("hydration deterministically retains only one valid available Medium line", () => {
  const payload = {
    version: 1,
    lines: [
      { productId: "stale-product", localVariantId: "sp-dw-0001-m", quantity: 2 },
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-f", quantity: 1 },
      { productId: "sp-dw-0001", localVariantId: "missing", quantity: 1 },
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 2 },
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 3 },
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 0 },
      { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 1.5 },
      null,
    ],
  };

  assert.deepEqual(hydrateLocalCart(payload), {
    version: 1,
    lines: [{ productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 2 }],
  });
});

test("read filters stored lines and write serializes only version and lines", () => {
  const storage = new MemoryStorage();
  storage.setItem(LOCAL_CART_STORAGE_KEY, JSON.stringify({
    version: 1,
    lines: [{ productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 1 }],
    checkoutId: "must-not-survive",
  }));
  const state = readStoredCart(storage);
  assert.deepEqual(state.lines, [
    { productId: "sp-dw-0001", localVariantId: "sp-dw-0001-m", quantity: 1 },
  ]);

  writeStoredCart(storage, Object.assign({}, state, { extra: "ignored" }));
  assert.deepEqual(JSON.parse(storage.getItem(LOCAL_CART_STORAGE_KEY)!), {
    version: 1,
    lines: state.lines,
  });
});

test("storage access failures fall back safely without throwing", () => {
  const deniedRead: StorageLike = {
    getItem() {
      throw new Error("storage access denied");
    },
    setItem() {},
  };
  const deniedWrite: StorageLike = {
    getItem() { return null; },
    setItem() {
      throw new Error("quota exceeded");
    },
  };

  assert.deepEqual(readStoredCart(deniedRead), EMPTY_LOCAL_CART);
  assert.equal(writeStoredCart(deniedWrite, EMPTY_LOCAL_CART), false);
});
