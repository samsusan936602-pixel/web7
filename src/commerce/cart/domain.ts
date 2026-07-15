import { resolveProductVariant } from "../catalog/queries.ts";
import {
  EMPTY_LOCAL_CART,
  LOCAL_CART_VERSION,
  MAX_LOCAL_LINE_QUANTITY,
  type CartMutationResult,
  type LocalCartLine,
  type LocalCartState,
} from "./types.ts";

function failure(
  state: LocalCartState,
  reason: "unknown-variant" | "unavailable" | "invalid-quantity" | "mixed-currency",
  message: string,
): CartMutationResult {
  return { ok: false, state, reason, message };
}

function validQuantity(quantity: number, maximum = MAX_LOCAL_LINE_QUANTITY): boolean {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= maximum;
}

function cartCurrency(state: LocalCartState): string | undefined {
  for (const line of state.lines) {
    const resolved = resolveProductVariant(line.localVariantId);
    if (resolved?.variant.available && resolved.product.id === line.productId) return resolved.variant.currency;
  }
}

export function addLocalVariant(
  state: LocalCartState,
  localVariantId: string,
  quantity = 1,
): CartMutationResult {
  const resolved = resolveProductVariant(localVariantId);
  if (!resolved) return failure(state, "unknown-variant", "That variant is not in the local catalog.");
  if (!resolved.variant.available) return failure(state, "unavailable", "That variant is unavailable.");
  const existingCurrency = cartCurrency(state);
  if (existingCurrency && existingCurrency !== resolved.variant.currency) {
    return failure(state, "mixed-currency", "Your bag can contain only one currency at a time.");
  }

  const existing = state.lines.find((line) => line.localVariantId === localVariantId);
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (!validQuantity(quantity, resolved.variant.maxQuantity) || !validQuantity(nextQuantity, resolved.variant.maxQuantity)) {
    return failure(state, "invalid-quantity", `Quantity must be a whole number from 1 to ${resolved.variant.maxQuantity}.`);
  }

  const line: LocalCartLine = {
    productId: resolved.product.id,
    localVariantId,
    quantity: nextQuantity,
    currency: resolved.variant.currency,
  };
  const lines = existing
    ? state.lines.map((current) => current.localVariantId === localVariantId ? line : current)
    : [...state.lines, line];
  return { ok: true, state: { version: LOCAL_CART_VERSION, lines }, message: "Added to bag." };
}

export function setLocalQuantity(
  state: LocalCartState,
  localVariantId: string,
  quantity: number,
): CartMutationResult {
  const resolved = resolveProductVariant(localVariantId);
  if (!resolved) return failure(state, "unknown-variant", "That variant is not in the local catalog.");
  if (!resolved.variant.available) return failure(state, "unavailable", "That variant is unavailable.");
  if (quantity === 0) {
    return {
      ok: true,
      state: removeLocalVariant(state, localVariantId),
      message: "Removed from bag.",
    };
  }
  if (!validQuantity(quantity, resolved.variant.maxQuantity)) {
    return failure(state, "invalid-quantity", `Quantity must be a whole number from 1 to ${resolved.variant.maxQuantity}.`);
  }
  const existingCurrency = cartCurrency(state);
  if (existingCurrency && existingCurrency !== resolved.variant.currency) {
    return failure(state, "mixed-currency", "Your bag can contain only one currency at a time.");
  }

  const replacement: LocalCartLine = {
    productId: resolved.product.id,
    localVariantId,
    quantity,
    currency: resolved.variant.currency,
  };
  const exists = state.lines.some((line) => line.localVariantId === localVariantId);
  const lines = exists
    ? state.lines.map((line) => line.localVariantId === localVariantId ? replacement : line)
    : [...state.lines, replacement];
  return { ok: true, state: { version: LOCAL_CART_VERSION, lines }, message: "Bag updated." };
}

export function removeLocalVariant(
  state: LocalCartState,
  localVariantId: string,
): LocalCartState {
  return {
    version: LOCAL_CART_VERSION,
    lines: state.lines.filter((line) => line.localVariantId !== localVariantId),
  };
}

export function clearLocalCart(state?: LocalCartState): LocalCartState {
  void state;
  return EMPTY_LOCAL_CART;
}

export function hydrateLocalCart(value: unknown): LocalCartState {
  if (!value || typeof value !== "object") return EMPTY_LOCAL_CART;
  const candidate = value as { version?: unknown; lines?: unknown };
  if (candidate.version !== LOCAL_CART_VERSION || !Array.isArray(candidate.lines)) {
    return EMPTY_LOCAL_CART;
  }

  const lines: LocalCartLine[] = [];
  const retainedVariants = new Set<string>();
  let retainedCurrency: string | undefined;
  for (const entry of candidate.lines) {
    if (!entry || typeof entry !== "object") continue;
    const line = entry as Partial<LocalCartLine>;
    if (typeof line.productId !== "string" || typeof line.localVariantId !== "string") continue;
    if (typeof line.quantity !== "number" || !validQuantity(line.quantity)) continue;
    if (retainedVariants.has(line.localVariantId)) continue;
    const resolved = resolveProductVariant(line.localVariantId);
    if (!resolved?.variant.available || resolved.product.id !== line.productId) continue;
    if (!validQuantity(line.quantity, resolved.variant.maxQuantity)) continue;
    if (retainedCurrency && retainedCurrency !== resolved.variant.currency) continue;
    retainedVariants.add(line.localVariantId);
    retainedCurrency ??= resolved.variant.currency;
    lines.push({
      productId: resolved.product.id,
      localVariantId: line.localVariantId,
      quantity: line.quantity,
      currency: resolved.variant.currency,
    });
  }
  return lines.length === 0 ? EMPTY_LOCAL_CART : { version: LOCAL_CART_VERSION, lines };
}

export function projectLocalCart(state: LocalCartState) {
  const items = state.lines.flatMap((line) => {
    const resolved = resolveProductVariant(line.localVariantId);
    if (!resolved?.variant.available || resolved.product.id !== line.productId) return [];
    if (!validQuantity(line.quantity, resolved.variant.maxQuantity)) return [];
    return [{
      line,
      product: resolved.product,
      variant: resolved.variant,
      lineTotal: resolved.variant.price * line.quantity,
    }];
  });
  const currencies = new Set(items.map((item) => item.variant.currency));
  if (currencies.size > 1) return { items: [], count: 0, subtotal: 0, currency: null };
  return {
    items,
    count: items.reduce((total, item) => total + item.line.quantity, 0),
    subtotal: items.reduce((total, item) => total + item.lineTotal, 0),
    currency: items[0]?.variant.currency ?? "USD",
  };
}
