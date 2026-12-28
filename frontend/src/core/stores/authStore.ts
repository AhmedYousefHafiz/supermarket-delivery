import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AuthUser, LoginResult } from '../../modules/auth/types';

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  setSession: (session: LoginResult) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      setSession: ({ accessToken, user }) => set({ accessToken, user }),
      logout: () => set({ accessToken: null, user: null }),
    }),
    { name: 'sd-auth' },
  ),
);
