import { beforeEach, describe, expect, it } from 'vitest';
import { cartCount, cartTotal, useCartStore } from './cartStore';

const product = {
  id: 'p1',
  icon: '🛒',
  name: { en: 'Sugar', ar: 'سكر' },
  price: 28,
  unit: 'piece' as const,
};

describe('cartStore', () => {
  beforeEach(() => useCartStore.getState().clear());

  it('adds, increments, totals and removes lines', () => {
    const { add, setQuantity } = useCartStore.getState();
    add(product);
    add(product);
    expect(cartCount(useCartStore.getState().lines)).toBe(2);
    expect(cartTotal(useCartStore.getState().lines)).toBe(56);
    setQuantity('p1', 0);
    expect(useCartStore.getState().lines).toHaveLength(0);
  });
});
