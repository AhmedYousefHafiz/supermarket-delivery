import { create } from 'zustand';

export interface OrderCustomer {
  id: string;
  fullName: string;
  mobile: string;
}

interface StaffOrderState {
  /** The customer an admin is currently placing an order for. */
  customer: OrderCustomer | null;
  setCustomer: (customer: OrderCustomer | null) => void;
}

export const useStaffOrderStore = create<StaffOrderState>()((set) => ({
  customer: null,
  setCustomer: (customer) => set({ customer }),
}));
