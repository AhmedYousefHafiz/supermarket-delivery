import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Language } from '../i18n/languages';

interface UiState {
  language: Language;
  setLanguage: (language: Language) => void;
}

function detectLanguage(): Language {
  return typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('ar')
    ? 'ar'
    : 'en';
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      language: detectLanguage(),
      setLanguage: (language) => set({ language }),
    }),
    { name: 'sd-ui' },
  ),
);
