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

type CartProjection = ReturnType<typeof projectLocalCart>;

type CartContextValue = CartProjection & {
  state: LocalCartState;
  isOpen: boolean;
  announcement: string;
  openCart: () => void;
  closeCart: () => void;
  addVariant: (localVariantId: string) => void;
  setQuantity: (localVariantId: string, quantity: number) => void;
  removeVariant: (localVariantId: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LocalCartState>(EMPTY_LOCAL_CART);
  const [isOpen, setIsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setState(readStoredCart(window.localStorage));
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

  const addVariant = useCallback((localVariantId: string) => {
    setState((current) => {
      const result = addLocalVariant(current, localVariantId);
      setAnnouncement(result.message);
      if (result.ok) setIsOpen(true);
      return result.state;
    });
  }, []);

  const setQuantity = useCallback((localVariantId: string, quantity: number) => {
    setState((current) => {
      const result = setLocalQuantity(current, localVariantId, quantity);
      setAnnouncement(result.message);
      return result.state;
    });
  }, []);

  const removeVariant = useCallback((localVariantId: string) => {
    setState((current) => removeLocalVariant(current, localVariantId));
    setAnnouncement("Removed from bag.");
  }, []);

  const clearCart = useCallback(() => {
    setState(clearLocalCart());
    setAnnouncement("Bag cleared.");
  }, []);

  const projection = useMemo(() => projectLocalCart(state), [state]);
  const value = useMemo<CartContextValue>(() => ({
    state,
    ...projection,
    isOpen,
    announcement,
    openCart,
    closeCart,
    addVariant,
    setQuantity,
    removeVariant,
    clearCart,
  }), [state, projection, isOpen, announcement, openCart, closeCart, addVariant, setQuantity, removeVariant, clearCart]);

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
