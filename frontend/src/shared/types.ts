export type OrderStatus = 'pending' | 'preparing' | 'out_for_delivery' | 'delivered' | 'cancelled';

export const delay = (ms = 300) => new Promise<void>((resolve) => setTimeout(resolve, ms));
