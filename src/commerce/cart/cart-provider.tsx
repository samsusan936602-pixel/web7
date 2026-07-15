"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { CartDrawer } from "@/components/cart-drawer";
import {
  addLocalVariant,
  clearLocalCart,
  projectLocalCart,
  removeLocalVariant,
  setLocalQuantity,
} from "./domain";
import { readStoredCart, writeStoredCart } from "./storage";
import { EMPTY_LOCAL_CART, type LocalCartState } from "./types";

type PendingCartMutation =
  | { type: "add"; localVariantId: string }
  | { type: "set"; localVariantId: string; quantity: number }
  | { type: "remove"; localVariantId: string }
  | { type: "clear" };

function reconcileCartHydration(
  stored: LocalCartState,
  pending: PendingCartMutation[],
): LocalCartState {
  return pending.reduce((current, mutation) => {
    switch (mutation.type) {
      case "add":
        return addLocalVariant(current, mutation.localVariantId).state;
      case "set":
        return setLocalQuantity(current, mutation.localVariantId, mutation.quantity).state;
      case "remove":
        return removeLocalVariant(current, mutation.localVariantId);
      case "clear":
        return clearLocalCart(current);
    }
  }, stored);
}

type CartProjection = ReturnType<typeof projectLocalCart>;

export type LocalOrderDetails = {
  email: string;
  fullName: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
  shippingMethod: string;
};

export type LocalOrderSnapshot = LocalOrderDetails & {
  orderNumber: string;
  createdAt: string;
  items: CartProjection["items"];
  subtotal: number;
  currency: string;
};

type CartContextValue = CartProjection & {
  state: LocalCartState;
  isOpen: boolean;
  announcement: string;
  announcementSequence: number;
  openCart: () => void;
  closeCart: () => void;
  addVariant: (localVariantId: string, trigger?: HTMLElement | null) => void;
  setQuantity: (localVariantId: string, quantity: number) => void;
  removeVariant: (localVariantId: string) => void;
  clearCart: () => void;
  completeLocalOrder: (details: LocalOrderDetails) => LocalOrderSnapshot;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LocalCartState>(EMPTY_LOCAL_CART);
  const [isOpen, setIsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [announcementSequence, setAnnouncementSequence] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const pendingMutationsRef = useRef<PendingCartMutation[]>([]);
  const hydratedRef = useRef(false);

  const announce = useCallback((message: string) => {
    setAnnouncement(message);
    setAnnouncementSequence((sequence) => sequence + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const stored = readStoredCart(window.localStorage);
      setState(() => reconcileCartHydration(stored, pendingMutationsRef.current));
      pendingMutationsRef.current = [];
      hydratedRef.current = true;
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (hydrated) writeStoredCart(window.localStorage, state);
  }, [hydrated, state]);

  const openCart = useCallback(() => {
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setIsOpen(true);
  }, []);

  const closeCart = useCallback(() => {
    setIsOpen(false);
    window.requestAnimationFrame(() => returnFocusRef.current?.focus());
  }, []);

  const addVariant = useCallback((localVariantId: string, trigger?: HTMLElement | null) => {
    returnFocusRef.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (!hydratedRef.current) pendingMutationsRef.current.push({ type: "add", localVariantId });
    setState((current) => {
      const result = addLocalVariant(current, localVariantId);
      announce(result.message);
      if (result.ok) setIsOpen(true);
      return result.state;
    });
  }, [announce]);

  const setQuantity = useCallback((localVariantId: string, quantity: number) => {
    if (!hydratedRef.current) pendingMutationsRef.current.push({ type: "set", localVariantId, quantity });
    setState((current) => {
      const result = setLocalQuantity(current, localVariantId, quantity);
      announce(result.message);
      return result.state;
    });
  }, [announce]);

  const removeVariant = useCallback((localVariantId: string) => {
    if (!hydratedRef.current) pendingMutationsRef.current.push({ type: "remove", localVariantId });
    setState((current) => removeLocalVariant(current, localVariantId));
    announce("Removed from bag.");
  }, [announce]);

  const clearCart = useCallback(() => {
    if (!hydratedRef.current) pendingMutationsRef.current.push({ type: "clear" });
    setState(clearLocalCart());
    announce("Bag cleared.");
  }, [announce]);

  const projection = useMemo(() => projectLocalCart(state), [state]);
  const completeLocalOrder = useCallback((details: LocalOrderDetails): LocalOrderSnapshot => {
    const snapshot = projectLocalCart(state);
    const orderNumber = `LOCAL-${Date.now().toString(36).toUpperCase()}`;
    const order: LocalOrderSnapshot = {
      ...details,
      orderNumber,
      createdAt: new Date().toISOString(),
      items: snapshot.items,
      subtotal: snapshot.subtotal,
      currency: snapshot.currency ?? "USD",
    };

    if (!hydratedRef.current) pendingMutationsRef.current.push({ type: "clear" });
    setState(clearLocalCart());
    setIsOpen(false);
    announce("Local order details saved in this browser.");
    return order;
  }, [announce, state]);
  const value = useMemo<CartContextValue>(() => ({
    state,
    ...projection,
    isOpen,
    announcement,
    announcementSequence,
    openCart,
    closeCart,
    addVariant,
    setQuantity,
    removeVariant,
    clearCart,
    completeLocalOrder,
  }), [state, projection, isOpen, announcement, announcementSequence, openCart, closeCart, addVariant, setQuantity, removeVariant, clearCart, completeLocalOrder]);

  return (
    <CartContext.Provider value={value}>
      {children}
      <CartDrawer />
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("useCart must be used inside CartProvider.");
  return cart;
}
