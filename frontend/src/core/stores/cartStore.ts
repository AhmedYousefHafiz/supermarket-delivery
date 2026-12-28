import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '../../modules/customer/mock/customerMock';

export interface CartLine {
  product: Product;
  quantity: number;
}

const MAX_QUANTITY = 99;

interface CartState {
  lines: CartLine[];
  add: (product: Product) => void;
  setQuantity: (productId: string, quantity: number) => void;
  clear: () => void;
}

export const cartCount = (lines: CartLine[]): number =>
  lines.reduce((sum, line) => sum + line.quantity, 0);

export const cartTotal = (lines: CartLine[]): number =>
  lines.reduce((sum, line) => sum + line.quantity * line.product.price, 0);

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      lines: [],
      add: (product) =>
        set((state) => {
          const existing = state.lines.find((l) => l.product.id === product.id);
          if (!existing) return { lines: [...state.lines, { product, quantity: 1 }] };
          return {
            lines: state.lines.map((l) =>
              l.product.id === product.id
                ? { ...l, quantity: Math.min(MAX_QUANTITY, l.quantity + 1) }
                : l,
            ),
          };
        }),
      setQuantity: (productId, quantity) =>
        set((state) => ({
          lines:
            quantity <= 0
              ? state.lines.filter((l) => l.product.id !== productId)
              : state.lines.map((l) =>
                  l.product.id === productId
                    ? { ...l, quantity: Math.min(MAX_QUANTITY, quantity) }
                    : l,
                ),
        })),
      clear: () => set({ lines: [] }),
    }),
    { name: 'sd-cart' },
  ),
);
